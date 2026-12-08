"""
DriveGuard AI — Authentication & Compliance Routes
"""
import base64
import hashlib
import json
import logging
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

import httpx
from fastapi import APIRouter, Body, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.permissions import get_current_user
from backend.app.core.security import (
    create_access_token,
    create_refresh_token,
    hash_password,
    verify_password,
)
from backend.app.database.connection import get_db
from backend.app.models.alert import SafetyAlert
from backend.app.models.mobile_extensions import (
    ConsentRecord,
    PasswordResetCode,
    PlanEntitlement,
)
from backend.app.models.refresh_token import RefreshToken
from backend.app.models.session import DrivingSession
from backend.app.models.user import User
from backend.app.schemas.auth import (
    ChangePasswordRequest,
    ConsentSubmitRequest,
    DeleteAccountRequest,
    ForgotPasswordRequest,
    LoginRequest,
    OAuthLoginRequest,
    RefreshRequest,
    RegisterRequest,
    ResetPasswordRequest,
    TokenResponse,
    UserResponse,
)

logger = logging.getLogger("DriveGuardAuth")
router = APIRouter(prefix="/auth", tags=["Authentication"])

COOKIE_NAME = "dg_refresh_token"
COOKIE_PATH = "/api/auth"


def _utc_aware(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _ensure_entitlement(db: Session, user: User) -> None:
    if db.query(PlanEntitlement).filter(PlanEntitlement.user_id == user.id).first() is None:
        tier = "pro" if user.role == "admin" else "free"
        label = "Fleet Pro Organization" if tier == "pro" else "Free Tier (0 of 10 trips used)"
        db.add(
            PlanEntitlement(
                user_id=user.id,
                tier=tier,
                free_trips_used=0,
                free_trips_limit=10,
                status_label=label,
            )
        )


def _issue_session_tokens(
    db: Session,
    response: Response,
    user: User,
    device_id: Optional[str] = "default",
    platform: Optional[str] = "web",
) -> TokenResponse:
    dev_id = (device_id or "default")[:128]
    plat = (platform or "web")[:20]

    access_token = create_access_token({"sub": user.id, "role": user.role})
    raw_refresh, token_hash = create_refresh_token(user.id)

    # Multi-device safe: revoke only prior tokens for THIS device_id
    db.query(RefreshToken).filter(
        RefreshToken.user_id == user.id,
        RefreshToken.device_id == dev_id,
        RefreshToken.revoked == False,  # noqa: E712
    ).update({"revoked": True})

    db.add(
        RefreshToken(
            token_hash=token_hash,
            user_id=user.id,
            device_id=dev_id,
            platform=plat,
            expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        )
    )
    _ensure_entitlement(db, user)
    db.commit()
    db.refresh(user)

    set_refresh_cookie(response, raw_refresh)
    return TokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        user=UserResponse.model_validate(user),
    )


def set_refresh_cookie(response: Response, raw_token: str) -> None:
    """Set secure HttpOnly cookie containing the refresh token."""
    response.set_cookie(
        key=COOKIE_NAME,
        value=raw_token,
        httponly=True,
        secure=getattr(settings, "COOKIE_SECURE", False),
        samesite="lax",
        path=COOKIE_PATH,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
    )


def clear_refresh_cookie(response: Response) -> None:
    """Clear the refresh token cookie upon logout."""
    response.delete_cookie(key=COOKIE_NAME, path=COOKIE_PATH)


def verify_csrf(request: Request) -> None:
    """CSRF verification for browser cookie requests (mobile clients without Origin/Referer pass)."""
    origin = request.headers.get("origin")
    referer = request.headers.get("referer")
    allowed = set(settings.CORS_ORIGINS)

    if origin and origin not in allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cross-origin request rejected (CSRF protection).",
        )
    if not origin and referer and not any(referer.startswith(o) for o in allowed):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cross-origin request rejected (CSRF protection).",
        )


def _decode_jwt_unverified_payload(token: str) -> Optional[dict]:
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return None
        b64 = parts[1] + ("=" * ((4 - len(parts[1]) % 4) % 4))
        return json.loads(base64.urlsafe_b64decode(b64.encode("ascii")).decode("utf-8"))
    except Exception:
        return None


def _verify_google_token(id_token: str) -> dict:
    try:
        resp = httpx.get(
            "https://oauth2.googleapis.com/tokeninfo",
            params={"id_token": id_token},
            timeout=5.0,
        )
        if resp.status_code == 200:
            claims = resp.json()
            allowed_clients = [c.strip() for c in settings.GOOGLE_CLIENT_IDS.split(",") if c.strip()]
            if allowed_clients and claims.get("aud") not in allowed_clients:
                raise HTTPException(status_code=401, detail="Google token audience mismatch.")
            return claims
    except HTTPException:
        raise
    except Exception:
        pass

    if settings.ENV != "production":
        claims = _decode_jwt_unverified_payload(id_token)
        if claims and claims.get("sub"):
            return claims
    raise HTTPException(status_code=401, detail="Invalid Google ID token.")


