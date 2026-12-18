"""
DriveGuard AI — SMTP Email Notification Service
Sends driver onboarding credentials, password reset codes, and critical safety alert
notifications over SMTP (Gmail App Password / Mailtrap / any SMTP server).
Falls back gracefully to structured logging when SMTP credentials are not configured.
"""
import logging
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Dict

from backend.app.core.config import settings

logger = logging.getLogger("DriveGuardEmail")


def is_smtp_configured() -> bool:
    return bool(
        settings.SMTP_HOST
        and settings.SMTP_USER
        and settings.SMTP_PASSWORD
    )


def send_email(to_email: str, subject: str, text_body: str, html_body: str = "") -> Dict[str, object]:
    """
    Send an email via SMTP if configured; otherwise log safely without failing the caller.
    Returns {"sent": bool, "mode": "smtp" | "log_fallback" | "error", "detail": str}.
    """
    if not is_smtp_configured():
        logger.info(
            "[EMAIL LOG FALLBACK] SMTP not configured. To=%s | Subject=%s | Body=%s",
            to_email,
            subject,
            text_body.replace("\n", " | "),
        )
        return {
            "sent": False,
            "mode": "log_fallback",
            "detail": "SMTP not configured in backend/.env; message logged on server.",
        }

    from_email = settings.SMTP_FROM_EMAIL or settings.SMTP_USER
    from_header = f"{settings.SMTP_FROM_NAME} <{from_email}>"

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = from_header
    msg["To"] = to_email
    msg.attach(MIMEText(text_body, "plain", "utf-8"))
    if html_body:
        msg.attach(MIMEText(html_body, "html", "utf-8"))

    try:
        if settings.SMTP_PORT == 465 and not settings.SMTP_USE_TLS:
            with smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                server.sendmail(from_email, [to_email], msg.as_string())
        else:
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
                server.ehlo()
                if settings.SMTP_USE_TLS:
                    server.starttls()
                    server.ehlo()
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                server.sendmail(from_email, [to_email], msg.as_string())
        logger.info("[EMAIL SENT] To=%s | Subject=%s", to_email, subject)
        return {"sent": True, "mode": "smtp", "detail": f"Email delivered to {to_email}."}
    except Exception as exc:
        logger.error("[EMAIL ERROR] Failed sending to %s: %s", to_email, exc)
        return {"sent": False, "mode": "error", "detail": f"Email delivery failed: {exc}"}


def send_driver_credentials_email(
    to_email: str,
    driver_name: str,
    organization_name: str,
    temp_password: str,
    vehicle: str = "Unassigned",
) -> Dict[str, object]:
    subject = f"Welcome to {organization_name} — Your DriveGuard AI Driver Credentials"
    text_body = (
        f"Hello {driver_name},\n\n"
        f"Your Fleet Manager at {organization_name} has created your DriveGuard AI Driver account.\n\n"
        f"Sign-In Credentials:\n"
        f"  Email: {to_email}\n"
        f"  Temporary Password: {temp_password}\n"
        f"  Assigned Vehicle: {vehicle or 'Unassigned'}\n\n"
        f"Please open the DriveGuard AI mobile app, sign in with these credentials, and update your password "
        f"from Settings -> Edit Profile & Password.\n\n"
        f"Drive safely,\nDriveGuard AI Safety Team"
    )
    html_body = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; color: #1e293b;">
      <h2 style="color: #0f766e;">Welcome to {organization_name}</h2>
      <p>Hello <strong>{driver_name}</strong>,</p>
      <p>Your Fleet Manager has created your <strong>DriveGuard AI</strong> driver account.</p>
      <div style="background: #f1f5f9; border-radius: 10px; padding: 16px; margin: 16px 0;">
        <p style="margin: 4px 0;"><strong>Email:</strong> {to_email}</p>
        <p style="margin: 4px 0;"><strong>Temporary Password:</strong> <code>{temp_password}</code></p>
        <p style="margin: 4px 0;"><strong>Assigned Vehicle:</strong> {vehicle or 'Unassigned'}</p>
      </div>
      <p>Sign in on the DriveGuard AI mobile app and update your password under <em>Settings &rarr; Edit Profile &amp; Password</em>.</p>
      <p style="color: #64748b; font-size: 13px;">DriveGuard AI — Real-Time Driver Safety Monitoring</p>
    </div>
    """
    return send_email(to_email, subject, text_body, html_body)


def send_temporary_password_email(
    to_email: str,
    user_name: str,
    temp_password: str,
    *,
    context: str = "password_reset",
) -> Dict[str, object]:
    """
    Platform / support temporary credentials email (signup enroll or superadmin reset).
    Uses the shared SMTP send_email path.
    """
    if context == "enroll":
        subject = "DriveGuard AI — Your account credentials"
        intro = "An administrator created or reset credentials for your DriveGuard AI account."
    else:
        subject = "DriveGuard AI — Temporary password"
        intro = "A platform administrator reset your DriveGuard AI password."

    text_body = (
        f"Hello {user_name},\n\n"
        f"{intro}\n\n"
        f"  Email: {to_email}\n"
        f"  Temporary Password: {temp_password}\n\n"
        f"Sign in and change your password as soon as possible.\n\n"
        f"If you did not expect this message, contact support immediately."
    )
    html_body = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; color: #1e293b;">
      <h2 style="color: #0f766e;">Temporary password</h2>
      <p>Hello <strong>{user_name}</strong>,</p>
      <p>{intro}</p>
      <div style="background: #f1f5f9; border-radius: 10px; padding: 16px; margin: 16px 0;">
        <p style="margin: 4px 0;"><strong>Email:</strong> {to_email}</p>
        <p style="margin: 4px 0;"><strong>Temporary Password:</strong> <code>{temp_password}</code></p>
      </div>
      <p>Sign in and change your password promptly.</p>
      <p style="color: #64748b; font-size: 13px;">DriveGuard AI Platform</p>
    </div>
    """
    return send_email(to_email, subject, text_body, html_body)


