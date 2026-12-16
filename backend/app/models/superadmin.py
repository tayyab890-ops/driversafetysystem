"""
DriveGuard AI — Platform Superadmin Models (isolated from tenant users)

Security model:
- Superadmins live in `super_admins`, NEVER in `users.role`.
- Tokens carry JWT claim kind="superadmin" and cannot satisfy require_admin/require_driver.
- Refresh tokens are stored in a separate table (no FK into users).
"""
import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from backend.app.database.connection import Base


def _sad_id() -> str:
    return f"SAD-{uuid.uuid4().hex[:8].upper()}"


def _srt_id() -> str:
    return f"SRT-{uuid.uuid4().hex[:8].upper()}"


def _aud_id() -> str:
    return f"AUD-{uuid.uuid4().hex[:8].upper()}"


class SuperAdmin(Base):
    __tablename__ = "super_admins"

    id = Column(String(50), primary_key=True, default=_sad_id)
    name = Column(String(100), nullable=False)
    email = Column(String(120), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    is_active = Column(Boolean, nullable=False, default=True)
    must_change_password = Column(Boolean, nullable=False, default=False)
    failed_login_count = Column(Integer, nullable=False, default=0)
    locked_until = Column(DateTime(timezone=True), nullable=True)
    last_login_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    refresh_tokens = relationship(
        "SuperAdminRefreshToken",
        back_populates="super_admin",
        cascade="all, delete-orphan",
    )


class SuperAdminRefreshToken(Base):
    __tablename__ = "superadmin_refresh_tokens"

    id = Column(String(50), primary_key=True, default=_srt_id)
    token_hash = Column(String(64), unique=True, nullable=False, index=True)
    super_admin_id = Column(
        String(50),
        ForeignKey("super_admins.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    device_id = Column(String(128), nullable=False, default="default", index=True)
    platform = Column(String(20), nullable=False, default="web")
    expires_at = Column(DateTime(timezone=True), nullable=False)
    revoked = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    super_admin = relationship("SuperAdmin", back_populates="refresh_tokens")


class PlatformSettings(Base):
    """Singleton platform configuration row (id always 'platform')."""

    __tablename__ = "platform_settings"

    id = Column(String(50), primary_key=True, default="platform")

    # AI module toggles
    drowsiness_enabled = Column(Boolean, nullable=False, default=True)
    distraction_enabled = Column(Boolean, nullable=False, default=True)
    phone_detection_enabled = Column(Boolean, nullable=False, default=True)
    weapon_detection_enabled = Column(Boolean, nullable=False, default=True)
    accident_detection_enabled = Column(Boolean, nullable=False, default=True)
    dev_simulation_enabled = Column(Boolean, nullable=False, default=False)

    # MediaPipe / drowsiness / distraction thresholds
    ear_drowsiness_threshold = Column(Float, nullable=False, default=0.180)
    ear_consec_frames = Column(Integer, nullable=False, default=15)
    mar_yawn_threshold = Column(Float, nullable=False, default=0.550)
    head_pitch_downward_threshold = Column(Float, nullable=False, default=-20.0)
    head_yaw_offroad_threshold = Column(Float, nullable=False, default=25.0)

    # Phone YOLO
    phone_confidence = Column(Float, nullable=False, default=0.45)
    phone_min_visible_ms = Column(Float, nullable=False, default=1000.0)
    phone_cooldown_seconds = Column(Float, nullable=False, default=6.0)

    # Weapon / threat
    weapon_confidence = Column(Float, nullable=False, default=0.60)
    weapon_min_frames = Column(Integer, nullable=False, default=8)

    # Accident / IMU
    accident_g_force_threshold = Column(Float, nullable=False, default=3.0)
    accident_speed_drop_kmh = Column(Float, nullable=False, default=25.0)
    accident_speed_drop_window_s = Column(Float, nullable=False, default=3.0)
    accident_cooldown_seconds = Column(Float, nullable=False, default=30.0)

    # Plan / billing defaults
    personal_free_trip_limit = Column(Integer, nullable=False, default=10)
    fleet_free_max_drivers = Column(Integer, nullable=False, default=3)
    fleet_pro_max_drivers = Column(Integer, nullable=False, default=25)
    fleet_pro_monthly_price = Column(Float, nullable=False, default=49.0)
    bank_details_json = Column(Text, nullable=False, default="{}")

    # Mobile remote config
    min_ios_version = Column(String(20), nullable=False, default="1.0.0")
    min_android_version = Column(String(20), nullable=False, default="1.0.0")

    updated_by = Column(String(50), nullable=True)
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(String(50), primary_key=True, default=_aud_id)
    actor_id = Column(String(50), nullable=False, index=True)
    actor_email = Column(String(120), nullable=True)
    action = Column(String(80), nullable=False, index=True)
    target_type = Column(String(60), nullable=True, index=True)
    target_id = Column(String(80), nullable=True, index=True)
    before_json = Column(Text, nullable=True)
    after_json = Column(Text, nullable=True)
    ip_address = Column(String(64), nullable=True)
    user_agent = Column(String(255), nullable=True)
    detail = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), index=True)
