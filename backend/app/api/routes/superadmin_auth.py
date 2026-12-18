"""
DriveGuard AI — Platform Superadmin Authentication (isolated from tenant auth)

Endpoints live under /api/superadmin/auth/*
- Never registered via public signup
- JWT kind="superadmin" only
- Separate refresh cookie path + table
- Account lockout after failed attempts
"""
from __future__ import annotations

import hashlib
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.permissions import require_superadmin
from backend.app.core.security import (
    create_access_token,
    create_refresh_token,
    hash_password,
    verify_password,
)
from backend.app.database.connection import get_db
from backend.app.models.superadmin import SuperAdmin, SuperAdminRefreshToken
from backend.app.services.audit import write_audit_log

logger = logging.getLogger("SuperadminAuth")
router = APIRouter(prefix="/superadmin/auth", tags=["Superadmin Auth"])

COOKIE_NAME = "dg_sa_refresh_token"
COOKIE_PATH = "/api/superadmin/auth"


class SuperadminLoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)
    device_id: Optional[str] = "default"
    platform: Optional[str] = "web"


class SuperadminRefreshRequest(BaseModel):
    refresh_token: Optional[str] = None
    device_id: Optional[str] = None
    platform: Optional[str] = None


class SuperadminChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)


class SuperadminProfile(BaseModel):
    id: str
    name: str
    email: str
    role: str = "superadmin"
    is_active: bool
    must_change_password: bool
    last_login_at: Optional[str] = None


class SuperadminTokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: SuperadminProfile


def _utc_aware(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _serialize(admin: SuperAdmin) -> SuperadminProfile:
    return SuperadminProfile(
        id=admin.id,
        name=admin.name,
        email=admin.email,
        role="superadmin",
        is_active=bool(admin.is_active),
        must_change_password=bool(admin.must_change_password),
        last_login_at=admin.last_login_at.isoformat() if admin.last_login_at else None,
    )


def _set_cookie(response: Response, raw_token: str) -> None:
    response.set_cookie(
        key=COOKIE_NAME,
        value=raw_token,
        httponly=True,
        secure=getattr(settings, "COOKIE_SECURE", False),
        samesite="lax",
        path=COOKIE_PATH,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
    )


def _clear_cookie(response: Response) -> None:
    response.delete_cookie(key=COOKIE_NAME, path=COOKIE_PATH)


def _issue_tokens(
    db: Session,
    response: Response,
    admin: SuperAdmin,
    device_id: Optional[str] = "default",
    platform: Optional[str] = "web",
) -> SuperadminTokenResponse:
    dev_id = (device_id or "default")[:128]
    plat = (platform or "web")[:20]

    access_token = create_access_token(
        {
            "sub": admin.id,
            "role": "superadmin",
            "kind": "superadmin",
            "email": admin.email,
        }
    )
    raw_refresh, token_hash = create_refresh_token(admin.id)

    db.query(SuperAdminRefreshToken).filter(
        SuperAdminRefreshToken.super_admin_id == admin.id,
        SuperAdminRefreshToken.device_id == dev_id,
        SuperAdminRefreshToken.revoked == False,  # noqa: E712
    ).update({"revoked": True})

    db.add(
        SuperAdminRefreshToken(
            token_hash=token_hash,
            super_admin_id=admin.id,
            device_id=dev_id,
            platform=plat,
            expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        )
    )
    db.commit()

    _set_cookie(response, raw_refresh)
    return SuperadminTokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        user=_serialize(admin),
    )


def _is_locked(admin: SuperAdmin) -> bool:
    until = _utc_aware(admin.locked_until)
    return bool(until and until > datetime.now(timezone.utc))


