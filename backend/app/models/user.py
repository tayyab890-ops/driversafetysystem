"""
DriveGuard AI — User Model (Driver & Admin)
"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from backend.app.database.connection import Base


class User(Base):
    __tablename__ = "users"

    id = Column(
        String(50),
        primary_key=True,
        default=lambda: f"USR-{uuid.uuid4().hex[:8].upper()}",
    )
    organization_id = Column(
        String(50),
        ForeignKey("organizations.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    name = Column(String(100), nullable=False)
    email = Column(String(120), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default="driver")  # 'driver' | 'admin'
    vehicle_id = Column(String(100), nullable=True)
    phone = Column(String(32), nullable=True)
    avatar = Column(String(255), nullable=True)
    oauth_provider = Column(String(20), nullable=True)
    oauth_sub = Column(String(255), nullable=True, index=True)
    is_active = Column(Boolean, default=True)
    must_change_password = Column(Boolean, nullable=False, default=False)
    # Public signup must verify email OTP before session tokens are issued
    email_verified = Column(Boolean, nullable=False, default=False)
    # Pending email change awaiting OTP confirmation
    pending_email = Column(String(120), nullable=True)
    # True for Personal Driver owners and Fleet Manager (admin) owners of an organization
    is_org_owner = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    # Relationships
    organization = relationship("Organization", back_populates="users")
    sessions = relationship("DrivingSession", back_populates="driver", cascade="all, delete-orphan")
    alerts = relationship("SafetyAlert", back_populates="driver", cascade="all, delete-orphan")
    refresh_tokens = relationship("RefreshToken", back_populates="user", cascade="all, delete-orphan")
    consent_records = relationship("ConsentRecord", back_populates="user", cascade="all, delete-orphan")
    preferences = relationship("DriverPreference", back_populates="user", uselist=False, cascade="all, delete-orphan")
    push_tokens = relationship("DevicePushToken", back_populates="user", cascade="all, delete-orphan")
    plan_entitlement = relationship("PlanEntitlement", back_populates="user", uselist=False, cascade="all, delete-orphan")
    invoices = relationship("BillingInvoice", back_populates="user", cascade="all, delete-orphan")
