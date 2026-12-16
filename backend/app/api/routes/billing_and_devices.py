"""
DriveGuard AI — Store-Compliant Billing Split, Push Tokens & Mobile Config Routes
- Mobile reads read-only PlanEntitlement via GET /api/billing/status (ADR-0003).
- Web Portal handles Invoice generation, Payment Proof upload, and Admin verification.
"""
import json
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import desc
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.permissions import get_current_user, require_admin
from backend.app.database.connection import get_db
from backend.app.models.mobile_extensions import (
    BillingInvoice,
    DevicePushToken,
    PlanEntitlement,
)
from backend.app.models.organization import (
    FLEET_FREE_MAX_DRIVERS,
    FLEET_PRO_MAX_DRIVERS,
    PERSONAL_FREE_TRIP_LIMIT,
    Organization,
)
from backend.app.models.user import User

router = APIRouter(tags=["Billing & Devices"])

BANK_TRANSFER_DETAILS = {
    "bankName": "DriveGuard Commercial Bank",
    "accountTitle": "DriveGuard AI Fleet Services Ltd.",
    "accountNumber": "DG-9042-8810-4419",
    "iban": "PK00DGAI000904288104419",
    "swiftCode": "DGAIPKKA",
    "instructions": "Include your Invoice ID in the transfer reference, then upload your transaction receipt on the Web Portal.",
}


class PushTokenRequest(BaseModel):
    token: str = Field(..., min_length=6, max_length=255)
    platform: str = Field(default="ios", max_length=20)


class CreateInvoiceRequest(BaseModel):
    plan_code: str = "fleet_pro_monthly"
    amount: float = 49.0
    currency: str = "USD"


class SubmitProofRequest(BaseModel):
    transaction_reference: str = Field(..., min_length=3, max_length=120)
    payment_proof_url: Optional[str] = None


class VerifyInvoiceRequest(BaseModel):
    approved: bool
    rejection_reason: Optional[str] = None


def _org_for_user(db: Session, user: User) -> Optional[Organization]:
    if not user.organization_id:
        return None
    return db.query(Organization).filter(Organization.id == user.organization_id).first()


def _drivers_used(db: Session, org_id: str) -> int:
    return (
        db.query(User)
        .filter(
            User.organization_id == org_id,
            User.role == "driver",
            User.is_active == True,  # noqa: E712
        )
        .count()
    )


def _get_or_create_entitlement(db: Session, user: User) -> PlanEntitlement:
    ent = db.query(PlanEntitlement).filter(PlanEntitlement.user_id == user.id).first()
    if not ent:
        org = _org_for_user(db, user)
        org_type = (org.org_type if org else "fleet") or "fleet"
        plan_tier = (org.plan_tier if org else "free") or "free"
        if org_type == "personal":
            tier = plan_tier
            trip_limit = 0 if tier == "pro" else PERSONAL_FREE_TRIP_LIMIT
            label = (
                "Personal Pro (unlimited trips)"
                if tier == "pro"
                else f"Personal Free (0 of {PERSONAL_FREE_TRIP_LIMIT} trips used)"
            )
        else:
            tier = plan_tier
            trip_limit = 0
            seats = org.max_drivers if org else FLEET_FREE_MAX_DRIVERS
            if user.role == "admin":
                label = (
                    f"Fleet Pro ({seats} driver seats)"
                    if tier == "pro"
                    else f"Fleet Free ({seats} driver seats)"
                )
            else:
                label = f"Fleet Driver ({tier.title()} org)"
        ent = PlanEntitlement(
            user_id=user.id,
            tier=tier,
            free_trips_used=0,
            free_trips_limit=trip_limit,
            status_label=label,
        )
        db.add(ent)
        db.commit()
        db.refresh(ent)
    return ent


