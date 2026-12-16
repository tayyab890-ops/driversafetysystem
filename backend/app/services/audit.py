"""
DriveGuard AI — Audit Log Helper for Superadmin mutations
"""
from __future__ import annotations

import json
from typing import Any, Optional

from fastapi import Request
from sqlalchemy.orm import Session

from backend.app.models.superadmin import AuditLog, SuperAdmin


def _safe_json(payload: Any) -> Optional[str]:
    if payload is None:
        return None
    try:
        return json.dumps(payload, default=str)
    except Exception:
        return str(payload)[:4000]


def write_audit_log(
    db: Session,
    *,
    actor: SuperAdmin,
    action: str,
    target_type: Optional[str] = None,
    target_id: Optional[str] = None,
    before: Any = None,
    after: Any = None,
    detail: Optional[str] = None,
    request: Optional[Request] = None,
) -> AuditLog:
    ip = None
    ua = None
    if request is not None:
        ip = (request.client.host if request.client else None) or request.headers.get("x-forwarded-for")
        if ip and "," in ip:
            ip = ip.split(",")[0].strip()
        ua = (request.headers.get("user-agent") or "")[:255]

    row = AuditLog(
        actor_id=actor.id,
        actor_email=actor.email,
        action=action[:80],
        target_type=(target_type or None),
        target_id=(str(target_id)[:80] if target_id else None),
        before_json=_safe_json(before),
        after_json=_safe_json(after),
        ip_address=ip,
        user_agent=ua,
        detail=(detail[:2000] if detail else None),
    )
    db.add(row)
    return row
