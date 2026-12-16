"""
DriveGuard AI — Safety Alert Model
"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Float, Boolean, DateTime, ForeignKey, Text, Integer
from sqlalchemy.orm import relationship
from backend.app.database.connection import Base


class SafetyAlert(Base):
    __tablename__ = "safety_alerts"

    id = Column(
        String(50),
        primary_key=True,
        default=lambda: f"ALT-{uuid.uuid4().hex[:6].upper()}",
    )
    client_uuid = Column(String(128), unique=True, nullable=True, index=True)
    organization_id = Column(String(50), ForeignKey("organizations.id", ondelete="SET NULL"), nullable=True, index=True)
    session_id = Column(String(50), ForeignKey("driving_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    driver_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    category = Column(String(50), nullable=False)  # 'drowsiness' | 'distraction' | 'phone' | 'weapon' | 'face_absent' | 'system'
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    severity = Column(String(20), default="medium")  # 'low' | 'medium' | 'high' | 'critical'
    confidence = Column(Float, default=0.90)
    acknowledged = Column(Boolean, default=False)
    driver_acknowledged_at = Column(DateTime(timezone=True), nullable=True)
    admin_triage_status = Column(String(20), nullable=False, default="pending")  # 'pending' | 'cleared' | 'escalated'
    triage_note = Column(Text, nullable=True)
    ear_value = Column(Float, nullable=True)
    yaw_angle = Column(Float, nullable=True)
    pitch_angle = Column(Float, nullable=True)
    object_class = Column(String(50), nullable=True)
    timestamp = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), index=True)

    # Relationships
    organization = relationship("Organization", back_populates="alerts")
    driver = relationship("User", back_populates="alerts")
    session = relationship("DrivingSession", back_populates="alerts")
