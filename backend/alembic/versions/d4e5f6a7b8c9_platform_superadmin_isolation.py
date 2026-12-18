"""platform_superadmin_isolation

Revision ID: d4e5f6a7b8c9
Revises: c3d4e5f6a7b8
Create Date: 2026-03-16 12:00:00.000000

Isolated platform control-plane tables:
- super_admins
- superadmin_refresh_tokens
- platform_settings
- audit_logs
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d4e5f6a7b8c9"
down_revision: Union[str, None] = "c3d4e5f6a7b8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(insp: sa.Inspector, table_name: str) -> bool:
    return table_name in insp.get_table_names()


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)

    if not _has_table(insp, "super_admins"):
        op.create_table(
            "super_admins",
            sa.Column("id", sa.String(length=50), nullable=False),
            sa.Column("name", sa.String(length=100), nullable=False),
            sa.Column("email", sa.String(length=120), nullable=False),
            sa.Column("hashed_password", sa.String(length=255), nullable=False),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("must_change_password", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("failed_login_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("locked_until", sa.DateTime(timezone=True), nullable=True),
            sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_super_admins_email", "super_admins", ["email"], unique=True)

    if not _has_table(insp, "superadmin_refresh_tokens"):
        op.create_table(
            "superadmin_refresh_tokens",
            sa.Column("id", sa.String(length=50), nullable=False),
            sa.Column("token_hash", sa.String(length=64), nullable=False),
            sa.Column("super_admin_id", sa.String(length=50), nullable=False),
            sa.Column("device_id", sa.String(length=128), nullable=False, server_default="default"),
            sa.Column("platform", sa.String(length=20), nullable=False, server_default="web"),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("revoked", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(["super_admin_id"], ["super_admins.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(
            "ix_superadmin_refresh_tokens_token_hash",
            "superadmin_refresh_tokens",
            ["token_hash"],
            unique=True,
        )
        op.create_index(
            "ix_superadmin_refresh_tokens_super_admin_id",
            "superadmin_refresh_tokens",
            ["super_admin_id"],
            unique=False,
        )
        op.create_index(
            "ix_superadmin_refresh_tokens_device_id",
            "superadmin_refresh_tokens",
            ["device_id"],
            unique=False,
        )

    if not _has_table(insp, "platform_settings"):
        op.create_table(
            "platform_settings",
            sa.Column("id", sa.String(length=50), nullable=False),
            sa.Column("drowsiness_enabled", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("distraction_enabled", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("phone_detection_enabled", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("weapon_detection_enabled", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("accident_detection_enabled", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("dev_simulation_enabled", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("ear_drowsiness_threshold", sa.Float(), nullable=False, server_default="0.180"),
            sa.Column("ear_consec_frames", sa.Integer(), nullable=False, server_default="15"),
            sa.Column("mar_yawn_threshold", sa.Float(), nullable=False, server_default="0.550"),
            sa.Column("head_pitch_downward_threshold", sa.Float(), nullable=False, server_default="-20.0"),
            sa.Column("head_yaw_offroad_threshold", sa.Float(), nullable=False, server_default="25.0"),
            sa.Column("phone_confidence", sa.Float(), nullable=False, server_default="0.45"),
            sa.Column("phone_min_visible_ms", sa.Float(), nullable=False, server_default="1000.0"),
            sa.Column("phone_cooldown_seconds", sa.Float(), nullable=False, server_default="6.0"),
            sa.Column("weapon_confidence", sa.Float(), nullable=False, server_default="0.60"),
            sa.Column("weapon_min_frames", sa.Integer(), nullable=False, server_default="8"),
            sa.Column("accident_g_force_threshold", sa.Float(), nullable=False, server_default="3.0"),
            sa.Column("accident_speed_drop_kmh", sa.Float(), nullable=False, server_default="25.0"),
            sa.Column("accident_speed_drop_window_s", sa.Float(), nullable=False, server_default="3.0"),
            sa.Column("accident_cooldown_seconds", sa.Float(), nullable=False, server_default="30.0"),
            sa.Column("personal_free_trip_limit", sa.Integer(), nullable=False, server_default="10"),
            sa.Column("fleet_free_max_drivers", sa.Integer(), nullable=False, server_default="3"),
            sa.Column("fleet_pro_max_drivers", sa.Integer(), nullable=False, server_default="25"),
            sa.Column("fleet_pro_monthly_price", sa.Float(), nullable=False, server_default="49.0"),
            sa.Column("bank_details_json", sa.Text(), nullable=False, server_default="{}"),
            sa.Column("min_ios_version", sa.String(length=20), nullable=False, server_default="1.0.0"),
            sa.Column("min_android_version", sa.String(length=20), nullable=False, server_default="1.0.0"),
            sa.Column("updated_by", sa.String(length=50), nullable=True),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
            sa.PrimaryKeyConstraint("id"),
        )

    if not _has_table(insp, "audit_logs"):
        op.create_table(
            "audit_logs",
            sa.Column("id", sa.String(length=50), nullable=False),
            sa.Column("actor_id", sa.String(length=50), nullable=False),
            sa.Column("actor_email", sa.String(length=120), nullable=True),
            sa.Column("action", sa.String(length=80), nullable=False),
            sa.Column("target_type", sa.String(length=60), nullable=True),
            sa.Column("target_id", sa.String(length=80), nullable=True),
            sa.Column("before_json", sa.Text(), nullable=True),
            sa.Column("after_json", sa.Text(), nullable=True),
            sa.Column("ip_address", sa.String(length=64), nullable=True),
            sa.Column("user_agent", sa.String(length=255), nullable=True),
            sa.Column("detail", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_audit_logs_actor_id", "audit_logs", ["actor_id"], unique=False)
        op.create_index("ix_audit_logs_action", "audit_logs", ["action"], unique=False)
        op.create_index("ix_audit_logs_target_type", "audit_logs", ["target_type"], unique=False)
        op.create_index("ix_audit_logs_target_id", "audit_logs", ["target_id"], unique=False)
        op.create_index("ix_audit_logs_created_at", "audit_logs", ["created_at"], unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if _has_table(insp, "audit_logs"):
        op.drop_table("audit_logs")
    if _has_table(insp, "platform_settings"):
        op.drop_table("platform_settings")
    if _has_table(insp, "superadmin_refresh_tokens"):
        op.drop_table("superadmin_refresh_tokens")
    if _has_table(insp, "super_admins"):
        op.drop_table("super_admins")
