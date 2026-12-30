"""add_dvr_devices

Revision ID: f6a7b8c9d0e1
Revises: e5f6a7b8c9d0
Create Date: 2026-12-30 10:25:00.000000

- Create dvr_devices table for Superadmin Hikvision DVR live monitoring.
- Passwords stored as encrypted envelopes (enc:v1$...).
- Isolated from tenant users and AI detection pipelines.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f6a7b8c9d0e1"
down_revision: Union[str, None] = "e5f6a7b8c9d0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(insp: sa.Inspector, table_name: str) -> bool:
    return table_name in insp.get_table_names()


def _has_index(insp: sa.Inspector, table_name: str, index_name: str) -> bool:
    return any(ix["name"] == index_name for ix in insp.get_indexes(table_name))


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)

    if not _has_table(insp, "dvr_devices"):
        op.create_table(
            "dvr_devices",
            sa.Column("id", sa.String(length=50), nullable=False),
            sa.Column("name", sa.String(length=120), nullable=False),
            sa.Column("host", sa.String(length=255), nullable=False),
            sa.Column("http_port", sa.Integer(), nullable=False, server_default="80"),
            sa.Column("rtsp_port", sa.Integer(), nullable=False, server_default="554"),
            sa.Column("username", sa.String(length=120), nullable=False),
            sa.Column("password", sa.Text(), nullable=False, server_default=""),
            sa.Column("channels", sa.Integer(), nullable=False, server_default="4"),
            sa.Column("default_stream", sa.String(length=10), nullable=False, server_default="sub"),
            sa.Column("is_connected", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("owner_id", sa.String(length=50), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(["owner_id"], ["super_admins.id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("id"),
        )
        insp = sa.inspect(bind)

    if _has_table(insp, "dvr_devices") and not _has_index(insp, "dvr_devices", "ix_dvr_devices_owner_id"):
        op.create_index("ix_dvr_devices_owner_id", "dvr_devices", ["owner_id"], unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)

    if _has_table(insp, "dvr_devices"):
        if _has_index(insp, "dvr_devices", "ix_dvr_devices_owner_id"):
            op.drop_index("ix_dvr_devices_owner_id", table_name="dvr_devices")
        op.drop_table("dvr_devices")