def send_password_reset_email(to_email: str, code: str) -> Dict[str, object]:
    subject = "DriveGuard AI — Password Reset Verification Code"
    text_body = (
        f"Your DriveGuard AI password reset verification code is: {code}\n\n"
        f"This code expires in 15 minutes. If you did not request a password reset, you can safely ignore this email."
    )
    html_body = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; color: #1e293b;">
      <h2 style="color: #0f766e;">Password Reset Request</h2>
      <p>Use the 6-digit verification code below in the DriveGuard AI app:</p>
      <div style="font-size: 28px; font-weight: 700; letter-spacing: 6px; background: #f1f5f9; padding: 16px; border-radius: 10px; text-align: center; margin: 16px 0;">
        {code}
      </div>
      <p style="color: #64748b; font-size: 13px;">This code expires in 15 minutes.</p>
    </div>
    """
    return send_email(to_email, subject, text_body, html_body)


def send_critical_alert_email(
    to_email: str,
    admin_name: str,
    driver_name: str,
    vehicle: str,
    alert_title: str,
    severity: str,
    description: str,
    timestamp_str: str,
) -> Dict[str, object]:
    subject = f"[{severity.upper()}] DriveGuard Safety Alert — {driver_name} ({vehicle})"
    text_body = (
        f"Hello {admin_name},\n\n"
        f"A {severity.upper()} safety alert was triggered in your fleet:\n\n"
        f"  Driver: {driver_name}\n"
        f"  Vehicle: {vehicle}\n"
        f"  Alert: {alert_title}\n"
        f"  Details: {description}\n"
        f"  Time (UTC): {timestamp_str}\n\n"
        f"Open the DriveGuard AI Fleet Manager app to triage or call the driver immediately."
    )
    html_body = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; color: #1e293b;">
      <h2 style="color: #dc2626;">[{severity.upper()}] Fleet Safety Alert</h2>
      <p>Hello <strong>{admin_name}</strong>,</p>
      <div style="background: #fef2f2; border-left: 4px solid #dc2626; padding: 14px; border-radius: 6px; margin: 16px 0;">
        <p style="margin: 4px 0;"><strong>Driver:</strong> {driver_name}</p>
        <p style="margin: 4px 0;"><strong>Vehicle:</strong> {vehicle}</p>
        <p style="margin: 4px 0;"><strong>Event:</strong> {alert_title}</p>
        <p style="margin: 4px 0;"><strong>Details:</strong> {description}</p>
        <p style="margin: 4px 0;"><strong>Time (UTC):</strong> {timestamp_str}</p>
      </div>
      <p>Open the DriveGuard AI Fleet Manager app to inspect, call the driver, or escalate.</p>
    </div>
    """
    return send_email(to_email, subject, text_body, html_body)
