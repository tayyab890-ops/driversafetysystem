"""
DriveGuard AI — Platform Superadmin Control-Plane Routes

All routes require JWT kind=superadmin (isolated SuperAdmin table).
Tenant fleet admins cannot access these endpoints.
"""
from __future__ import annotations

import json
import os
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import desc, or_
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.permissions import require_superadmin
from backend.app.core.security import hash_password
from backend.app.database.connection import get_db
from backend.app.models.alert import SafetyAlert
from backend.app.models.mobile_extensions import BillingInvoice, PlanEntitlement
from backend.app.models.organization import (
    FLEET_FREE_MAX_DRIVERS,
    FLEET_PRO_MAX_DRIVERS,
    Organization,
)
from backend.app.models.refresh_token import RefreshToken
from backend.app.models.session import DrivingSession
from backend.app.models.superadmin import AuditLog, SuperAdmin
from backend.app.models.user import User
from backend.app.services.audit import write_audit_log
from backend.app.ai.engine_config import invalidate_ai_engine_cache
from backend.app.services.email import send_temporary_password_email
from backend.app.services.platform_settings import (
    apply_platform_settings_patch,
    get_or_create_platform_settings,
    serialize_platform_settings,
)
from backend.app.websocket.manager import ws_manager

router = APIRouter(prefix="/superadmin", tags=["Superadmin"])


# ---------------------------------------------------------------------------
# Request bodies
# ---------------------------------------------------------------------------


class OrgPatchRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    plan_tier: Optional[str] = Field(default=None, pattern="^(free|pro)$")
    max_drivers: Optional[int] = Field(default=None, ge=1, le=500)
    is_suspended: Optional[bool] = None  # soft-suspend: deactivate all users


class UserPatchRequest(BaseModel):
    is_active: Optional[bool] = None
    must_change_password: Optional[bool] = None
    name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    email: Optional[EmailStr] = None
    phone: Optional[str] = Field(default=None, max_length=32)
    vehicle_id: Optional[str] = Field(default=None, max_length=100)
    role: Optional[str] = Field(default=None, pattern="^(driver|admin)$")
    organization_id: Optional[str] = None
    email_verified: Optional[bool] = None
    is_org_owner: Optional[bool] = None


class ResetPasswordRequest(BaseModel):
    temporary_password: Optional[str] = Field(default=None, max_length=128)
    send_email: bool = False

    @field_validator("temporary_password", mode="before")
    @classmethod
    def empty_password_to_none(cls, value: object) -> object:
        if value is None:
            return None
        text = str(value).strip()
        return text or None


class VerifyInvoiceRequest(BaseModel):
    approved: bool
    rejection_reason: Optional[str] = None


class PlatformSettingsPatchRequest(BaseModel):
    modules: Optional[Dict[str, Any]] = None
    thresholds: Optional[Dict[str, Any]] = None
    billing: Optional[Dict[str, Any]] = None
    mobile: Optional[Dict[str, Any]] = None


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _serialize_invoice(inv: BillingInvoice) -> dict:
    try:
        bank = json.loads(inv.bank_details_json or "{}")
    except Exception:
        bank = {}
    return {
        "id": inv.id,
        "userId": inv.user_id,
        "organizationId": inv.organization_id,
        "planCode": inv.plan_code,
        "amount": inv.amount,
        "currency": inv.currency,
        "bankDetails": bank,
        "status": inv.status,
        "paymentProofUrl": inv.payment_proof_url,
        "transactionReference": inv.transaction_reference,
        "submittedAt": inv.submitted_at.isoformat() if inv.submitted_at else None,
        "verifiedBy": inv.verified_by,
        "verifiedAt": inv.verified_at.isoformat() if inv.verified_at else None,
        "rejectionReason": inv.rejection_reason,
        "createdAt": inv.created_at.isoformat() if inv.created_at else None,
    }


