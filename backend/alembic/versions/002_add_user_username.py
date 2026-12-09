"""Add username column to users table and make email optional

Revision ID: 002_add_user_username
Revises: 001_initial_schema
Create Date: 2026-12-09 17:30:00.000000

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect, text

from app.utils.user_migration import ensure_user_columns


revision = "002_add_user_username"
down_revision = "001_initial_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    ensure_user_columns(bind)


def downgrade() -> None:
    bind = op.get_bind()
    op.execute(text("DROP INDEX IF EXISTS ix_users_username_lower"))
    op.execute(text("DROP INDEX IF EXISTS ix_users_username"))
    inspector = inspect(bind)
    if "users" in inspector.get_table_names():
        existing_cols = {col["name"] for col in inspector.get_columns("users")}
        if "username" in existing_cols:
            if bind.dialect.name == "postgresql":
                op.drop_column("users", "username")