@router.post("/login", response_model=SuperadminTokenResponse)
def superadmin_login(
    payload: SuperadminLoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    email = payload.email.strip().lower()
    admin = db.query(SuperAdmin).filter(SuperAdmin.email == email).first()

    # Uniform error to avoid account enumeration
    invalid = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid email or password.",
    )

    if not admin:
        raise invalid

    if not admin.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Superadmin account deactivated.",
        )

    if _is_locked(admin):
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail="Account temporarily locked due to failed login attempts. Try again later.",
        )

    if not verify_password(payload.password, admin.hashed_password):
        admin.failed_login_count = int(admin.failed_login_count or 0) + 1
        max_fails = int(getattr(settings, "SUPERADMIN_MAX_FAILED_LOGINS", 5))
        lock_mins = int(getattr(settings, "SUPERADMIN_LOCKOUT_MINUTES", 15))
        if admin.failed_login_count >= max_fails:
            admin.locked_until = datetime.now(timezone.utc) + timedelta(minutes=lock_mins)
            admin.failed_login_count = 0
            write_audit_log(
                db,
                actor=admin,
                action="superadmin.login_locked",
                target_type="super_admin",
                target_id=admin.id,
                detail=f"Locked for {lock_mins} minutes after failed attempts",
                request=request,
            )
        db.commit()
        raise invalid

    admin.failed_login_count = 0
    admin.locked_until = None
    admin.last_login_at = datetime.now(timezone.utc)
    write_audit_log(
        db,
        actor=admin,
        action="superadmin.login",
        target_type="super_admin",
        target_id=admin.id,
        request=request,
    )
    db.commit()
    db.refresh(admin)

    return _issue_tokens(db, response, admin, payload.device_id, payload.platform)


@router.post("/refresh", response_model=SuperadminTokenResponse)
def superadmin_refresh(
    request: Request,
    response: Response,
    payload: Optional[SuperadminRefreshRequest] = None,
    db: Session = Depends(get_db),
):
    token_str = (
        (payload.refresh_token if payload and payload.refresh_token else None)
        or request.cookies.get(COOKIE_NAME)
    )
    if not token_str:
        raise HTTPException(status_code=401, detail="Refresh token is missing or expired.")

    incoming_hash = hashlib.sha256(token_str.encode()).hexdigest()
    record = (
        db.query(SuperAdminRefreshToken)
        .filter(
            SuperAdminRefreshToken.token_hash == incoming_hash,
            SuperAdminRefreshToken.revoked == False,  # noqa: E712
        )
        .first()
    )
    exp_utc = _utc_aware(record.expires_at) if record else None
    if not record or not exp_utc or exp_utc < datetime.now(timezone.utc):
        _clear_cookie(response)
        raise HTTPException(status_code=401, detail="Refresh token is invalid or expired.")

    admin = db.query(SuperAdmin).filter(SuperAdmin.id == record.super_admin_id).first()
    if not admin or not admin.is_active:
        _clear_cookie(response)
        raise HTTPException(status_code=401, detail="Superadmin not found.")

    record.revoked = True
    db.commit()

    return _issue_tokens(
        db,
        response,
        admin,
        (payload.device_id if payload and payload.device_id else record.device_id),
        (payload.platform if payload and payload.platform else record.platform),
    )


@router.post("/logout")
def superadmin_logout(
    request: Request,
    response: Response,
    payload: Optional[SuperadminRefreshRequest] = None,
    db: Session = Depends(get_db),
):
    token_str = (
        (payload.refresh_token if payload and payload.refresh_token else None)
        or request.cookies.get(COOKIE_NAME)
    )
    if token_str:
        incoming_hash = hashlib.sha256(token_str.encode()).hexdigest()
        db.query(SuperAdminRefreshToken).filter(
            SuperAdminRefreshToken.token_hash == incoming_hash
        ).update({"revoked": True})
        db.commit()
    _clear_cookie(response)
    return {"message": "Logged out successfully."}


@router.get("/me", response_model=SuperadminProfile)
def superadmin_me(admin: SuperAdmin = Depends(require_superadmin)):
    return _serialize(admin)


@router.post("/change-password")
def superadmin_change_password(
    payload: SuperadminChangePasswordRequest,
    request: Request,
    admin: SuperAdmin = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, admin.hashed_password):
        raise HTTPException(status_code=400, detail="Current password does not match.")
    if len(payload.new_password) < 8:
        raise HTTPException(status_code=422, detail="New password must be at least 8 characters.")

    admin.hashed_password = hash_password(payload.new_password)
    admin.must_change_password = False
    write_audit_log(
        db,
        actor=admin,
        action="superadmin.password_changed",
        target_type="super_admin",
        target_id=admin.id,
        request=request,
    )
    db.query(SuperAdminRefreshToken).filter(
        SuperAdminRefreshToken.super_admin_id == admin.id
    ).update({"revoked": True})
    db.commit()
    return {"message": "Password updated successfully."}
