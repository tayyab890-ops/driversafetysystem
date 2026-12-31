"""
DriveGuard AI — Organization (Fleet / Personal Tenant) Model for SaaS Multi-Tenancy
"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, DateTime
from sqlalchemy.orm import relationship
from backend.app.database.connection import Base


# Free/Pro seat defaults (FYP)
PERSONAL_MAX_DRIVERS = 1
FLEET_FREE_MAX_DRIVERS = 3
FLEET_PRO_MAX_DRIVERS = 25
PERSONAL_FREE_TRIP_LIMIT = 10


class Organization(Base):
    __tablename__ = "organizations"

    id = Column(
        String(50),
        primary_key=True,
        default=lambda: f"ORG-{uuid.uuid4().hex[:8].upper()}",
    )
    name = Column(String(120), nullable=False)
    # 'personal' = solo driver owner | 'fleet' = multi-driver organization
    org_type = Column(String(20), nullable=False, default="fleet", index=True)
    plan_tier = Column(String(20), nullable=False, default="free")  # 'free' | 'pro'
    max_drivers = Column(Integer, nullable=False, default=FLEET_FREE_MAX_DRIVERS)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    users = relationship("User", back_populates="organization")
    sessions = relationship("DrivingSession", back_populates="organization")
    alerts = relationship("SafetyAlert", back_populates="organization")
    invoices = relationship("BillingInvoice", back_populates="organization")
    dvr_devices = relationship("DvrDevice", back_populates="organization")
