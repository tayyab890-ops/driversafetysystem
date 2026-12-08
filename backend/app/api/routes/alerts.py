"""
DriveGuard AI — Alert Management & Admin Triage Routes
"""
from datetime import datetime, timezone
from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from sqlalchemy import desc
from sqlalchemy.orm import Session

from backend.app.core.permissions import get_current_user, require_admin
from backend.app.database.connection import get_db
from backend.app.models.alert import SafetyAlert
from backend.app.models.session import DrivingSession
from backend.app.models.user import User
from backend.app.schemas.alert import AlertAcknowledgeRequest

router = APIRouter(prefix="/alerts", tags=["Alerts"])


def _serialize_alert_full(alert: SafetyAlert, db: Session) -> dict:
    driver = db.query(User).filter(User.id == alert.driver_id).first()
    sess = db.query(DrivingSession).filter(DrivingSession.id == alert.session_id).first()
    metadata = {}
    if alert.ear_value is not None:
        metadata["ear"] = alert.ear_value
    if alert.yaw_angle is not None:
        metadata["yaw"] = alert.yaw_angle
    if alert.pitch_angle is not None:
        metadata["pitch"] = alert.pitch_angle
    if alert.object_class:
        metadata["objectClass"] = alert.object_class
        metadata["requiresVerification"] = True

    return {
        "id": alert.id,
        "clientUuid": alert.client_uuid or alert.id,
        "sessionId": alert.session_id,
        "tripId": alert.session_id,
        "timestamp": alert.timestamp.isoformat() if alert.timestamp else "",
        "category": alert.category,
        "title": alert.title,
        "description": alert.description,
        "severity": alert.severity,
        "acknowledged": alert.acknowledged,
        "driverAcknowledgedAt": alert.driver_acknowledged_at.isoformat() if alert.driver_acknowledged_at else None,
        "adminTriageStatus": alert.admin_triage_status or "pending",
        "triageNote": alert.triage_note,
        "driverId": alert.driver_id,
        "driverName": driver.name if driver else "Unknown",
        "vehicle": sess.vehicle if sess else "Vehicle",
        "confidence": alert.confidence,
        "syncStatus": "synced",
        "metadata": metadata if metadata else None,
    }


@router.get("/")
def list_alerts(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    category: str = Query(None),
    severity: str = Query(None),
):
    """List alerts — drivers see only their own, admins see all."""
    query = db.query(SafetyAlert)
    if user.role == "driver":
        query = query.filter(SafetyAlert.driver_id == user.id)
    if category and category != "all":
        query = query.filter(SafetyAlert.category == category)
    if severity and severity != "all":
        query = query.filter(SafetyAlert.severity == severity)

    total = query.count()
    offset = (page - 1) * limit
    alerts = query.order_by(desc(SafetyAlert.timestamp)).offset(offset).limit(limit).all()

    return {
        "alerts": [_serialize_alert_full(a, db) for a in alerts],
        "total": total,
        "page": page,
        "pages": max(1, (total + limit - 1) // limit),
    }


@router.get("/{alert_id}")
def get_alert_detail(
    alert_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get a single alert's details."""
    alert = (
        db.query(SafetyAlert)
        .filter((SafetyAlert.id == alert_id) | (SafetyAlert.client_uuid == alert_id))
        .first()
    )
    if not alert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found")
    if alert.driver_id != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    return _serialize_alert_full(alert, db)


@router.patch("/{alert_id}/acknowledge")
def acknowledge_alert(
    alert_id: str,
    payload: AlertAcknowledgeRequest = Body(default_factory=AlertAcknowledgeRequest),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Driver acknowledgement or Admin 'Mark Safe / Clear' triage."""
    alert = (
        db.query(SafetyAlert)
        .filter((SafetyAlert.id == alert_id) | (SafetyAlert.client_uuid == alert_id))
        .first()
    )
    if not alert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found")
    if alert.driver_id != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    now = datetime.now(timezone.utc)
    alert.acknowledged = True
    if user.role == "admin":
        alert.admin_triage_status = payload.triage_status or "cleared"
        if payload.note is not None:
            alert.triage_note = payload.note
    else:
        alert.driver_acknowledged_at = now

    db.commit()
    db.refresh(alert)

    serialized = _serialize_alert_full(alert, db)
    return {
        **serialized,
        "alertId": alert.id,
        "message": f"Alert {alert.id} acknowledged successfully.",
    }


@router.patch("/{alert_id}/escalate")
def escalate_alert(
    alert_id: str,
    payload: AlertAcknowledgeRequest = Body(default_factory=AlertAcknowledgeRequest),
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin incident escalation — preserves 'escalated' triage status and note."""
    alert = (
        db.query(SafetyAlert)
        .filter((SafetyAlert.id == alert_id) | (SafetyAlert.client_uuid == alert_id))
        .first()
    )
    if not alert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found")

    alert.acknowledged = True
    alert.admin_triage_status = "escalated"
    if payload.note is not None:
        alert.triage_note = payload.note

    db.commit()
    db.refresh(alert)

    serialized = _serialize_alert_full(alert, db)
    return {
        **serialized,
        "alertId": alert.id,
        "message": f"Alert {alert.id} escalated.",
    }