def _verify_apple_token(id_token: str) -> dict:
    claims = _decode_jwt_unverified_payload(id_token)
    if claims and claims.get("sub"):
        if claims.get("iss") in (None, "https://appleid.apple.com") or settings.ENV != "production":
            return claims
    raise HTTPException(status_code=401, detail="Invalid Apple identity token.")


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, response: Response, db: Session = Depends(get_db)):
    """Register a new driver account. Admin registration is blocked (seed only)."""
    if payload.role == "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator accounts cannot be created through public registration.",
        )

    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    user = User(
        name=payload.name.strip(),
        email=email,
        hashed_password=hash_password(payload.password),
        role="driver",
        vehicle_id=payload.vehicle_id.strip() if payload.vehicle_id else None,
    )
    db.add(user)
    db.flush()

    return _issue_session_tokens(db, response, user, payload.device_id, payload.platform)


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, response: Response, db: Session = Depends(get_db)):
    """Authenticate user. If 'role' is provided, validates it; if omitted (mobile), accepts DB role."""
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account has been deactivated. Contact your fleet administrator.",
        )

    if payload.role and user.role != payload.role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"This account is registered as '{user.role}'. Please select the correct access terminal.",
        )

    return _issue_session_tokens(db, response, user, payload.device_id, payload.platform)


@router.post("/oauth/{provider}", response_model=TokenResponse)
def oauth_login(
    provider: str,
    payload: OAuthLoginRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    """Sign in or register a Driver via Google or Apple OAuth."""
    if provider not in ("google", "apple"):
        raise HTTPException(status_code=404, detail="Unsupported OAuth provider.")

    claims = _verify_google_token(payload.id_token) if provider == "google" else _verify_apple_token(payload.id_token)
    sub = str(claims.get("sub"))
    claim_email = (claims.get("email") or payload.email or f"{provider}.{sub}@oauth.driveguard.local").strip().lower()
    claim_name = (claims.get("name") or payload.name or "DriveGuard Driver").strip()

    user = (
        db.query(User)
        .filter(User.oauth_provider == provider, User.oauth_sub == sub)
        .first()
    )
    if not user:
        user = db.query(User).filter(User.email == claim_email).first()
    if not user:
        user = User(
            name=claim_name[:100],
            email=claim_email[:120],
            hashed_password=hash_password(secrets.token_urlsafe(32)),
            role="driver",
            oauth_provider=provider,
            oauth_sub=sub,
            is_active=True,
        )
        db.add(user)
        db.flush()
    else:
        if not user.oauth_provider:
            user.oauth_provider = provider
            user.oauth_sub = sub

    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account has been deactivated.")

    return _issue_session_tokens(db, response, user, payload.device_id, payload.platform)


@router.post("/refresh", response_model=TokenResponse)
def refresh_access_token(
    request: Request,
    response: Response,
    payload: RefreshRequest = None,
    db: Session = Depends(get_db),
):
    """Rotate refresh token for the current device and issue a new access token."""
    verify_csrf(request)

    token_str = (payload.refresh_token if payload and payload.refresh_token else None) or request.cookies.get(COOKIE_NAME)
    if not token_str:
        raise HTTPException(status_code=401, detail="Refresh token is missing or expired.")

    incoming_hash = hashlib.sha256(token_str.encode()).hexdigest()
    record = (
        db.query(RefreshToken)
        .filter(RefreshToken.token_hash == incoming_hash, RefreshToken.revoked == False)  # noqa: E712
        .first()
    )
    exp_utc = _utc_aware(record.expires_at) if record else None
    if not record or not exp_utc or exp_utc < datetime.now(timezone.utc):
        clear_refresh_cookie(response)
        raise HTTPException(status_code=401, detail="Refresh token is invalid or expired.")

    user = db.query(User).filter(User.id == record.user_id).first()
    if not user or not user.is_active:
        clear_refresh_cookie(response)
        raise HTTPException(status_code=401, detail="User not found.")

    record.revoked = True
    dev_id = (payload.device_id if payload and payload.device_id else record.device_id) or "default"
    plat = (payload.platform if payload and payload.platform else record.platform) or "web"

    access_token = create_access_token({"sub": user.id, "role": user.role})
    new_raw, new_hash = create_refresh_token(user.id)
    db.add(
        RefreshToken(
            token_hash=new_hash,
            user_id=user.id,
            device_id=dev_id[:128],
            platform=plat[:20],
            expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        )
    )
    db.commit()
    set_refresh_cookie(response, new_raw)

    return TokenResponse(
        access_token=access_token,
        refresh_token=new_raw,
        user=UserResponse.model_validate(user),
    )


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    payload: RefreshRequest = None,
    db: Session = Depends(get_db),
):
    """Revoke the given refresh token and clear the HttpOnly cookie."""
    verify_csrf(request)
    token_str = (payload.refresh_token if payload and payload.refresh_token else None) or request.cookies.get(COOKIE_NAME)
    if token_str:
        incoming_hash = hashlib.sha256(token_str.encode()).hexdigest()
        db.query(RefreshToken).filter(RefreshToken.token_hash == incoming_hash).update({"revoked": True})
        db.commit()

    clear_refresh_cookie(response)
    return {"message": "Logged out successfully."}


