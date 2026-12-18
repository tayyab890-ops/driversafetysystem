"""
DriveGuard AI — Mobile Phase 2 Extension Models
ConsentRecord, DriverPreference, DevicePushToken, PasswordResetCode, PlanEntitlement, BillingInvoice
"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Float, Boolean, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from backend.app.database.connection import Base


class ConsentRecord(Base):
    __tablename__ = "consent_records"

    id = Column(String(50), primary_key=True, default=lambda: f"CNS-{uuid.uuid4().hex[:8].upper()}")
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    policy_version = Column(String(40), nullable=False)
    consent_type = Column(String(40), nullable=False)
    accepted = Column(Boolean, nullable=False, default=True)
    accepted_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="consent_records")


class DriverPreference(Base):
    __tablename__ = "driver_preferences"

    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    preset = Column(String(20), nullable=False, default="balanced")
    thresholds_json = Column(Text, nullable=False)
    voice_prompts_enabled = Column(Boolean, nullable=False, default=True)
    chime_volume = Column(Float, nullable=False, default=0.85)
    haptics_enabled = Column(Boolean, nullable=False, default=True)
    auto_night_mode = Column(Boolean, nullable=False, default=True)
    opt_in_mileage = Column(Boolean, nullable=False, default=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="preferences")


class DevicePushToken(Base):
    __tablename__ = "device_push_tokens"

    id = Column(String(50), primary_key=True, default=lambda: f"PSH-{uuid.uuid4().hex[:8].upper()}")
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token = Column(String(255), unique=True, nullable=False, index=True)
    platform = Column(String(20), nullable=False, default="ios")
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="push_tokens")


class PasswordResetCode(Base):
    """OTP codes for password reset, signup verify, and email change."""

    __tablename__ = "password_reset_codes"

    id = Column(String(50), primary_key=True, default=lambda: f"PRC-{uuid.uuid4().hex[:8].upper()}")
    email = Column(String(120), nullable=False, index=True)
    code_hash = Column(String(64), nullable=False)
    # 'password_reset' | 'signup_verify' | 'email_change'
    purpose = Column(String(40), nullable=False, default="password_reset", index=True)
    user_id = Column(String(50), nullable=True, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class PlanEntitlement(Base):
    __tablename__ = "plan_entitlements"

    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    tier = Column(String(20), nullable=False, default="free")  # 'free' | 'pro'
    free_trips_used = Column(Integer, nullable=False, default=0)
    free_trips_limit = Column(Integer, nullable=False, default=10)
    status_label = Column(String(120), nullable=False, default="Free Tier (0 of 10 trips used)")
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="plan_entitlement")


class BillingInvoice(Base):
    """Web Portal Only (ADR-0003): Manual bank-transfer invoicing & admin verification."""
    __tablename__ = "billing_invoices"

    id = Column(String(50), primary_key=True, default=lambda: f"INV-{uuid.uuid4().hex[:8].upper()}")
    organization_id = Column(String(50), ForeignKey("organizations.id", ondelete="SET NULL"), nullable=True, index=True)
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    plan_code = Column(String(40), nullable=False, default="fleet_pro_monthly")
    amount = Column(Float, nullable=False, default=49.0)
    currency = Column(String(10), nullable=False, default="USD")
    bank_details_json = Column(Text, nullable=False)
    status = Column(String(20), nullable=False, default="draft")  # 'draft' | 'submitted' | 'verified' | 'rejected'
    payment_proof_url = Column(String(500), nullable=True)
    transaction_reference = Column(String(120), nullable=True)
    submitted_at = Column(DateTime(timezone=True), nullable=True)
    verified_by = Column(String(50), nullable=True)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    rejection_reason = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    organization = relationship("Organization", back_populates="invoices")
    user = relationship("User", back_populates="invoices")
