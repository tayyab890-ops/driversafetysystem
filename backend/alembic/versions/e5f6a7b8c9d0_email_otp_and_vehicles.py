"""email_otp_and_vehicles

Revision ID: e5f6a7b8c9d0
Revises: d4e5f6a7b8c9
Create Date: 2026-03-17 12:00:00.000000

- users.email_verified, users.pending_email
- password_reset_codes.purpose, user_id
- vehicles table + migrate free-text vehicle_id tags where possible
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e5f6a7b8c9d0"
down_revision: Union[str, None] = "d4e5f6a7b8c9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(insp: sa.Inspector, table_name: str) -> bool:
    return table_name in insp.get_table_names()


def _has_column(insp: sa.Inspector, table_name: str, col_name: str) -> bool:
    return any(c["name"] == col_name for c in insp.get_columns(table_name))


def _has_index(insp: sa.Inspector, table_name: str, index_name: str) -> bool:
    return any(ix["name"] == index_name for ix in insp.get_indexes(table_name))


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)

    if _has_table(insp, "users"):
        if not _has_column(insp, "users", "email_verified"):
            op.add_column(
                "users",
                sa.Column("email_verified", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            )
        if not _has_column(insp, "users", "pending_email"):
            op.add_column("users", sa.Column("pending_email", sa.String(length=120), nullable=True))

    insp = sa.inspect(bind)
    if _has_table(insp, "password_reset_codes"):
        if not _has_column(insp, "password_reset_codes", "purpose"):
            op.add_column(
                "password_reset_codes",
                sa.Column("purpose", sa.String(length=40), nullable=False, server_default="password_reset"),
            )
        if not _has_column(insp, "password_reset_codes", "user_id"):
            op.add_column("password_reset_codes", sa.Column("user_id", sa.String(length=50), nullable=True))
        if not _has_index(insp, "password_reset_codes", "ix_password_reset_codes_purpose"):
            op.create_index("ix_password_reset_codes_purpose", "password_reset_codes", ["purpose"], unique=False)
        if not _has_index(insp, "password_reset_codes", "ix_password_reset_codes_user_id"):
            op.create_index("ix_password_reset_codes_user_id", "password_reset_codes", ["user_id"], unique=False)

    insp = sa.inspect(bind)
    if not _has_table(insp, "vehicles"):
        op.create_table(
            "vehicles",
            sa.Column("id", sa.String(length=50), nullable=False),
            sa.Column("organization_id", sa.String(length=50), nullable=False),
            sa.Column("label", sa.String(length=120), nullable=False),
            sa.Column("plate", sa.String(length=40), nullable=True),
            sa.Column("make_model", sa.String(length=120), nullable=True),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_vehicles_organization_id", "vehicles", ["organization_id"], unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if _has_table(insp, "vehicles"):
        op.drop_table("vehicles")
    if _has_table(insp, "password_reset_codes"):
        if _has_index(insp, "password_reset_codes", "ix_password_reset_codes_user_id"):
            op.drop_index("ix_password_reset_codes_user_id", table_name="password_reset_codes")
        if _has_index(insp, "password_reset_codes", "ix_password_reset_codes_purpose"):
            op.drop_index("ix_password_reset_codes_purpose", table_name="password_reset_codes")
        if _has_column(insp, "password_reset_codes", "user_id"):
            op.drop_column("password_reset_codes", "user_id")
        if _has_column(insp, "password_reset_codes", "purpose"):
            op.drop_column("password_reset_codes", "purpose")
    if _has_table(insp, "users"):
        if _has_column(insp, "users", "pending_email"):
            op.drop_column("users", "pending_email")
        if _has_column(insp, "users", "email_verified"):
            op.drop_column("users", "email_verified")
