import re
from typing import Dict, List, Optional, Tuple
from sqlalchemy import Engine, inspect, text


USERNAME_SANITIZE_RE = re.compile(r"[^a-z0-9._-]+")
USERNAME_VALID_RE = re.compile(r"^[a-z0-9._-]{3,64}$")


def derive_base_username(email: Optional[str], user_id: int) -> str:
    local_part = ((email or "").split("@")[0]).strip().lower()
    cleaned = USERNAME_SANITIZE_RE.sub("", local_part).strip("._-")
    if len(cleaned) < 3:
        cleaned = f"user_{user_id}"
    return cleaned[:64]


def build_username_plan(
    conn,
    custom_mapping: Optional[Dict[str, str]] = None,
) -> Tuple[List[dict], List[str]]:
    """
    Computes unique, case-insensitive usernames for existing users without mutating rows.
    """
    inspector = inspect(conn)
    if "users" not in inspector.get_table_names():
        return [], []

    existing_cols = {col["name"] for col in inspector.get_columns("users")}
    has_username_col = "username" in existing_cols

    if has_username_col:
        rows = conn.execute(
            text("SELECT id, email, full_name, role, is_active, username FROM users ORDER BY id ASC")
        ).fetchall()
    else:
        rows = conn.execute(
            text("SELECT id, email, full_name, role, is_active FROM users ORDER BY id ASC")
        ).fetchall()

    overrides = {k.strip().lower(): v.strip().lower() for k, v in (custom_mapping or {}).items()}
    reserved: set[str] = set()
    errors: List[str] = []
    plan: List[dict] = []

    for row in rows:
        uid = row[0]
        email = row[1]
        current_username = row[5] if has_username_col else None
        override = overrides.get(str(uid)) or overrides.get((email or "").strip().lower())
        explicit = override or (current_username.strip().lower() if current_username else None)
        if explicit:
            if not USERNAME_VALID_RE.match(explicit):
                errors.append(f"User id={uid} ({email}) has invalid username '{explicit}'.")
            elif explicit in reserved:
                errors.append(f"Duplicate case-insensitive username '{explicit}' at user id={uid}.")
            else:
                reserved.add(explicit)

    assigned: set[str] = set()
    for row in rows:
        uid = row[0]
        email = row[1]
        full_name = row[2]
        role = row[3]
        is_active = bool(row[4])
        current_username = row[5] if has_username_col else None

        override = overrides.get(str(uid)) or overrides.get((email or "").strip().lower())
        if override:
            proposed = override
        elif current_username and current_username.strip():
            proposed = current_username.strip().lower()
        else:
            base = derive_base_username(email, uid)
            candidate = base
            suffix = 2
            while candidate in reserved or candidate in assigned:
                suffix_str = f"_{suffix}"
                candidate = f"{base[: 64 - len(suffix_str)]}{suffix_str}"
                suffix += 1
            proposed = candidate

        if proposed in assigned:
            errors.append(f"Duplicate target username '{proposed}' at user id={uid}.")
        assigned.add(proposed)

        plan.append(
            {
                "id": uid,
                "email": email,
                "full_name": full_name,
                "role": role,
                "is_active": is_active,
                "current_username": current_username,
                "proposed_username": proposed,
            }
        )

    return plan, errors