@router.get("/me", response_model=UserResponse)
def get_me(user: User = Depends(get_current_user)):
    """Return the current authenticated user's profile."""
    return UserResponse.model_validate(user)


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    """Issue a 6-digit password reset code (logged in dev when email provider is not configured)."""
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if user:
        raw_code = f"{secrets.randbelow(900000) + 100000}"
        code_hash = hashlib.sha256(raw_code.encode()).hexdigest()
        db.add(
            PasswordResetCode(
                email=email,
                code_hash=code_hash,
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=15),
            )
        )
        db.commit()
        if settings.ENV != "production":
            logger.info(f"[DEV PASSWORD RESET] email={email} code={raw_code}")
    return {"message": "If an account matches that email, a 6-digit verification code has been sent."}


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    """Verify reset code and update account password."""
    email = payload.email.strip().lower()
    code_hash = hashlib.sha256(payload.code.strip().encode()).hexdigest()
    record = (
        db.query(PasswordResetCode)
        .filter(
            PasswordResetCode.email == email,
            PasswordResetCode.code_hash == code_hash,
            PasswordResetCode.used_at.is_(None),
        )
        .order_by(PasswordResetCode.created_at.desc())
        .first()
    )
    exp = _utc_aware(record.expires_at) if record else None
    if not record or not exp or exp < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Verification code is invalid or expired.")

    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise HTTPException(status_code=404, detail="Account not found.")

    user.hashed_password = hash_password(payload.new_password)
    record.used_at = datetime.now(timezone.utc)
    db.query(RefreshToken).filter(RefreshToken.user_id == user.id).update({"revoked": True})
    db.commit()
    return {"message": "Password reset successfully."}


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Change password for authenticated user."""
    if not verify_password(payload.current_password, user.hashed_password):
        raise HTTPException(status_code=400, detail="Current password does not match.")
    user.hashed_password = hash_password(payload.new_password)
    db.commit()
    return {"message": "Password updated successfully."}


@router.post("/consent")
def record_consent(
    payload: ConsentSubmitRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Persist explicit privacy or biometric camera consent record."""
    accepted_dt = datetime.now(timezone.utc)
    if payload.acceptedAt:
        try:
            accepted_dt = datetime.fromisoformat(payload.acceptedAt.replace("Z", "+00:00"))
        except ValueError:
            pass
    rec = ConsentRecord(
        user_id=user.id,
        policy_version=payload.policyVersion,
        consent_type=payload.consentType,
        accepted=payload.accepted,
        accepted_at=accepted_dt,
    )
    db.add(rec)
    db.commit()
    return {"id": rec.id, "recorded": True}


@router.delete("/account")
def delete_account(
    response: Response,
    payload: Optional[DeleteAccountRequest] = Body(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Mandatory App Store 5.1.1(v) & Play Store permanent account + data deletion."""
    if not user.oauth_provider and payload and payload.verification:
        if not verify_password(payload.verification, user.hashed_password):
            raise HTTPException(status_code=403, detail="Password verification failed.")

    db.delete(user)
    db.commit()
    clear_refresh_cookie(response)
    return {"deleted": True, "message": "Account and associated driving data permanently deleted."}


@router.get("/export-data")
def export_personal_data(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Export all personal profile, trip, alert, and consent records for portability."""
    trips = db.query(DrivingSession).filter(DrivingSession.driver_id == user.id).all()
    alerts = db.query(SafetyAlert).filter(SafetyAlert.driver_id == user.id).all()
    consents = db.query(ConsentRecord).filter(ConsentRecord.user_id == user.id).all()
    return {
        "account": UserResponse.model_validate(user).model_dump(),
        "trips": [
            {
                "id": t.id,
                "vehicle": t.vehicle,
                "startTime": t.start_time.isoformat() if t.start_time else None,
                "endTime": t.end_time.isoformat() if t.end_time else None,
                "durationMinutes": t.duration_minutes,
                "safetyScore": t.safety_score,
                "mileage": t.miles_monitored,
            }
            for t in trips
        ],
        "alerts": [
            {
                "id": a.id,
                "category": a.category,
                "title": a.title,
                "severity": a.severity,
                "timestamp": a.timestamp.isoformat() if a.timestamp else None,
            }
            for a in alerts
        ],
        "consents": [
            {
                "policyVersion": c.policy_version,
                "consentType": c.consent_type,
                "accepted": c.accepted,
                "acceptedAt": c.accepted_at.isoformat() if c.accepted_at else None,
            }
            for c in consents
        ],
    }
