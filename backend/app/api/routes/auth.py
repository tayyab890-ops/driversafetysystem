"""
DriveGuard AI — Authentication & Compliance Routes
SaaS Role Model:
- Fleet Managers (Admins) sign up publicly via POST /api/auth/register-fleet (or /register)
  which provisions their Organization + Admin account.
- Drivers are enrolled exclusively by their Fleet Manager via POST /api/admin/drivers.
"""
import base64
import hashlib
import json
import logging
import re
from datetime import datetime, timedelta, timezone
from typing import Optional
from urllib.parse import urlparse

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
    PlanEntitlement,
)
from backend.app.models.organization import (
    FLEET_FREE_MAX_DRIVERS,
    PERSONAL_FREE_TRIP_LIMIT,
    PERSONAL_MAX_DRIVERS,
    Organization,
)
from backend.app.models.refresh_token import RefreshToken
from backend.app.models.session import DrivingSession
from backend.app.models.user import User
from backend.app.models.vehicle import Vehicle
from backend.app.schemas.auth import (
    ChangePasswordRequest,
    ConfirmEmailChangeRequest,
    ConsentSubmitRequest,
    DeleteAccountRequest,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    LoginRequest,
    OAuthLoginRequest,
    RefreshRequest,
    RegisterPendingResponse,
    RegisterPersonalRequest,
    RegisterRequest,
    RequestEmailChangeRequest,
    ResendOtpRequest,
    ResetPasswordRequest,
    TokenResponse,
    UserResponse,
    VerifyEmailRequest,
)
from backend.app.services.otp import dispatch_otp_email, issue_otp, verify_otp

logger = logging.getLogger("DriveGuardAuth")
router = APIRouter(prefix="/auth", tags=["Authentication"])

COOKIE_NAME = "dg_refresh_token"
COOKIE_PATH = "/api/auth"