def _org_stats(db: Session, org: Organization) -> dict:
    users = db.query(User).filter(User.organization_id == org.id).all()
    drivers = [u for u in users if u.role == "driver"]
    admins = [u for u in users if u.role == "admin"]
    active_drivers = sum(1 for d in drivers if d.is_active)
    sessions = db.query(DrivingSession).filter(DrivingSession.organization_id == org.id).count()
    alerts = db.query(SafetyAlert).filter(SafetyAlert.organization_id == org.id).count()
    return {
        "id": org.id,
        "name": org.name,
        "orgType": org.org_type,
        "planTier": org.plan_tier,
        "maxDrivers": org.max_drivers,
        "driversUsed": active_drivers,
        "adminCount": len(admins),
        "driverCount": len(drivers),
        "activeUserCount": sum(1 for u in users if u.is_active),
        "totalUsers": len(users),
        "sessionCount": sessions,
        "alertCount": alerts,
        "createdAt": org.created_at.isoformat() if org.created_at else None,
        "updatedAt": org.updated_at.isoformat() if org.updated_at else None,
    }


def _activate_pro_for_invoice(db: Session, inv: BillingInvoice) -> None:
    target_user = db.query(User).filter(User.id == inv.user_id).first()
    if not target_user:
        return
    ent = db.query(PlanEntitlement).filter(PlanEntitlement.user_id == target_user.id).first()
    if not ent:
        ent = PlanEntitlement(
            user_id=target_user.id,
            tier="pro",
            free_trips_used=0,
            free_trips_limit=0,
            status_label="Pro Active",
        )
        db.add(ent)
    else:
        ent.tier = "pro"
        ent.free_trips_limit = 0

    org = None
    if target_user.organization_id:
        org = db.query(Organization).filter(Organization.id == target_user.organization_id).first()
    if org:
        org.plan_tier = "pro"
        if org.org_type == "personal":
            org.max_drivers = 1
            ent.status_label = "Personal Pro (unlimited trips)"
        else:
            org.max_drivers = FLEET_PRO_MAX_DRIVERS
            ent.status_label = f"Fleet Pro ({FLEET_PRO_MAX_DRIVERS} driver seats)"
            for drv in (
                db.query(User)
                .filter(User.organization_id == org.id, User.role == "driver")
                .all()
            ):
                drv_ent = (
                    db.query(PlanEntitlement)
                    .filter(PlanEntitlement.user_id == drv.id)
                    .first()
                )
                if drv_ent:
                    drv_ent.tier = "pro"
                    drv_ent.status_label = "Fleet Driver (Pro org)"
    else:
        ent.status_label = "Pro Active"