@router.get("/billing/status")
def get_billing_status(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Read-only mobile Plan Entitlement endpoint (Apple 3.1.1 & Play Payments compliant)."""
    ent = _get_or_create_entitlement(db, user)
    org = _org_for_user(db, user)
    org_type = (org.org_type if org else None) or "fleet"
    plan_tier = (org.plan_tier if org else ent.tier) or "free"
    max_drivers = org.max_drivers if org else None
    drivers_used = _drivers_used(db, org.id) if org else 0
    account_mode = "personal" if org_type == "personal" else "fleet"

    return {
        "tier": ent.tier if org_type == "personal" else plan_tier,
        "accountMode": account_mode,
        "orgType": org_type,
        "planTier": plan_tier,
        "maxDrivers": max_drivers,
        "driversUsed": drivers_used,
        "freeTripsUsed": ent.free_trips_used,
        "freeTripsLimit": ent.free_trips_limit,
        "statusLabel": ent.status_label,
        "isOrgOwner": bool(getattr(user, "is_org_owner", False)),
        "syncedAt": (ent.updated_at or datetime.now(timezone.utc)).isoformat(),
    }


@router.post("/billing/invoices", status_code=201)
def create_web_invoice(
    payload: CreateInvoiceRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Web Portal Only: Generate downloadable invoice with bank transfer details."""
    inv = BillingInvoice(
        organization_id=user.organization_id,
        user_id=user.id,
        plan_code=payload.plan_code,
        amount=payload.amount,
        currency=payload.currency,
        bank_details_json=json.dumps(BANK_TRANSFER_DETAILS),
        status="draft",
    )
    db.add(inv)
    db.commit()
    db.refresh(inv)
    return _serialize_invoice(inv)


@router.get("/billing/invoices")
def list_my_invoices(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(BillingInvoice)
        .filter(BillingInvoice.user_id == user.id)
        .order_by(desc(BillingInvoice.created_at))
        .all()
    )
    return {"invoices": [_serialize_invoice(r) for r in rows]}


@router.post("/billing/invoices/{invoice_id}/proof")
def submit_invoice_payment_proof(
    invoice_id: str,
    payload: SubmitProofRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Web Portal Only: Customer uploads payment proof and marks invoice as paid/submitted."""
    inv = db.query(BillingInvoice).filter(BillingInvoice.id == invoice_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found.")
    if inv.user_id != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="Not authorized.")

    inv.transaction_reference = payload.transaction_reference.strip()
    inv.payment_proof_url = payload.payment_proof_url
    inv.status = "submitted"
    inv.submitted_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(inv)
    return _serialize_invoice(inv)


@router.get("/admin/billing/invoices")
def admin_list_invoices(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Web Portal Only: Admin lists organization invoices awaiting/after verification."""
    query = db.query(BillingInvoice)
    if admin.organization_id:
        query = query.filter(BillingInvoice.organization_id == admin.organization_id)
    rows = query.order_by(desc(BillingInvoice.created_at)).all()
    return {"invoices": [_serialize_invoice(r) for r in rows]}


@router.patch("/admin/billing/invoices/{invoice_id}/verify")
def admin_verify_invoice(
    invoice_id: str,
    payload: VerifyInvoiceRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Fleet Managers can no longer self-approve Pro upgrades.
    Cross-tenant payment verification is restricted to Platform Superadmin
    via PATCH /api/superadmin/billing/invoices/{id}/verify.
    """
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail=(
            "Invoice verification is restricted to Platform Superadmin. "
            "Submit payment proof and wait for platform review."
        ),
    )


@router.post("/devices/push-token")
def register_push_token(
    payload: PushTokenRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = db.query(DevicePushToken).filter(DevicePushToken.token == payload.token).first()
    if existing:
        existing.user_id = user.id
        existing.platform = payload.platform
    else:
        db.add(DevicePushToken(user_id=user.id, token=payload.token, platform=payload.platform))
    db.commit()
    return {"registered": True}


@router.delete("/devices/push-token")
def unregister_push_token(
    payload: PushTokenRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(DevicePushToken).filter(
        DevicePushToken.user_id == user.id,
        DevicePushToken.token == payload.token,
    ).delete()
    db.commit()
    return {"unregistered": True}


@router.get("/config/mobile")
def get_mobile_config(db: Session = Depends(get_db)):
    """Public mobile remote config + Fleet Policy Bounds (platform settings aware)."""
    try:
        from backend.app.services.platform_settings import get_or_create_platform_settings

        cfg = get_or_create_platform_settings(db)
        min_ios = cfg.min_ios_version or settings.MIN_IOS_VERSION
        min_android = cfg.min_android_version or settings.MIN_ANDROID_VERSION
        modules = {
            "drowsinessEnabled": bool(cfg.drowsiness_enabled),
            "distractionEnabled": bool(cfg.distraction_enabled),
            "phoneDetectionEnabled": bool(cfg.phone_detection_enabled),
            "weaponDetectionEnabled": bool(cfg.weapon_detection_enabled),
            "accidentDetectionEnabled": bool(cfg.accident_detection_enabled),
        }
        accident = {
            "gForceThreshold": float(cfg.accident_g_force_threshold),
            "speedDropKmh": float(cfg.accident_speed_drop_kmh),
            "speedDropWindowS": float(cfg.accident_speed_drop_window_s),
            "cooldownSeconds": float(cfg.accident_cooldown_seconds),
        }
    except Exception:
        min_ios = settings.MIN_IOS_VERSION
        min_android = settings.MIN_ANDROID_VERSION
        modules = {
            "drowsinessEnabled": True,
            "distractionEnabled": True,
            "phoneDetectionEnabled": True,
            "weaponDetectionEnabled": True,
            "accidentDetectionEnabled": True,
        }
        accident = {
            "gForceThreshold": 3.0,
            "speedDropKmh": 25.0,
            "speedDropWindowS": 3.0,
            "cooldownSeconds": 30.0,
        }

    return {
        "minIosVersion": min_ios,
        "minAndroidVersion": min_android,
        "modules": modules,
        "accident": accident,
        "fleetPolicyBounds": {
            "minDrowsyMs": 700,
            "maxDrowsyMs": 1800,
            "minMicrosleepMs": 1300,
            "maxMicrosleepMs": 2600,
            "minDistractionMs": 500,
            "maxDistractionMs": 1500,
            "minFaceAbsentMs": 1500,
            "maxFaceAbsentMs": 5000,
            "minEarThreshold": 0.15,
            "maxEarThreshold": 0.24,
            "minYawDegrees": 15,
            "maxYawDegrees": 32,
            "minPitchDownDegrees": -26,
            "maxPitchDownDegrees": -12,
        },
    }


def _serialize_invoice(inv: BillingInvoice) -> dict:
    return {
        "id": inv.id,
        "userId": inv.user_id,
        "planCode": inv.plan_code,
        "amount": inv.amount,
        "currency": inv.currency,
        "bankDetails": json.loads(inv.bank_details_json),
        "status": inv.status,
        "paymentProofUrl": inv.payment_proof_url,
        "transactionReference": inv.transaction_reference,
        "submittedAt": inv.submitted_at.isoformat() if inv.submitted_at else None,
        "verifiedBy": inv.verified_by,
        "verifiedAt": inv.verified_at.isoformat() if inv.verified_at else None,
        "rejectionReason": inv.rejection_reason,
        "createdAt": inv.created_at.isoformat() if inv.created_at else None,
    }