def _utc_aware(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _serialize_user(user: User, db: Session) -> UserResponse:
    org_name = None
    org_type = None
    plan_tier = None
    max_drivers = None
    if user.organization_id:
        org = db.query(Organization).filter(Organization.id == user.organization_id).first()
        if org:
            org_name = org.name
            org_type = org.org_type
            plan_tier = org.plan_tier
            max_drivers = org.max_drivers
    vehicle_display = user.vehicle_id
    if user.vehicle_id:
        veh = db.query(Vehicle).filter(Vehicle.id == user.vehicle_id).first()
        if veh:
            vehicle_display = veh.label
    return UserResponse(
        id=user.id,
        name=user.name,
        email=user.email,
        role=user.role,
        organization_id=user.organization_id,
        organization_name=org_name,
        org_type=org_type,
        is_org_owner=bool(getattr(user, "is_org_owner", False)),
        plan_tier=plan_tier,
        max_drivers=max_drivers,
        vehicle_id=vehicle_display,
        phone=user.phone,
        avatar=user.avatar,
        is_active=user.is_active,
        must_change_password=bool(getattr(user, "must_change_password", False)),
        email_verified=bool(getattr(user, "email_verified", True)),
        pending_email=getattr(user, "pending_email", None),
    )


def _send_signup_otp(db: Session, user: User) -> dict:
    raw, _rec, allowed = issue_otp(
        db, email=user.email, purpose="signup_verify", user_id=user.id
    )
    if not allowed:
        return {
            "sent": False,
            "mode": "rate_limited",
            "detail": "Please wait before requesting another code.",
        }
    result = dispatch_otp_email("signup_verify", user.email, raw)
    if settings.ENV != "production" and not result.get("sent"):
        logger.info("[DEV SIGNUP OTP] email=%s code=%s", user.email, raw)
    return result


def _ensure_entitlement(db: Session, user: User) -> None:
    if db.query(PlanEntitlement).filter(PlanEntitlement.user_id == user.id).first() is not None:
        return

    org = None
    if user.organization_id:
        org = db.query(Organization).filter(Organization.id == user.organization_id).first()

    org_type = (org.org_type if org else "fleet") or "fleet"
    plan_tier = (org.plan_tier if org else "free") or "free"

    if org_type == "personal":
        tier = plan_tier
        if tier == "pro":
            label = "Personal Pro (unlimited trips)"
            trip_limit = 0  # 0 = unlimited for personal pro
        else:
            label = f"Personal Free (0 of {PERSONAL_FREE_TRIP_LIMIT} trips used)"
            trip_limit = PERSONAL_FREE_TRIP_LIMIT
    else:
        # Fleet: inherit org tier for feature gates; trip quotas are not the seat model
        tier = plan_tier
        if user.role == "admin":
            label = (
                f"Fleet Pro ({org.max_drivers if org else FLEET_FREE_MAX_DRIVERS} driver seats)"
                if tier == "pro"
                else f"Fleet Free ({org.max_drivers if org else FLEET_FREE_MAX_DRIVERS} driver seats)"
            )
            trip_limit = 0
        else:
            label = f"Fleet Driver ({tier.title()} org)"
            trip_limit = 0

    db.add(
        PlanEntitlement(
            user_id=user.id,
            tier=tier,
            free_trips_used=0,
            free_trips_limit=trip_limit,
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

    org_type = None
    if user.organization_id:
        _org = db.query(Organization).filter(Organization.id == user.organization_id).first()
        if _org:
            org_type = _org.org_type
    access_token = create_access_token(
        {
            "sub": user.id,
            "role": user.role,
            "org_id": user.organization_id,
            "org_type": org_type,
            "is_org_owner": bool(getattr(user, "is_org_owner", False)),
        }
    )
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
        user=_serialize_user(user, db),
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


def _is_allowed_origin(value: str) -> bool:
    if value in settings.CORS_ORIGINS:
        return True
    if settings.ENV != "production" and getattr(settings, "CORS_ORIGIN_REGEX", None):
        return bool(re.match(settings.CORS_ORIGIN_REGEX, value))
    return False


def verify_csrf(request: Request) -> None:
    """CSRF verification for browser cookie requests (mobile clients without Origin/Referer pass)."""
    origin = request.headers.get("origin")
    referer = request.headers.get("referer")

    if origin and not _is_allowed_origin(origin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cross-origin request rejected (CSRF protection).",
        )
    if not origin and referer:
        parsed = urlparse(referer)
        referer_origin = f"{parsed.scheme}://{parsed.netloc}" if parsed.scheme and parsed.netloc else ""
        allowed_by_origin = bool(referer_origin and _is_allowed_origin(referer_origin))
        allowed_by_prefix = any(referer.startswith(o) for o in settings.CORS_ORIGINS)
        if not (allowed_by_origin or allowed_by_prefix):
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


def _resume_pending_signup(
    db: Session,
    existing_user: User,
    expected_role: str,
) -> RegisterPendingResponse:
    """Allow an unverified signup to resume OTP verification without creating duplicate rows."""
    if bool(getattr(existing_user, "email_verified", True)) or existing_user.role != expected_role:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    email_result = _send_signup_otp(db, existing_user)
    db.commit()
    return RegisterPendingResponse(
        email=existing_user.email,
        emailSent=bool(email_result.get("sent")),
        emailMode=str(email_result.get("mode", "unknown")),
        emailStatus=str(email_result.get("detail", "")),
        message=(
            "Check your inbox for a 6-digit code."
            if email_result.get("sent")
            else "Account is pending verification. Check server logs for the OTP in development or tap Resend."
        ),
    )


@router.post("/register-personal", response_model=RegisterPendingResponse, status_code=status.HTTP_201_CREATED)
def register_personal_driver(
    payload: RegisterPersonalRequest, response: Response, db: Session = Depends(get_db)
):
    """
    Register a Personal Driver account. Session tokens are issued only after email OTP verify.
    """
    email = payload.email.strip().lower()
    existing_user = db.query(User).filter(User.email == email).first()
    if existing_user:
        return _resume_pending_signup(db, existing_user, "driver")

    org_name = f"{payload.name.strip()}'s Personal".strip()[:120]
    org = Organization(
        name=org_name,
        org_type="personal",
        plan_tier="free",
        max_drivers=PERSONAL_MAX_DRIVERS,
    )
    db.add(org)
    db.flush()

    user = User(
        organization_id=org.id,
        name=payload.name.strip(),
        email=email,
        hashed_password=hash_password(payload.password),
        role="driver",
        phone=payload.phone.strip()[:32] if payload.phone else None,
        vehicle_id=payload.vehicle_id.strip()[:100] if payload.vehicle_id else None,
        is_active=True,
        must_change_password=False,
        is_org_owner=True,
        email_verified=False,
    )
    db.add(user)
    db.flush()
    _ensure_entitlement(db, user)
    email_result = _send_signup_otp(db, user)
    db.commit()

    return RegisterPendingResponse(
        email=email,
        emailSent=bool(email_result.get("sent")),
        emailMode=str(email_result.get("mode", "unknown")),
        emailStatus=str(email_result.get("detail", "")),
        message=(
            "Check your inbox for a 6-digit code."
            if email_result.get("sent")
            else "Account created. If email is not configured, check server logs for the OTP in development."
        ),
    )


@router.post("/register-fleet", response_model=RegisterPendingResponse, status_code=status.HTTP_201_CREATED)
@router.post("/register", response_model=RegisterPendingResponse, status_code=status.HTTP_201_CREATED)
def register_fleet_admin(payload: RegisterRequest, response: Response, db: Session = Depends(get_db)):
    """
    Register a Fleet Manager. Session tokens are issued only after email OTP verify.
    """
    if payload.role == "driver":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Driver accounts cannot be created via public fleet sign-up. Use Personal Driver sign-up, or ask your Fleet Manager to enroll you.",
        )

    email = payload.email.strip().lower()
    existing_user = db.query(User).filter(User.email == email).first()
    if existing_user:
        return _resume_pending_signup(db, existing_user, "admin")

    org_name = (payload.organization_name or f"{payload.name.strip()}'s Fleet").strip()[:120]
    org = Organization(
        name=org_name,
        org_type="fleet",
        plan_tier="free",
        max_drivers=FLEET_FREE_MAX_DRIVERS,
    )
    db.add(org)
    db.flush()

    user = User(
        organization_id=org.id,
        name=payload.name.strip(),
        email=email,
        hashed_password=hash_password(payload.password),
        role="admin",
        phone=payload.phone.strip()[:32] if payload.phone else None,
        is_active=True,
        must_change_password=False,
        is_org_owner=True,
        email_verified=False,
    )
    db.add(user)
    db.flush()
    _ensure_entitlement(db, user)
    email_result = _send_signup_otp(db, user)
    db.commit()

    return RegisterPendingResponse(
        email=email,
        emailSent=bool(email_result.get("sent")),
        emailMode=str(email_result.get("mode", "unknown")),
        emailStatus=str(email_result.get("detail", "")),
        message=(
            "Check your inbox for a 6-digit code."
            if email_result.get("sent")
            else "Account created. If email is not configured, check server logs for the OTP in development."
        ),
    )


@router.post("/verify-email", response_model=TokenResponse)
def verify_email(payload: VerifyEmailRequest, response: Response, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise HTTPException(status_code=404, detail="Account not found.")
    try:
        verify_otp(db, email=email, code=payload.code, purpose="signup_verify")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    user.email_verified = True
    db.commit()
    db.refresh(user)
    return _issue_session_tokens(db, response, user, payload.device_id, payload.platform)


@router.post("/resend-otp")
def resend_otp(payload: ResendOtpRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    purpose = (payload.purpose or "signup_verify").strip()
    if purpose not in ("signup_verify", "password_reset", "email_change"):
        raise HTTPException(status_code=422, detail="Invalid OTP purpose.")

    user = db.query(User).filter(User.email == email).first()
    if purpose == "email_change":
        if not user or not user.pending_email:
            return {"message": "If a change is pending, a code has been sent.", "emailSent": False}
        target = user.pending_email
        raw, _rec, allowed = issue_otp(db, email=target, purpose=purpose, user_id=user.id)
    elif purpose == "signup_verify":
        if not user or user.email_verified:
            return {"message": "If an account needs verification, a code has been sent.", "emailSent": False}
        target = email
        raw, _rec, allowed = issue_otp(db, email=target, purpose=purpose, user_id=user.id)
    else:
        target = email
        raw, _rec, allowed = issue_otp(
            db, email=target, purpose=purpose, user_id=user.id if user else None
        )

    if not allowed:
        raise HTTPException(status_code=429, detail="Please wait before requesting another code.")

    result = dispatch_otp_email(purpose, target, raw)
    if settings.ENV != "production" and not result.get("sent"):
        logger.info("[DEV OTP RESEND] purpose=%s email=%s code=%s", purpose, target, raw)
    db.commit()
    return {
        "message": "If eligible, a new code has been sent.",
        "emailSent": bool(result.get("sent")),
        "emailMode": str(result.get("mode", "")),
        "emailStatus": str(result.get("detail", "")),
    }


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, response: Response, db: Session = Depends(get_db)):
    """Authenticate Fleet Manager or Driver. Accepts DB role when 'role' is omitted."""
    email = payload.email.strip().lower()

    # Hard block: platform superadmin credentials never authenticate via tenant login.
    if payload.role == "superadmin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Use the Platform Control login at /superadmin/login.",
        )
    from backend.app.models.superadmin import SuperAdmin
    if db.query(SuperAdmin).filter(SuperAdmin.email == email).first():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account must sign in through the Platform Control portal.",
        )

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

    if not bool(getattr(user, "email_verified", True)):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email not verified. Enter the 6-digit code sent to your inbox, or request a new one.",
            headers={"X-Email-Verification-Required": "1"},
        )

    return _issue_session_tokens(db, response, user, payload.device_id, payload.platform)


