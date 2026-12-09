from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.database.session import engine, Base
import app.models  # ensure all models are registered

# Import routers
from app.api.auth import router as auth_router
from app.api.dashboard import router as dashboard_router
from app.api.rooms import router as rooms_router
from app.api.packages import router as packages_router
from app.api.enquiries import router as enquiries_router
from app.api.guests import router as guests_router
from app.api.admissions import router as admissions_router
from app.api.bookings import router as bookings_router
from app.api.attendance import router as attendance_router
from app.api.fee_receipts import router as fee_receipts_router
from app.api.accounts import router as accounts_router
from app.api.reports import router as reports_router


from sqlalchemy import inspect, text


def ensure_fee_receipt_columns():
    inspector = inspect(engine)
    if "fee_receipts" not in inspector.get_table_names():
        return

    existing_cols = {col["name"]: col for col in inspector.get_columns("fee_receipts")}
    with engine.begin() as conn:
        if "guest_name" not in existing_cols:
            conn.execute(text("ALTER TABLE fee_receipts ADD COLUMN guest_name VARCHAR(255)"))
        if "manual_room" not in existing_cols:
            conn.execute(text("ALTER TABLE fee_receipts ADD COLUMN manual_room VARCHAR(100)"))

        if engine.dialect.name == "postgresql":
            if not existing_cols.get("guest_id", {}).get("nullable", True):
                conn.execute(text("ALTER TABLE fee_receipts ALTER COLUMN guest_id DROP NOT NULL"))
            conn.execute(text("ALTER TABLE fee_receipts ALTER COLUMN fee_type TYPE VARCHAR(255)"))
        elif engine.dialect.name == "sqlite" and not existing_cols.get("guest_id", {}).get("nullable", True):
            conn.execute(text("PRAGMA foreign_keys=OFF"))
            conn.execute(
                text(
                    """
                    CREATE TABLE fee_receipts_new (
                        id INTEGER NOT NULL PRIMARY KEY,
                        receipt_no VARCHAR(100) NOT NULL UNIQUE,
                        guest_id INTEGER REFERENCES guests(id) ON DELETE RESTRICT,
                        guest_name VARCHAR(255),
                        manual_room VARCHAR(100),
                        admission_id INTEGER REFERENCES admissions(id) ON DELETE SET NULL,
                        date DATE NOT NULL,
                        fee_type VARCHAR(255) NOT NULL,
                        amount FLOAT NOT NULL,
                        discount FLOAT NOT NULL,
                        paid_amount FLOAT NOT NULL,
                        balance_amount FLOAT NOT NULL,
                        payment_mode VARCHAR(50) NOT NULL,
                        payment_reference VARCHAR(100),
                        period_start DATE,
                        period_end DATE,
                        remarks TEXT,
                        created_at DATETIME
                    )
                    """
                )
            )
            conn.execute(
                text(
                    """
                    INSERT INTO fee_receipts_new (
                        id, receipt_no, guest_id, guest_name, manual_room, admission_id,
                        date, fee_type, amount, discount, paid_amount, balance_amount,
                        payment_mode, payment_reference, period_start, period_end, remarks, created_at
                    )
                    SELECT
                        id, receipt_no, guest_id, guest_name, manual_room, admission_id,
                        date, fee_type, amount, discount, paid_amount, balance_amount,
                        payment_mode, payment_reference, period_start, period_end, remarks, created_at
                    FROM fee_receipts
                    """
                )
            )
            conn.execute(text("DROP TABLE fee_receipts"))
            conn.execute(text("ALTER TABLE fee_receipts_new RENAME TO fee_receipts"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_fee_receipts_id ON fee_receipts (id)"))
            conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_fee_receipts_receipt_no ON fee_receipts (receipt_no)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_fee_receipts_date ON fee_receipts (date)"))
            conn.execute(text("PRAGMA foreign_keys=ON"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Auto-create tables on startup if not present
    Base.metadata.create_all(bind=engine)
    try:
        from app.utils.user_migration import ensure_user_columns
        ensure_user_columns(engine)
    except Exception:
        pass
    try:
        ensure_fee_receipt_columns()
    except Exception:
        pass
    try:
        from app.database.seed import seed_database
        seed_database()
    except Exception as e:
        pass
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    docs_url=f"{settings.API_V1_STR}/docs",
    redoc_url=f"{settings.API_V1_STR}/redoc",
    lifespan=lifespan,
)

# CORS Middleware - Permissive for localhost, 127.0.0.1, LAN IPs, and any web origins
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^https?://.*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Health check
@app.get("/health", tags=["Health"])
@app.get("/api/health", tags=["Health"])
def health_check():
    return {"status": "healthy", "service": settings.PROJECT_NAME}

# Mount API Routers
v1 = settings.API_V1_STR
@app.get(f"{v1}/health", tags=["Health"])
def v1_health_check():
    return {"status": "healthy", "service": settings.PROJECT_NAME}

app.include_router(auth_router, prefix=v1)
app.include_router(dashboard_router, prefix=v1)
app.include_router(rooms_router, prefix=v1)
app.include_router(packages_router, prefix=v1)
app.include_router(enquiries_router, prefix=v1)
app.include_router(guests_router, prefix=v1)
app.include_router(admissions_router, prefix=v1)
app.include_router(bookings_router, prefix=v1)
app.include_router(attendance_router, prefix=v1)
app.include_router(fee_receipts_router, prefix=v1)
app.include_router(accounts_router, prefix=v1)
app.include_router(reports_router, prefix=v1)
