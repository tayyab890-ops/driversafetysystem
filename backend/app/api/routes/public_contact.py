"""
DriveGuard AI — Public marketing contact form endpoint
"""
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, EmailStr, Field

from backend.app.core.config import settings
from backend.app.services.email import send_email

router = APIRouter(prefix="/public", tags=["Public"])


class ContactRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    message: str = Field(..., min_length=10, max_length=4000)


def _deliver_contact(name: str, reply_email: str, message: str) -> dict:
    admin_to = (getattr(settings, "CONTACT_ADMIN_EMAIL", None) or "").strip() or (
        settings.SMTP_FROM_EMAIL or settings.SMTP_USER or ""
    )
    if not admin_to:
        # Still log via send_email helper when SMTP missing
        return send_email(
            "ops@localhost",
            f"[DriveGuard Contact] {name}",
            f"Name: {name}\nReply-To: {reply_email}\n\n{message}\n",
        )

    subject = f"[DriveGuard Contact] {name}"
    text_body = (
        f"New website contact message\n\n"
        f"Name: {name}\n"
        f"Reply-To: {reply_email}\n\n"
        f"Message:\n{message}\n"
    )
    html_body = (
        f"<p><strong>New website contact message</strong></p>"
        f"<p>Name: {name}<br/>Reply-To: {reply_email}</p>"
        f"<p>{message.replace(chr(10), '<br/>')}</p>"
    )
    return send_email(admin_to, subject, text_body, html_body)


@router.post("/contact")
def submit_contact(payload: ContactRequest):
    name = payload.name.strip()
    email = payload.email.strip().lower()
    message = payload.message.strip()
    if len(message) < 10:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Message too short.")

    result = _deliver_contact(name, email, message)
    return {
        "ok": True,
        "sent": bool(result.get("sent")),
        "mode": result.get("mode", "log_fallback"),
        "detail": result.get("detail", ""),
    }