@router.post("/oauth/{provider}", response_model=TokenResponse)
def oauth_login(
    provider: str,
    payload: OAuthLoginRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    """Sign in an existing Fleet Manager or enrolled Driver via Google or Apple OAuth."""
    if provider not in ("google", "apple"):
        raise HTTPException(status_code=404, detail="Unsupported OAuth provider.")

    claims = _verify_google_token(payload.id_token) if provider == "google" else _verify_apple_token(payload.id_token)
    sub = str(claims.get("sub"))
    claim_email = (claims.get("email") or payload.email or "").strip().lower()

    user = (
        db.query(User)
        .filter(User.oauth_provider == provider, User.oauth_sub == sub)
        .first()
    )
    if not user and claim_email:
        user = db.query(User).filter(User.email == claim_email).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No account found for this email. Fleet Managers can sign up first; Drivers must be enrolled by their Fleet Manager.",
        )

    if not user.oauth_provider:
        user.oauth_provider = provider
        user.oauth_sub = sub

    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account has been deactivated.")

    # OAuth providers verify email ownership — treat as verified.
    if not bool(getattr(user, "email_verified", True)):
        user.email_verified = True
        db.commit()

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

    org_type = None
    if user.organization_id:
        _org = db.query(Organization).filter(Organization.id == user.organization_id).first()
        if _org:
            org_type = _org.org_type
    access_token = create_access_token(
        {
            "sub": user.id,
            "role": user.role,
            "org_id": user.organization_id,
            "org_type": org_type,
            "is_org_owner": bool(getattr(user, "is_org_owner", False)),
        }
    )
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
        user=_serialize_user(user, db),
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
def get_me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Return the current authenticated user's profile."""
    return _serialize_user(user, db)