def _ai_runtime_status() -> Dict[str, Any]:
    pretrained = settings.PRETRAINED_DIR
    files: List[str] = []
    try:
        if os.path.isdir(pretrained):
            files = [
                f
                for f in os.listdir(pretrained)
                if f.endswith((".pt", ".onnx", ".pb", ".tflite"))
            ]
            weights_dir = os.path.join(pretrained, "weights")
            if os.path.isdir(weights_dir):
                for f in os.listdir(weights_dir):
                    if f.endswith((".pt", ".onnx")):
                        files.append(f"weights/{f}")
    except Exception:
        files = []

    phone_files = [
        f for f in files if f.lower() in ("yolov8n.pt", "phone_yolov8n.pt") or "phone" in f.lower()
    ]
    weapon_files = [
        f
        for f in files
        if any(k in f.lower() for k in ("weapon", "gun", "knife", "threat"))
        or f.lower().endswith("weights/best.pt")
        or f.lower() == "weights/best.pt"
    ]
    # Prefer dedicated weapon_yolov8n.pt over generic best.pt listing
    weapon_ready = any(
        "weapon" in f.lower() or "threat" in f.lower() or f.lower() == "weights/best.pt"
        for f in files
    )

    weapon_note = (
        "Loaded: Subh775/Threat-Detection-YOLOv8n (Gun, knife, grenade, explosion). "
        "Real inference only — no simulation."
        if weapon_ready
        else "Missing weapon_yolov8n.pt in pretrained_models. Detector reports unavailable (no fake alerts)."
    )

    return {
        "pretrainedDir": pretrained,
        "modelFiles": files,
        "modules": {
            "faceMediaPipe": {
                "available": True,
                "label": "MediaPipe Face Mesh",
                "note": "468 landmarks → EAR / MAR / head pose",
            },
            "drowsiness": {
                "available": True,
                "label": "EAR / MAR Drowsiness",
                "note": "Geometry rules on MediaPipe landmarks",
            },
            "distraction": {
                "available": True,
                "label": "Head-pose Distraction",
                "note": "Yaw / pitch vs calibrated neutral (looking down ≠ phone)",
            },
            "phoneDetection": {
                "available": bool(phone_files) or any(f.lower() == "yolov8n.pt" for f in files),
                "label": "YOLOv8 Phone Object Detection",
                "note": "COCO cell-phone class via yolov8n.pt",
                "modelFiles": phone_files or [f for f in files if f.lower() == "yolov8n.pt"],
            },
            "weaponDetection": {
                "available": weapon_ready,
                "label": "Threat / Weapon YOLO",
                "note": weapon_note,
                "modelFiles": weapon_files,
                "source": "https://huggingface.co/Subh775/Threat-Detection-YOLOv8n",
                "classes": ["Gun", "explosion", "grenade", "knife"],
                "isSimulation": False,
            },
            "accidentDetection": {
                "available": True,
                "label": "Mobile IMU / GPS Collision Rules",
                "note": "On-device mobile module; thresholds controlled here (Order 3)",
            },
        },
    }


# ---------------------------------------------------------------------------
# Dashboard
# ---------------------------------------------------------------------------


@router.get("/dashboard")
def platform_dashboard(
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)

    orgs = db.query(Organization).all()
    fleet_orgs = [o for o in orgs if o.org_type == "fleet"]
    personal_orgs = [o for o in orgs if o.org_type == "personal"]
    pro_orgs = [o for o in orgs if o.plan_tier == "pro"]

    users = db.query(User).all()
    admins = [u for u in users if u.role == "admin"]
    drivers = [u for u in users if u.role == "driver"]
    active_users = [u for u in users if u.is_active]

    active_sessions = (
        db.query(DrivingSession)
        .filter(
            DrivingSession.lifecycle_state != "completed",
            DrivingSession.status != "completed",
        )
        .count()
    )
    alerts_today = (
        db.query(SafetyAlert).filter(SafetyAlert.timestamp >= today_start).count()
    )
    critical_today = (
        db.query(SafetyAlert)
        .filter(
            SafetyAlert.timestamp >= today_start,
            SafetyAlert.severity.in_(["high", "critical"]),
        )
        .count()
    )

    cat_counts = {}
    for cat in ("drowsiness", "distraction", "face_absent", "weapon", "phone", "system"):
        cat_counts[cat] = (
            db.query(SafetyAlert)
            .filter(SafetyAlert.timestamp >= today_start, SafetyAlert.category == cat)
            .count()
        )

    pending_invoices = (
        db.query(BillingInvoice).filter(BillingInvoice.status == "submitted").count()
    )
    recent_critical = (
        db.query(SafetyAlert)
        .filter(SafetyAlert.severity.in_(["high", "critical"]))
        .order_by(desc(SafetyAlert.timestamp))
        .limit(8)
        .all()
    )

    return {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "actor": {"id": admin.id, "email": admin.email},
        "organizations": {
            "total": len(orgs),
            "fleet": len(fleet_orgs),
            "personal": len(personal_orgs),
            "pro": len(pro_orgs),
            "free": len(orgs) - len(pro_orgs),
        },
        "users": {
            "total": len(users),
            "admins": len(admins),
            "drivers": len(drivers),
            "active": len(active_users),
        },
        "live": {
            "activeSessions": active_sessions,
            "monitorSockets": sum(len(v) for v in ws_manager.monitor_connections.values()),
            "driverSockets": sum(len(v) for v in ws_manager.driver_connections.values()),
            "adminSockets": len(ws_manager.admin_connections),
        },
        "alertsToday": {
            "total": alerts_today,
            "critical": critical_today,
            "byCategory": cat_counts,
        },
        "billing": {"pendingInvoices": pending_invoices},
        "recentCriticalAlerts": [
            {
                "id": a.id,
                "category": a.category,
                "title": a.title,
                "severity": a.severity,
                "organizationId": a.organization_id,
                "driverId": a.driver_id,
                "timestamp": a.timestamp.isoformat() if a.timestamp else None,
            }
            for a in recent_critical
        ],
    }


