"""
DriveGuard AI — Shared Email OTP helpers (signup, reset, email change)
"""
from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional, Tuple

from sqlalchemy.orm import Session

from backend.app.models.mobile_extensions import PasswordResetCode
from backend.app.services.email import send_email, send_password_reset_email


OTP_TTL_MINUTES = 15
RESEND_COOLDOWN_SECONDS = 45


def generate_otp_code() -> str:
    return f"{secrets.randbelow(900000) + 100000}"


def hash_otp(code: str) -> str:
    return hashlib.sha256(code.strip().encode()).hexdigest()


def _utc_aware(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def issue_otp(
    db: Session,
    *,
    email: str,
    purpose: str,
    user_id: Optional[str] = None,
) -> Tuple[str, PasswordResetCode, bool]:
    """
    Create a fresh OTP row. Returns (raw_code, record, allowed_to_send).
    Rate-limits resend within RESEND_COOLDOWN_SECONDS for same email+purpose.
    """
    email_n = email.strip().lower()
    recent = (
        db.query(PasswordResetCode)
        .filter(
            PasswordResetCode.email == email_n,
            PasswordResetCode.purpose == purpose,
            PasswordResetCode.used_at.is_(None),
        )
        .order_by(PasswordResetCode.created_at.desc())
        .first()
    )
    if recent and recent.created_at:
        created = _utc_aware(recent.created_at)
        if created and (datetime.now(timezone.utc) - created).total_seconds() < RESEND_COOLDOWN_SECONDS:
            return "", recent, False

    # Invalidate prior unused codes for this purpose+email
    db.query(PasswordResetCode).filter(
        PasswordResetCode.email == email_n,
        PasswordResetCode.purpose == purpose,
        PasswordResetCode.used_at.is_(None),
    ).update({"used_at": datetime.now(timezone.utc)})

    raw = generate_otp_code()
    rec = PasswordResetCode(
        email=email_n,
        code_hash=hash_otp(raw),
        purpose=purpose,
        user_id=user_id,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=OTP_TTL_MINUTES),
    )
    db.add(rec)
    db.flush()
    return raw, rec, True


def verify_otp(
    db: Session,
    *,
    email: str,
    code: str,
    purpose: str,
) -> PasswordResetCode:
    email_n = email.strip().lower()
    code_h = hash_otp(code)
    record = (
        db.query(PasswordResetCode)
        .filter(
            PasswordResetCode.email == email_n,
            PasswordResetCode.purpose == purpose,
            PasswordResetCode.code_hash == code_h,
            PasswordResetCode.used_at.is_(None),
        )
        .order_by(PasswordResetCode.created_at.desc())
        .first()
    )
    exp = _utc_aware(record.expires_at) if record else None
    if not record or not exp or exp < datetime.now(timezone.utc):
        raise ValueError("Verification code is invalid or expired.")
    record.used_at = datetime.now(timezone.utc)
    return record


def send_signup_verify_email(to_email: str, code: str) -> dict:
    subject = "DriveGuard AI — Verify your email"
    text_body = (
        f"Your DriveGuard verification code is: {code}\n\n"
        f"This code expires in {OTP_TTL_MINUTES} minutes."
    )
    html_body = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 420px; margin: 0 auto; color: #1e293b;">
      <h2 style="color: #0f766e; margin-bottom: 8px;">Verify email</h2>
      <p style="margin: 0 0 12px;">Enter this code in the app:</p>
      <div style="font-size: 28px; font-weight: 700; letter-spacing: 8px; background: #f1f5f9; padding: 16px; border-radius: 10px; text-align: center;">
        {code}
      </div>
      <p style="color: #64748b; font-size: 13px; margin-top: 12px;">Expires in {OTP_TTL_MINUTES} minutes.</p>
    </div>
    """
    return send_email(to_email, subject, text_body, html_body)


def send_email_change_otp(to_email: str, code: str) -> dict:
    subject = "DriveGuard AI — Confirm email change"
    text_body = f"Your email change code is: {code}\n\nExpires in {OTP_TTL_MINUTES} minutes."
    html_body = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 420px; margin: 0 auto;">
      <h2 style="color: #0f766e;">Confirm new email</h2>
      <div style="font-size: 28px; font-weight: 700; letter-spacing: 8px; background: #f1f5f9; padding: 16px; border-radius: 10px; text-align: center;">{code}</div>
    </div>
    """
    return send_email(to_email, subject, text_body, html_body)


def dispatch_otp_email(purpose: str, to_email: str, code: str) -> dict:
    if purpose == "password_reset":
        return send_password_reset_email(to_email, code)
    if purpose == "email_change":
        return send_email_change_otp(to_email, code)
    return send_signup_verify_email(to_email, code)