@router.post("/forgot-password", response_model=ForgotPasswordResponse)
def forgot_password(
    payload: ForgotPasswordRequest,
    db: Session = Depends(get_db),
):
    """Issue a 6-digit password reset code via shared OTP pipeline."""
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    email_sent = False
    email_mode = "none"
    email_status = ""
    if user:
        raw, _rec, allowed = issue_otp(
            db, email=email, purpose="password_reset", user_id=user.id
        )
        if not allowed:
            raise HTTPException(status_code=429, detail="Please wait before requesting another code.")
        result = dispatch_otp_email("password_reset", email, raw)
        email_sent = bool(result.get("sent"))
        email_mode = str(result.get("mode", "unknown"))
        email_status = str(result.get("detail", ""))
        if settings.ENV != "production" and not email_sent:
            logger.info("[DEV PASSWORD RESET] email=%s code=%s", email, raw)
        db.commit()
    return ForgotPasswordResponse(
        message="If an account matches that email, a 6-digit verification code has been sent.",
        emailSent=email_sent,
        emailMode=email_mode,
        emailStatus=email_status,
    )


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    """Verify reset code and update account password."""
    email = payload.email.strip().lower()
    try:
        verify_otp(db, email=email, code=payload.code, purpose="password_reset")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise HTTPException(status_code=404, detail="Account not found.")

    user.hashed_password = hash_password(payload.new_password)
    user.must_change_password = False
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
    user.must_change_password = False
    db.commit()
    return {"message": "Password updated successfully."}


