"""
DriveGuard AI — Fleet Vehicle Model
Vehicles belong to an organization and can be assigned to drivers via users.vehicle_id (label/FK id).
"""
import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, String
from sqlalchemy.orm import relationship

from backend.app.database.connection import Base


class Vehicle(Base):
    __tablename__ = "vehicles"

    id = Column(
        String(50),
        primary_key=True,
        default=lambda: f"VEH-{uuid.uuid4().hex[:8].upper()}",
    )
    organization_id = Column(
        String(50),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    label = Column(String(120), nullable=False)
    plate = Column(String(40), nullable=True)
    make_model = Column(String(120), nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    organization = relationship("Organization", backref="vehicles")
