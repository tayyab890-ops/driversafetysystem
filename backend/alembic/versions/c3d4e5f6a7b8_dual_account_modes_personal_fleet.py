"""dual_account_modes_personal_fleet

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2026-12-16 23:40:00.000000

Adds Dual Account Modes:
- organizations.org_type ('personal' | 'fleet')
- organizations.max_drivers (seat cap)
- users.is_org_owner
Backfills existing organizations as fleet with max_drivers based on plan_tier.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c3d4e5f6a7b8"
down_revision: Union[str, None] = "b2c3d4e5f6a7"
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

    if _has_table(insp, "organizations"):
        if not _has_column(insp, "organizations", "org_type"):
            op.add_column(
                "organizations",
                sa.Column("org_type", sa.String(length=20), nullable=False, server_default="fleet"),
            )
        if not _has_column(insp, "organizations", "max_drivers"):
            op.add_column(
                "organizations",
                sa.Column("max_drivers", sa.Integer(), nullable=False, server_default="3"),
            )
        if not _has_index(insp, "organizations", "ix_organizations_org_type"):
            op.create_index("ix_organizations_org_type", "organizations", ["org_type"], unique=False)

        # Backfill seat caps from existing plan_tier
        bind.execute(
            sa.text(
                "UPDATE organizations SET org_type = COALESCE(org_type, 'fleet'), "
                "max_drivers = CASE WHEN plan_tier = 'pro' THEN 25 ELSE 3 END "
                "WHERE max_drivers IS NULL OR max_drivers = 3 OR max_drivers = 0"
            )
        )
        # Keep already-pro orgs at 25 seats
        bind.execute(
            sa.text(
                "UPDATE organizations SET max_drivers = 25 WHERE plan_tier = 'pro' AND org_type = 'fleet'"
            )
        )

    insp = sa.inspect(bind)
    if _has_table(insp, "users"):
        if not _has_column(insp, "users", "is_org_owner"):
            op.add_column(
                "users",
                sa.Column("is_org_owner", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            )
        # Fleet admins are org owners
        bind.execute(sa.text("UPDATE users SET is_org_owner = true WHERE role = 'admin'"))


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if _has_table(insp, "users") and _has_column(insp, "users", "is_org_owner"):
        op.drop_column("users", "is_org_owner")
    if _has_table(insp, "organizations"):
        if _has_index(insp, "organizations", "ix_organizations_org_type"):
            op.drop_index("ix_organizations_org_type", table_name="organizations")
        if _has_column(insp, "organizations", "max_drivers"):
            op.drop_column("organizations", "max_drivers")
        if _has_column(insp, "organizations", "org_type"):
            op.drop_column("organizations", "org_type")
