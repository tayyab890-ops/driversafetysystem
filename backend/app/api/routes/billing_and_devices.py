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


def _get_or_create_entitlement(db: Session, user: User) -> PlanEntitlement:
    ent = db.query(PlanEntitlement).filter(PlanEntitlement.user_id == user.id).first()
    if not ent:
        tier = "pro" if user.role == "admin" else "free"
        ent = PlanEntitlement(
            user_id=user.id,
            tier=tier,
            free_trips_used=0,
            free_trips_limit=10,
            status_label="Fleet Pro Organization" if tier == "pro" else "Free Tier (0 of 10 trips used)",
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
    return {
        "tier": ent.tier,
        "freeTripsUsed": ent.free_trips_used,
        "freeTripsLimit": ent.free_trips_limit,
        "statusLabel": ent.status_label,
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
    """Web Portal Only: Admin lists all customer invoices awaiting/after verification."""
    rows = db.query(BillingInvoice).order_by(desc(BillingInvoice.created_at)).all()
    return {"invoices": [_serialize_invoice(r) for r in rows]}


@router.patch("/admin/billing/invoices/{invoice_id}/verify")
def admin_verify_invoice(
    invoice_id: str,
    payload: VerifyInvoiceRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Web Portal Only: Admin verifies manual transfer proof and activates Pro Plan Entitlement."""
    inv = db.query(BillingInvoice).filter(BillingInvoice.id == invoice_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found.")

    now = datetime.now(timezone.utc)
    inv.verified_by = admin.id
    inv.verified_at = now
    if payload.approved:
        inv.status = "verified"
        inv.rejection_reason = None
        target_user = db.query(User).filter(User.id == inv.user_id).first()
        if target_user:
            ent = _get_or_create_entitlement(db, target_user)
            ent.tier = "pro"
            ent.status_label = "Fleet Pro Active"
    else:
        inv.status = "rejected"
        inv.rejection_reason = payload.rejection_reason or "Transfer verification failed."

    db.commit()
    db.refresh(inv)
    return _serialize_invoice(inv)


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
def get_mobile_config():
    """Public mobile remote config + Fleet Policy Bounds."""
    return {
        "minIosVersion": settings.MIN_IOS_VERSION,
        "minAndroidVersion": settings.MIN_ANDROID_VERSION,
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