def _apply_user_columns_on_conn(conn, custom_mapping: Optional[Dict[str, str]] = None) -> List[dict]:
    inspector = inspect(conn)
    if "users" not in inspector.get_table_names():
        return []

    existing_cols = {col["name"]: col for col in inspector.get_columns("users")}
    if "username" not in existing_cols:
        conn.execute(text("ALTER TABLE users ADD COLUMN username VARCHAR(100)"))

    if conn.dialect.name == "postgresql":
        if not existing_cols.get("email", {}).get("nullable", True):
            conn.execute(text("ALTER TABLE users ALTER COLUMN email DROP NOT NULL"))

    plan, errors = build_username_plan(conn, custom_mapping=custom_mapping)
    if errors:
        raise ValueError("; ".join(errors))

    for item in plan:
        cur = (item["current_username"] or "").strip()
        if not cur or (
            custom_mapping
            and (
                str(item["id"]) in custom_mapping
                or (item["email"] or "").strip().lower() in custom_mapping
            )
        ):
            conn.execute(
                text("UPDATE users SET username = :username WHERE id = :id"),
                {"username": item["proposed_username"], "id": item["id"]},
            )

    if conn.dialect.name == "sqlite" and not existing_cols.get("email", {}).get("nullable", True):
        has_updated_at = "updated_at" in existing_cols
        conn.execute(
            text(
                """
                CREATE TABLE users_new (
                    id INTEGER NOT NULL PRIMARY KEY,
                    username VARCHAR(100) NOT NULL UNIQUE,
                    email VARCHAR(255) UNIQUE,
                    full_name VARCHAR(255) NOT NULL,
                    hashed_password VARCHAR(255) NOT NULL,
                    role VARCHAR(50) NOT NULL,
                    is_active BOOLEAN NOT NULL,
                    created_at DATETIME,
                    updated_at DATETIME
                )
                """
            )
        )
        if has_updated_at:
            conn.execute(
                text(
                    """
                    INSERT INTO users_new (
                        id, username, email, full_name, hashed_password,
                        role, is_active, created_at, updated_at
                    )
                    SELECT
                        id, username, email, full_name, hashed_password,
                        role, is_active, created_at, updated_at
                    FROM users
                    """
                )
            )
        else:
            conn.execute(
                text(
                    """
                    INSERT INTO users_new (
                        id, username, email, full_name, hashed_password,
                        role, is_active, created_at, updated_at
                    )
                    SELECT
                        id, username, email, full_name, hashed_password,
                        role, is_active, created_at, created_at
                    FROM users
                    """
                )
            )
        conn.execute(text("DROP TABLE users"))
        conn.execute(text("ALTER TABLE users_new RENAME TO users"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_users_id ON users (id)"))
        conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_email ON users (email)"))

    if conn.dialect.name == "postgresql":
        existing_pg_unique = {
            row[0]
            for row in conn.execute(
                text(
                    """
                    SELECT a.attname
                    FROM pg_index i
                    JOIN pg_class c ON c.oid = i.indrelid
                    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = ANY(i.indkey)
                    WHERE c.relname = 'users' AND i.indisunique = true AND i.indnatts = 1
                    """
                )
            ).fetchall()
        }
        if "username" not in existing_pg_unique:
            conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username ON users (username)"))
    else:
        conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username ON users (username)"))

    conn.execute(
        text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username_lower ON users (LOWER(username))")
    )

    if conn.dialect.name == "postgresql":
        null_count = conn.execute(
            text("SELECT COUNT(*) FROM users WHERE username IS NULL OR BTRIM(username) = ''")
        ).scalar()
        if null_count:
            raise ValueError(f"Cannot enforce NOT NULL: {null_count} users still lack usernames")
        if existing_cols.get("username", {}).get("nullable", True):
            conn.execute(text("ALTER TABLE users ALTER COLUMN username SET NOT NULL"))

    return plan


def ensure_user_columns(engine_or_conn, custom_mapping: Optional[Dict[str, str]] = None) -> List[dict]:
    """
    Safely adds users.username if missing, makes users.email nullable for optional email
    creation, backfills only unassigned usernames while preserving existing accounts/passwords,
    and creates case-insensitive unique indexes compatible with PostgreSQL and SQLite.
    """
    if isinstance(engine_or_conn, Engine):
        with engine_or_conn.begin() as conn:
            return _apply_user_columns_on_conn(conn, custom_mapping=custom_mapping)
    return _apply_user_columns_on_conn(engine_or_conn, custom_mapping=custom_mapping)
