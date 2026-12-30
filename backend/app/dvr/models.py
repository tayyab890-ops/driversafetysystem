"""
DriveGuard AI — DVR Device SQLAlchemy Model
Stores superadmin-configured Hikvision DVR connection settings.
Passwords are stored encrypted at rest (enc:v1$...) and never exposed by the API.
"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Boolean, DateTime, ForeignKey, Text
from backend.app.database.connection import Base


class DvrDevice(Base):
    __tablename__ = "dvr_devices"

    id = Column(
        String(50),
        primary_key=True,
        default=lambda: f"DVR-{uuid.uuid4().hex[:8].upper()}",
    )
    name = Column(String(120), nullable=False)
    host = Column(String(255), nullable=False)  # IP address or hostname
    http_port = Column(Integer, nullable=False, default=80)
    rtsp_port = Column(Integer, nullable=False, default=554)
    username = Column(String(120), nullable=False)
    # Encrypted secret envelope (enc:v1$...). Never returned in API responses or logs.
    password = Column(Text, nullable=False, default="")
    channels = Column(Integer, nullable=False, default=4)
    default_stream = Column(String(10), nullable=False, default="sub")  # 'main' | 'sub'
    is_connected = Column(Boolean, nullable=False, default=False)
    owner_id = Column(
        String(50),
        ForeignKey("super_admins.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