# ---------------------------------------------------------------------------
# Organizations
# ---------------------------------------------------------------------------


@router.get("/organizations")
def list_organizations(
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
    search: Optional[str] = Query(None),
    org_type: Optional[str] = Query(None),
    plan_tier: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(100, ge=1, le=500),
):
    q = db.query(Organization)
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(or_(Organization.name.ilike(like), Organization.id.ilike(like)))
    if org_type and org_type != "all":
        q = q.filter(Organization.org_type == org_type)
    if plan_tier and plan_tier != "all":
        q = q.filter(Organization.plan_tier == plan_tier)

    total = q.count()
    rows = (
        q.order_by(desc(Organization.created_at))
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )
    return {
        "organizations": [_org_stats(db, o) for o in rows],
        "total": total,
        "page": page,
        "pages": max(1, (total + limit - 1) // limit),
    }


@router.get("/organizations/{org_id}")
def get_organization(
    org_id: str,
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found.")
    members = (
        db.query(User)
        .filter(User.organization_id == org.id)
        .order_by(User.role, User.name)
        .all()
    )
    return {
        **_org_stats(db, org),
        "members": [
            {
                "id": u.id,
                "name": u.name,
                "email": u.email,
                "role": u.role,
                "isActive": u.is_active,
                "isOrgOwner": bool(u.is_org_owner),
                "vehicleId": u.vehicle_id,
                "createdAt": u.created_at.isoformat() if u.created_at else None,
            }
            for u in members
        ],
    }


@router.patch("/organizations/{org_id}")
def patch_organization(
    org_id: str,
    payload: OrgPatchRequest,
    request: Request,
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found.")

    before = {
        "name": org.name,
        "planTier": org.plan_tier,
        "maxDrivers": org.max_drivers,
    }
    if payload.name is not None:
        org.name = payload.name.strip()
    if payload.plan_tier is not None:
        org.plan_tier = payload.plan_tier
        if payload.plan_tier == "pro" and org.org_type == "fleet" and payload.max_drivers is None:
            org.max_drivers = max(org.max_drivers or 0, FLEET_PRO_MAX_DRIVERS)
        if payload.plan_tier == "free" and org.org_type == "fleet" and payload.max_drivers is None:
            org.max_drivers = FLEET_FREE_MAX_DRIVERS
    if payload.max_drivers is not None:
        org.max_drivers = payload.max_drivers

    if payload.is_suspended is not None:
        for u in db.query(User).filter(User.organization_id == org.id).all():
            # Keep personal owner ability to reopen via support; suspend = deactivate non-owners optional
            if payload.is_suspended:
                u.is_active = False
            else:
                u.is_active = True

    after = {
        "name": org.name,
        "planTier": org.plan_tier,
        "maxDrivers": org.max_drivers,
        "isSuspended": payload.is_suspended,
    }
    write_audit_log(
        db,
        actor=admin,
        action="organization.update",
        target_type="organization",
        target_id=org.id,
        before=before,
        after=after,
        request=request,
    )
    db.commit()
    db.refresh(org)
    return _org_stats(db, org)


@router.delete("/organizations/{org_id}")
def delete_organization(
    org_id: str,
    request: Request,
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found.")

    member_count = db.query(User).filter(User.organization_id == org.id).count()
    write_audit_log(
        db,
        actor=admin,
        action="organization.delete",
        target_type="organization",
        target_id=org.id,
        before={
            "name": org.name,
            "orgType": org.org_type,
            "planTier": org.plan_tier,
            "memberCount": member_count,
        },
        detail=f"Deleted organization {org.name}; members detached (SET NULL).",
        request=request,
    )
    # Users / invoices / sessions FK ondelete=SET NULL; vehicles CASCADE.
    db.delete(org)
    db.commit()
    return {"deleted": True, "id": org_id, "membersDetached": member_count}


# ---------------------------------------------------------------------------
# Users (tenant)
# ---------------------------------------------------------------------------


@router.get("/users")
def list_users(
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
    search: Optional[str] = Query(None),
    role: Optional[str] = Query(None),
    organization_id: Optional[str] = Query(None),
    is_active: Optional[bool] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(100, ge=1, le=500),
):
    q = db.query(User)
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(
            or_(User.name.ilike(like), User.email.ilike(like), User.id.ilike(like))
        )
    if role and role != "all":
        q = q.filter(User.role == role)
    if organization_id:
        q = q.filter(User.organization_id == organization_id)
    if is_active is not None:
        q = q.filter(User.is_active == is_active)

    total = q.count()
    rows = q.order_by(desc(User.created_at)).offset((page - 1) * limit).limit(limit).all()
    org_ids = {u.organization_id for u in rows if u.organization_id}
    org_map = {}
    if org_ids:
        for o in db.query(Organization).filter(Organization.id.in_(org_ids)).all():
            org_map[o.id] = o

    result = []
    for u in rows:
        org = org_map.get(u.organization_id)
        ent = db.query(PlanEntitlement).filter(PlanEntitlement.user_id == u.id).first()
        result.append(_serialize_user_row(u, org, ent))

    return {
        "users": result,
        "total": total,
        "page": page,
        "pages": max(1, (total + limit - 1) // limit),
    }


def _serialize_user_row(
    u: User,
    org: Optional[Organization] = None,
    ent: Optional[PlanEntitlement] = None,
) -> dict:
    return {
        "id": u.id,
        "name": u.name,
        "email": u.email,
        "role": u.role,
        "isActive": u.is_active,
        "isOrgOwner": bool(getattr(u, "is_org_owner", False)),
        "mustChangePassword": bool(u.must_change_password),
        "emailVerified": bool(getattr(u, "email_verified", True)),
        "pendingEmail": getattr(u, "pending_email", None),
        "organizationId": u.organization_id,
        "organizationName": org.name if org else None,
        "orgType": org.org_type if org else None,
        "planTier": (org.plan_tier if org else (ent.tier if ent else None)),
        "vehicleId": u.vehicle_id,
        "phone": u.phone,
        "avatar": u.avatar,
        "oauthProvider": u.oauth_provider,
        "createdAt": u.created_at.isoformat() if u.created_at else None,
        "updatedAt": u.updated_at.isoformat() if u.updated_at else None,
    }


@router.get("/users/{user_id}")
def get_user(
    user_id: str,
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    org = (
        db.query(Organization).filter(Organization.id == user.organization_id).first()
        if user.organization_id
        else None
    )
    ent = db.query(PlanEntitlement).filter(PlanEntitlement.user_id == user.id).first()
    trip_count = db.query(DrivingSession).filter(DrivingSession.driver_id == user.id).count()
    alert_count = db.query(SafetyAlert).filter(SafetyAlert.driver_id == user.id).count()
    return {
        **_serialize_user_row(user, org, ent),
        "tripCount": trip_count,
        "alertCount": alert_count,
    }


@router.patch("/users/{user_id}")
def patch_user(
    user_id: str,
    payload: UserPatchRequest,
    request: Request,
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    before = {
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "phone": user.phone,
        "vehicleId": user.vehicle_id,
        "organizationId": user.organization_id,
        "isActive": user.is_active,
        "mustChangePassword": user.must_change_password,
        "emailVerified": bool(getattr(user, "email_verified", True)),
        "isOrgOwner": bool(getattr(user, "is_org_owner", False)),
    }

    if payload.name is not None:
        user.name = payload.name.strip()
    if payload.email is not None:
        new_email = str(payload.email).strip().lower()
        clash = db.query(User).filter(User.email == new_email, User.id != user.id).first()
        if clash:
            raise HTTPException(status_code=409, detail="That email is already in use.")
        user.email = new_email
        user.pending_email = None
    if payload.phone is not None:
        user.phone = payload.phone.strip()[:32] or None
    if payload.vehicle_id is not None:
        user.vehicle_id = payload.vehicle_id.strip()[:100] or None
    if payload.role is not None:
        user.role = payload.role
    if payload.organization_id is not None:
        org_id = payload.organization_id.strip() or None
        if org_id and not db.query(Organization).filter(Organization.id == org_id).first():
            raise HTTPException(status_code=404, detail="Organization not found.")
        user.organization_id = org_id
    if payload.is_active is not None:
        user.is_active = payload.is_active
    if payload.must_change_password is not None:
        user.must_change_password = payload.must_change_password
    if payload.email_verified is not None:
        user.email_verified = payload.email_verified
    if payload.is_org_owner is not None:
        user.is_org_owner = payload.is_org_owner

    after = {
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "phone": user.phone,
        "vehicleId": user.vehicle_id,
        "organizationId": user.organization_id,
        "isActive": user.is_active,
        "mustChangePassword": user.must_change_password,
        "emailVerified": bool(user.email_verified),
        "isOrgOwner": bool(user.is_org_owner),
    }
    write_audit_log(
        db,
        actor=admin,
        action="user.update",
        target_type="user",
        target_id=user.id,
        before=before,
        after=after,
        request=request,
    )
    db.commit()
    db.refresh(user)
    org = (
        db.query(Organization).filter(Organization.id == user.organization_id).first()
        if user.organization_id
        else None
    )
    ent = db.query(PlanEntitlement).filter(PlanEntitlement.user_id == user.id).first()
    return _serialize_user_row(user, org, ent)


@router.delete("/users/{user_id}")
def delete_user(
    user_id: str,
    request: Request,
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    write_audit_log(
        db,
        actor=admin,
        action="user.delete",
        target_type="user",
        target_id=user.id,
        before={"email": user.email, "role": user.role, "organizationId": user.organization_id},
        detail=f"Deleted user {user.email}",
        request=request,
    )
    db.delete(user)
    db.commit()
    return {"deleted": True, "id": user_id}


@router.post("/users/{user_id}/reset-password")
def reset_user_password(
    user_id: str,
    payload: ResetPasswordRequest,
    request: Request,
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    import secrets

    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    temp = (payload.temporary_password or "").strip()
    if not temp:
        temp = (
            f"DG-{''.join(secrets.choice(alphabet) for _ in range(4))}-"
            f"{''.join(secrets.choice(alphabet) for _ in range(4))}!"
        )
    if len(temp) < 8:
        raise HTTPException(status_code=422, detail="Temporary password must be at least 8 characters.")

    user.hashed_password = hash_password(temp)
    user.must_change_password = True
    db.query(RefreshToken).filter(RefreshToken.user_id == user.id).update({"revoked": True})

    email_result: dict = {"sent": False, "mode": "skipped", "detail": "Email not requested."}
    if payload.send_email:
        email_result = send_temporary_password_email(
            user.email,
            user.name,
            temp,
            context="password_reset",
        )

    write_audit_log(
        db,
        actor=admin,
        action="user.reset_password",
        target_type="user",
        target_id=user.id,
        detail=f"Password reset by platform superadmin; emailSent={bool(email_result.get('sent'))}",
        request=request,
    )
    db.commit()
    return {
        "id": user.id,
        "temporaryPassword": temp,
        "mustChangePassword": True,
        "emailSent": bool(email_result.get("sent")),
        "emailMode": str(email_result.get("mode", "")),
        "emailStatus": str(email_result.get("detail", "")),
    }


# ---------------------------------------------------------------------------
# Billing (cross-tenant)
# ---------------------------------------------------------------------------


@router.get("/billing/invoices")
def list_all_invoices(
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
    status_filter: Optional[str] = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    limit: int = Query(100, ge=1, le=500),
):
    q = db.query(BillingInvoice)
    if status_filter and status_filter != "all":
        q = q.filter(BillingInvoice.status == status_filter)
    total = q.count()
    rows = (
        q.order_by(desc(BillingInvoice.created_at))
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    user_ids = {r.user_id for r in rows}
    org_ids = {r.organization_id for r in rows if r.organization_id}
    user_map = {
        u.id: u for u in db.query(User).filter(User.id.in_(user_ids)).all()
    } if user_ids else {}
    org_map = {
        o.id: o for o in db.query(Organization).filter(Organization.id.in_(org_ids)).all()
    } if org_ids else {}

    invoices = []
    for inv in rows:
        data = _serialize_invoice(inv)
        u = user_map.get(inv.user_id)
        o = org_map.get(inv.organization_id) if inv.organization_id else None
        data["userName"] = u.name if u else None
        data["userEmail"] = u.email if u else None
        data["organizationName"] = o.name if o else None
        data["orgType"] = o.org_type if o else None
        invoices.append(data)

    return {
        "invoices": invoices,
        "total": total,
        "page": page,
        "pages": max(1, (total + limit - 1) // limit),
        "pendingCount": db.query(BillingInvoice)
        .filter(BillingInvoice.status == "submitted")
        .count(),
    }


@router.patch("/billing/invoices/{invoice_id}/verify")
def verify_invoice_platform(
    invoice_id: str,
    payload: VerifyInvoiceRequest,
    request: Request,
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    inv = db.query(BillingInvoice).filter(BillingInvoice.id == invoice_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found.")
    if inv.status not in ("submitted", "draft", "rejected"):
        raise HTTPException(
            status_code=400,
            detail=f"Invoice status '{inv.status}' cannot be verified.",
        )

    before = {"status": inv.status}
    now = datetime.now(timezone.utc)
    inv.verified_by = admin.id
    inv.verified_at = now

    if payload.approved:
        inv.status = "verified"
        inv.rejection_reason = None
        _activate_pro_for_invoice(db, inv)
    else:
        if not (payload.rejection_reason or "").strip():
            raise HTTPException(status_code=422, detail="rejection_reason is required when rejecting.")
        inv.status = "rejected"
        inv.rejection_reason = payload.rejection_reason.strip()

    write_audit_log(
        db,
        actor=admin,
        action="billing.invoice_verify" if payload.approved else "billing.invoice_reject",
        target_type="billing_invoice",
        target_id=inv.id,
        before=before,
        after={"status": inv.status, "rejectionReason": inv.rejection_reason},
        request=request,
    )
    db.commit()
    db.refresh(inv)
    return _serialize_invoice(inv)


# ---------------------------------------------------------------------------
# AI / Platform settings
# ---------------------------------------------------------------------------


@router.get("/ai/status")
def ai_status(
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    cfg = serialize_platform_settings(get_or_create_platform_settings(db))
    runtime = _ai_runtime_status()
    return {"config": cfg, "runtime": runtime}


@router.get("/ai/config")
def get_ai_config(
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    return serialize_platform_settings(get_or_create_platform_settings(db))


@router.patch("/ai/config")
def patch_ai_config(
    payload: PlatformSettingsPatchRequest,
    request: Request,
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    row = get_or_create_platform_settings(db)
    before = serialize_platform_settings(row)
    try:
        apply_platform_settings_patch(
            row,
            {
                "modules": payload.modules or {},
                "thresholds": payload.thresholds or {},
                "billing": payload.billing or {},
                "mobile": payload.mobile or {},
            },
            actor_id=admin.id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    after = serialize_platform_settings(row)
    write_audit_log(
        db,
        actor=admin,
        action="platform_settings.update",
        target_type="platform_settings",
        target_id=row.id,
        before=before,
        after=after,
        request=request,
    )
    db.commit()
    db.refresh(row)
    invalidate_ai_engine_cache()
    return serialize_platform_settings(row)


# ---------------------------------------------------------------------------
# Health + Alerts + Audit
# ---------------------------------------------------------------------------


@router.get("/health")
def platform_health(
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    t0 = time.perf_counter()
    db_ok = False
    try:
        db.execute(__import__("sqlalchemy").text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False
    db_ms = round((time.perf_counter() - t0) * 1000, 1)

    smtp_configured = bool(
        getattr(settings, "SMTP_HOST", "")
        and getattr(settings, "SMTP_USER", "")
        and getattr(settings, "SMTP_PASSWORD", "")
    )

    return {
        "status": "healthy" if db_ok else "degraded",
        "database": {"connected": db_ok, "latencyMs": db_ms},
        "smtp": {"configured": smtp_configured},
        "websockets": {
            "monitorSessions": len(ws_manager.monitor_connections),
            "monitorSockets": sum(len(v) for v in ws_manager.monitor_connections.values()),
            "driverSockets": sum(len(v) for v in ws_manager.driver_connections.values()),
            "adminSockets": len(ws_manager.admin_connections),
        },
        "runtime": _ai_runtime_status(),
        "version": settings.VERSION,
        "env": settings.ENV,
        "checkedAt": datetime.now(timezone.utc).isoformat(),
        "checkedBy": admin.email,
    }


@router.get("/alerts")
def list_global_alerts(
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
    category: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    q = db.query(SafetyAlert)
    if category and category != "all":
        q = q.filter(SafetyAlert.category == category)
    if severity and severity != "all":
        q = q.filter(SafetyAlert.severity == severity)
    total = q.count()
    rows = (
        q.order_by(desc(SafetyAlert.timestamp))
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )
    return {
        "alerts": [
            {
                "id": a.id,
                "category": a.category,
                "title": a.title,
                "description": a.description,
                "severity": a.severity,
                "organizationId": a.organization_id,
                "driverId": a.driver_id,
                "sessionId": a.session_id,
                "timestamp": a.timestamp.isoformat() if a.timestamp else None,
                "adminTriageStatus": a.admin_triage_status,
            }
            for a in rows
        ],
        "total": total,
        "page": page,
        "pages": max(1, (total + limit - 1) // limit),
    }


@router.get("/audit-logs")
def list_audit_logs(
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
    action: Optional[str] = Query(None),
    target_type: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(30, ge=1, le=100),
):
    q = db.query(AuditLog)
    if action:
        q = q.filter(AuditLog.action.ilike(f"%{action.strip()}%"))
    if target_type and target_type != "all":
        q = q.filter(AuditLog.target_type == target_type)
    total = q.count()
    rows = (
        q.order_by(desc(AuditLog.created_at))
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )
    return {
        "logs": [
            {
                "id": r.id,
                "actorId": r.actor_id,
                "actorEmail": r.actor_email,
                "action": r.action,
                "targetType": r.target_type,
                "targetId": r.target_id,
                "detail": r.detail,
                "ipAddress": r.ip_address,
                "createdAt": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
        "total": total,
        "page": page,
        "pages": max(1, (total + limit - 1) // limit),
    }