@router.post("/request-email-change")
def request_email_change(
    payload: RequestEmailChangeRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Start email change: OTP is sent to the new address."""
    new_email = payload.new_email.strip().lower()
    if new_email == user.email.lower():
        raise HTTPException(status_code=400, detail="That is already your email.")
    if db.query(User).filter(User.email == new_email).first():
        raise HTTPException(status_code=409, detail="That email is already in use.")

    user.pending_email = new_email
    raw, _rec, allowed = issue_otp(
        db, email=new_email, purpose="email_change", user_id=user.id
    )
    if not allowed:
        raise HTTPException(status_code=429, detail="Please wait before requesting another code.")
    result = dispatch_otp_email("email_change", new_email, raw)
    if settings.ENV != "production" and not result.get("sent"):
        logger.info("[DEV EMAIL CHANGE OTP] email=%s code=%s", new_email, raw)
    db.commit()
    return {
        "message": "Enter the code sent to your new email.",
        "pendingEmail": new_email,
        "emailSent": bool(result.get("sent")),
        "emailMode": str(result.get("mode", "")),
        "emailStatus": str(result.get("detail", "")),
    }


@router.post("/confirm-email-change", response_model=UserResponse)
def confirm_email_change(
    payload: ConfirmEmailChangeRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Confirm pending email with OTP and update the account email."""
    pending = (user.pending_email or "").strip().lower()
    if not pending:
        raise HTTPException(status_code=400, detail="No email change is pending.")
    try:
        verify_otp(db, email=pending, code=payload.code, purpose="email_change")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if db.query(User).filter(User.email == pending, User.id != user.id).first():
        raise HTTPException(status_code=409, detail="That email is already in use.")

    user.email = pending
    user.pending_email = None
    user.email_verified = True
    db.commit()
    db.refresh(user)
    return _serialize_user(user, db)


@router.patch("/me", response_model=UserResponse)
def update_me(
    payload: dict = Body(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update editable profile fields (name, phone). Email changes use OTP endpoints."""
    if "name" in payload and payload["name"] is not None:
        name = str(payload["name"]).strip()
        if len(name) < 2:
            raise HTTPException(status_code=422, detail="Name must be at least 2 characters.")
        user.name = name[:120]
    if "phone" in payload:
        phone = payload["phone"]
        user.phone = (str(phone).strip()[:32] if phone else None)
    # Drivers on personal accounts may set a free-text vehicle label until assigned via Vehicles.
    if "vehicle_id" in payload and user.role == "driver":
        org = (
            db.query(Organization).filter(Organization.id == user.organization_id).first()
            if user.organization_id
            else None
        )
        if org and org.org_type == "personal":
            vid = payload["vehicle_id"]
            user.vehicle_id = (str(vid).strip()[:100] if vid else None)
    db.commit()
    db.refresh(user)
    return _serialize_user(user, db)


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
        "account": _serialize_user(user, db).model_dump(),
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
