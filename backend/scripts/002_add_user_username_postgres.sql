-- Safe, idempotent Railway PostgreSQL constraints & migration finalization
-- Preserves existing usernames (e.g. id=1 -> 'admin', id=2 -> 'staff'),
-- user IDs, email addresses, password hashes, roles, and active status.

BEGIN;

-- 1. Ensure username column exists (safe if already added manually)
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS username VARCHAR(100);

-- 2. Make email optional (allows creating new accounts without an email address)
ALTER TABLE users
  ALTER COLUMN email DROP NOT NULL;

-- 3. Backfill ONLY rows still missing a username (never overwrites existing usernames)
WITH base_names AS (
  SELECT
    id,
    COALESCE(
      NULLIF(REGEXP_REPLACE(LOWER(SPLIT_PART(COALESCE(email, ''), '@', 1)), '[^a-z0-9._-]', '', 'g'), ''),
      'user_' || id::text
    ) AS raw_base
  FROM users
  WHERE username IS NULL OR BTRIM(username) = ''
),
ranked AS (
  SELECT
    id,
    CASE
      WHEN ROW_NUMBER() OVER (PARTITION BY raw_base ORDER BY id) = 1 THEN raw_base
      ELSE LEFT(raw_base, 50) || '_' || id::text
    END AS candidate_username
  FROM base_names
)
UPDATE users u
SET username = r.candidate_username
FROM ranked r
WHERE u.id = r.id;

-- 4. Verify zero NULLs or case-insensitive duplicates before applying constraints
DO $$
DECLARE
  missing_count INT;
  dup_count INT;
BEGIN
  SELECT COUNT(*) INTO missing_count FROM users WHERE username IS NULL OR BTRIM(username) = '';
  IF missing_count > 0 THEN
    RAISE EXCEPTION 'Cannot finalize migration: % user(s) still have NULL or blank username', missing_count;
  END IF;

  SELECT COUNT(*) INTO dup_count FROM (
    SELECT LOWER(username) FROM users GROUP BY LOWER(username) HAVING COUNT(*) > 1
  ) d;
  IF dup_count > 0 THEN
    RAISE EXCEPTION 'Cannot finalize migration: % duplicate case-insensitive username(s) found', dup_count;
  END IF;
END $$;

-- 5. Enforce NOT NULL and case-insensitive uniqueness
ALTER TABLE users
  ALTER COLUMN username SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username ON users (username);
CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username_lower ON users (LOWER(username));

COMMIT;
