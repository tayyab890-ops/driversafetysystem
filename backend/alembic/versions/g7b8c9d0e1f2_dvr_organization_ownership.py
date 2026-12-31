"""dvr_organization_ownership

Revision ID: g7b8c9d0e1f2
Revises: f6a7b8c9d0e1
Create Date: 2026-12-31 18:45:00.000000

- Add organization_id and created_by_user_id to dvr_devices for Fleet Admin org isolation.
- Preserves existing rows and legacy owner_id column without destructive changes.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "g7b8c9d0e1f2"
down_revision: Union[str, None] = "f6a7b8c9d0e1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(insp: sa.Inspector, table_name: str) -> bool:
    return table_name in insp.get_table_names()


def _has_column(insp: sa.Inspector, table_name: str, column_name: str) -> bool:
    return any(col["name"] == column_name for col in insp.get_columns(table_name))


def _has_index(insp: sa.Inspector, table_name: str, index_name: str) -> bool:
    return any(ix["name"] == index_name for ix in insp.get_indexes(table_name))


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)

    if not _has_table(insp, "dvr_devices"):
        return

    with op.batch_alter_table("dvr_devices") as batch_op:
        if not _has_column(insp, "dvr_devices", "organization_id"):
            batch_op.add_column(sa.Column("organization_id", sa.String(length=50), nullable=True))
            batch_op.create_foreign_key(
                "fk_dvr_devices_organization_id",
                "organizations",
                ["organization_id"],
                ["id"],
                ondelete="CASCADE",
            )
        if not _has_column(insp, "dvr_devices", "created_by_user_id"):
            batch_op.add_column(sa.Column("created_by_user_id", sa.String(length=50), nullable=True))
            batch_op.create_foreign_key(
                "fk_dvr_devices_created_by_user_id",
                "users",
                ["created_by_user_id"],
                ["id"],
                ondelete="SET NULL",
            )

    insp = sa.inspect(bind)
    if not _has_index(insp, "dvr_devices", "ix_dvr_devices_organization_id"):
        op.create_index("ix_dvr_devices_organization_id", "dvr_devices", ["organization_id"], unique=False)
    if not _has_index(insp, "dvr_devices", "ix_dvr_devices_created_by_user_id"):
        op.create_index(
            "ix_dvr_devices_created_by_user_id",
            "dvr_devices",
            ["created_by_user_id"],
            unique=False,
        )


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)

    if not _has_table(insp, "dvr_devices"):
        return

    if _has_index(insp, "dvr_devices", "ix_dvr_devices_created_by_user_id"):
        op.drop_index("ix_dvr_devices_created_by_user_id", table_name="dvr_devices")
    if _has_index(insp, "dvr_devices", "ix_dvr_devices_organization_id"):
        op.drop_index("ix_dvr_devices_organization_id", table_name="dvr_devices")

    with op.batch_alter_table("dvr_devices") as batch_op:
        if _has_column(insp, "dvr_devices", "created_by_user_id"):
            batch_op.drop_constraint("fk_dvr_devices_created_by_user_id", type_="foreignkey")
            batch_op.drop_column("created_by_user_id")
        if _has_column(insp, "dvr_devices", "organization_id"):
            batch_op.drop_constraint("fk_dvr_devices_organization_id", type_="foreignkey")
            batch_op.drop_column("organization_id")
