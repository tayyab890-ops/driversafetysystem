"""
DriveGuard AI — Session Management & Offline Batch Sync Routes (Multi-Tenant Scoped)
"""
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import desc
from sqlalchemy.orm import Session

from backend.app.core.permissions import get_current_user
from backend.app.database.connection import get_db
from backend.app.models.alert import SafetyAlert
from backend.app.models.mobile_extensions import PlanEntitlement
from backend.app.models.session import DrivingSession
from backend.app.models.telemetry import TelemetryRecord
from backend.app.models.user import User
from backend.app.schemas.session import SessionStartRequest
from backend.app.websocket.manager import ws_manager

router = APIRouter(prefix="/sessions", tags=["Sessions"])


class BatchSyncRequest(BaseModel):
    trip: Dict[str, Any]
    telemetry: List[Dict[str, Any]] = []
    alerts: List[Dict[str, Any]] = []


def _parse_iso(val: Optional[str]) -> datetime:
    if not val:
        return datetime.now(timezone.utc)
    try:
        dt = datetime.fromisoformat(val.replace("Z", "+00:00"))
        return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)
    except ValueError:
        return datetime.now(timezone.utc)


def _can_access_session(user: User, session: DrivingSession) -> bool:
    if session.driver_id == user.id:
        return True
    if user.role == "admin":
        if user.organization_id and session.organization_id:
            return user.organization_id == session.organization_id
        return True
    return False


def _serialize_canonical_trip(s: DrivingSession, driver_name: str) -> dict:
    return {
        "id": s.id,
        "clientUuid": s.client_uuid or s.id,
        "driverId": s.driver_id,
        "driverName": driver_name,
        "vehicle": s.vehicle,
        "startTime": s.start_time.isoformat() if s.start_time else "",
        "endTime": s.end_time.isoformat() if s.end_time else None,
        "durationMinutes": s.duration_minutes or 0,
        "status": s.status,
        "lifecycleState": s.lifecycle_state or ("completed" if s.status == "completed" else "active"),
        "safetyState": s.safety_state or "normal",
        "safetyScore": s.safety_score if s.safety_score is not None else 100,
        "mileage": round(float(s.miles_monitored or 0.0), 2),
        "milesMonitored": round(float(s.miles_monitored or 0.0), 2),
        "alertCount": s.alert_count or 0,
        "criticalAlerts": s.critical_alerts or 0,
        "syncStatus": "synced",
    }


@router.post("/start")
def start_session(
    payload: SessionStartRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Initialize a new driving telemetry session (deduplicates across all non-completed states)."""
    existing = (
        db.query(DrivingSession)
        .filter(
            DrivingSession.driver_id == user.id,
            DrivingSession.lifecycle_state != "completed",
            DrivingSession.status != "completed",
        )
        .order_by(desc(DrivingSession.start_time))
        .first()
    )
    if existing:
        now = datetime.now(timezone.utc)
        st = (
            existing.start_time.replace(tzinfo=timezone.utc)
            if existing.start_time and existing.start_time.tzinfo is None
            else existing.start_time
        )
        if st and (now - st).total_seconds() > 600:
            existing.status = "completed"
            existing.lifecycle_state = "completed"
            existing.end_time = now
            existing.duration_minutes = max(1, int((now - st).total_seconds() / 60))
            db.commit()
        else:
            return {
                "sessionId": existing.id,
                "driverId": user.id,
                "driverName": user.name,
                "vehicle": existing.vehicle,
                "status": existing.status,
                "lifecycleState": existing.lifecycle_state,
                "safetyState": existing.safety_state,
                "safetyScore": existing.safety_score,
                "startTime": existing.start_time.isoformat() if existing.start_time else "",
            }

    session = DrivingSession(
        organization_id=user.organization_id,
        driver_id=user.id,
        vehicle=payload.vehicle or user.vehicle_id or "Unassigned",
        status="active",
        lifecycle_state="active",
        safety_state="normal",
        safety_score=100,
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    return {
        "sessionId": session.id,
        "driverId": user.id,
        "driverName": user.name,
        "vehicle": session.vehicle,
        "status": "active",
        "lifecycleState": "active",
        "safetyState": "normal",
        "safetyScore": 100,
        "startTime": session.start_time.isoformat() if session.start_time else "",
    }


@router.post("/{session_id}/stop")
async def stop_session(
    session_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Finalize any non-completed Trip (active, paused, warning, or critical)."""
    session = (
        db.query(DrivingSession)
        .filter((DrivingSession.id == session_id) | (DrivingSession.client_uuid == session_id))
        .first()
    )
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")

    if not _can_access_session(user, session):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to stop this session")

    if session.lifecycle_state == "completed" or session.status == "completed":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Trip is already completed")

    now = datetime.now(timezone.utc)
    session.end_time = now
    if session.start_time:
        st = (
            session.start_time.replace(tzinfo=timezone.utc)
            if session.start_time.tzinfo is None
            else session.start_time
        )
        session.duration_minutes = max(1, int((now - st).total_seconds() / 60))
    session.lifecycle_state = "completed"
    session.status = "completed"

    alert_count = db.query(SafetyAlert).filter(SafetyAlert.session_id == session.id).count()
    critical_count = db.query(SafetyAlert).filter(
        SafetyAlert.session_id == session.id, SafetyAlert.severity.in_(["high", "critical"])
    ).count()
    session.alert_count = alert_count
    session.critical_alerts = critical_count

    db.commit()
    db.refresh(session)

    driver = db.query(User).filter(User.id == session.driver_id).first()
    canonical = _serialize_canonical_trip(session, driver.name if driver else "Driver")
    await ws_manager.broadcast_to_admins(
        {"type": "trip_updated", "trip": canonical},
        organization_id=session.organization_id,
    )

    return {
        **canonical,
        "message": "Session completed successfully.",
    }


@router.post("/{session_id}/events/batch")
@router.post("/{session_id}/telemetry")
async def sync_trip_batch(
    session_id: str,
    payload: BatchSyncRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Idempotent offline-first Trip, telemetry, and SafetyAlert batch ingestion (ADR-0002)."""
    trip_in = payload.trip or {}
    client_uuid = str(trip_in.get("clientUuid") or session_id)
    remote_hint = str(trip_in.get("id") or session_id)

    existing = (
        db.query(DrivingSession)
        .filter((DrivingSession.client_uuid == client_uuid) | (DrivingSession.id == remote_hint))
        .first()
    )

    is_new_trip = existing is None
    if existing and not _can_access_session(user, existing):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this trip.")

    lifecycle = str(trip_in.get("lifecycleState") or "completed")
    safety = str(trip_in.get("safetyState") or "normal")
    legacy_status = (
        "completed"
        if lifecycle == "completed"
        else ("paused" if lifecycle == "paused" else (safety if safety in ("warning", "critical") else "active"))
    )

    if not existing:
        existing = DrivingSession(
            client_uuid=client_uuid,
            organization_id=user.organization_id,
            driver_id=user.id,
            vehicle=str(trip_in.get("vehicle") or user.vehicle_id or "Primary Vehicle"),
            start_time=_parse_iso(trip_in.get("startTime")),
            end_time=_parse_iso(trip_in.get("endTime")) if trip_in.get("endTime") else None,
            duration_minutes=int(trip_in.get("durationMinutes") or 1),
            status=legacy_status,
            lifecycle_state=lifecycle,
            safety_state=safety,
            safety_score=int(trip_in.get("safetyScore") or 100),
            miles_monitored=float(trip_in.get("mileage") or 0.0),
            alert_count=int(trip_in.get("alertCount") or 0),
            critical_alerts=int(trip_in.get("criticalAlerts") or 0),
        )
        db.add(existing)
        db.flush()

        ent = db.query(PlanEntitlement).filter(PlanEntitlement.user_id == user.id).first()
        if ent and ent.tier == "free":
            ent.free_trips_used += 1
            ent.status_label = f"Free Tier ({ent.free_trips_used} of {ent.free_trips_limit} trips used)"
    else:
        if not existing.client_uuid:
            existing.client_uuid = client_uuid
        if not existing.organization_id:
            existing.organization_id = user.organization_id
        existing.lifecycle_state = lifecycle
        existing.safety_state = safety
        existing.status = legacy_status
        if trip_in.get("endTime"):
            existing.end_time = _parse_iso(trip_in.get("endTime"))
        if trip_in.get("durationMinutes") is not None:
            existing.duration_minutes = int(trip_in.get("durationMinutes"))
        if trip_in.get("safetyScore") is not None:
            existing.safety_score = int(trip_in.get("safetyScore"))
        if trip_in.get("mileage") is not None:
            existing.miles_monitored = float(trip_in.get("mileage"))

    # Idempotent telemetry ingestion: skip timestamps already persisted for this session
    existing_ts = set()
    if not is_new_trip:
        existing_ts = {
            r[0].replace(tzinfo=timezone.utc).isoformat() if r[0].tzinfo is None else r[0].astimezone(timezone.utc).isoformat()
            for r in db.query(TelemetryRecord.timestamp).filter(TelemetryRecord.session_id == existing.id).all()
            if r[0] is not None
        }

    for pt in payload.telemetry:
        pt_ts = _parse_iso(pt.get("timestamp"))
        if pt_ts.isoformat() in existing_ts:
            continue
        existing_ts.add(pt_ts.isoformat())
        db.add(
            TelemetryRecord(
                session_id=existing.id,
                fps=1.0,
                latency_ms=0,
                face_detected=bool(pt.get("faceDetected", True)),
                face_confidence=0.95,
                ear=float(pt.get("ear", 0.28)),
                mar=0.18,
                head_yaw=float(pt.get("yaw", 0.0)),
                head_pitch=float(pt.get("pitch", 0.0)),
                head_roll=0.0,
                safety_score=int(pt.get("safetyScore", existing.safety_score)),
                timestamp=pt_ts,
            )
        )

    newly_created_alerts: List[SafetyAlert] = []
    for al in payload.alerts:
        al_uuid = str(al.get("clientUuid") or al.get("id") or "")
        if not al_uuid:
            continue
        dup = db.query(SafetyAlert).filter(
            (SafetyAlert.client_uuid == al_uuid) | (SafetyAlert.id == al_uuid)
        ).first()
        if dup:
            continue
        meta = al.get("metadata") or {}
        new_alert = SafetyAlert(
            client_uuid=al_uuid,
            organization_id=existing.organization_id or user.organization_id,
            session_id=existing.id,
            driver_id=existing.driver_id,
            category=str(al.get("category") or "drowsiness"),
            title=str(al.get("title") or "Safety Alert"),
            description=str(al.get("description") or ""),
            severity=str(al.get("severity") or "medium"),
            confidence=float(al.get("confidence") or 0.9),
            acknowledged=bool(al.get("driverAcknowledgedAt")),
            driver_acknowledged_at=_parse_iso(al.get("driverAcknowledgedAt")) if al.get("driverAcknowledgedAt") else None,
            admin_triage_status=str(al.get("adminTriageStatus") or "pending"),
            triage_note=al.get("triageNote"),
            ear_value=meta.get("ear"),
            yaw_angle=meta.get("yaw"),
            pitch_angle=meta.get("pitch"),
            timestamp=_parse_iso(al.get("timestamp")),
        )
        db.add(new_alert)
        newly_created_alerts.append(new_alert)

    db.flush()
    existing.alert_count = db.query(SafetyAlert).filter(SafetyAlert.session_id == existing.id).count()
    existing.critical_alerts = db.query(SafetyAlert).filter(
        SafetyAlert.session_id == existing.id,
        SafetyAlert.severity.in_(["high", "critical"]),
    ).count()

    db.commit()
    db.refresh(existing)

    canonical = _serialize_canonical_trip(existing, user.name)
    await ws_manager.broadcast_to_admins(
        {"type": "trip_updated", "trip": canonical},
        organization_id=existing.organization_id,
    )
    for a in newly_created_alerts:
        await ws_manager.broadcast_to_admins(
            {
                "type": "alert_created",
                "alert": {
                    "id": a.id,
                    "clientUuid": a.client_uuid or a.id,
                    "tripId": existing.id,
                    "driverId": a.driver_id,
                    "driverName": user.name,
                    "vehicle": existing.vehicle,
                    "timestamp": a.timestamp.isoformat() if a.timestamp else "",
                    "category": a.category,
                    "title": a.title,
                    "description": a.description,
                    "severity": a.severity,
                    "confidence": a.confidence,
                    "adminTriageStatus": a.admin_triage_status,
                    "syncStatus": "synced",
                },
            },
            organization_id=existing.organization_id,
        )

    return canonical


@router.get("/active")
def get_active_sessions(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get active sessions across all non-completed states for current user (or org for admin)."""
    query = db.query(DrivingSession).filter(
        DrivingSession.lifecycle_state != "completed",
        DrivingSession.status != "completed",
    )
    if user.role != "admin":
        query = query.filter(DrivingSession.driver_id == user.id)
    elif user.organization_id:
        query = query.filter(DrivingSession.organization_id == user.organization_id)
    sessions = query.order_by(desc(DrivingSession.start_time)).all()

    result = []
    for s in sessions:
        driver = db.query(User).filter(User.id == s.driver_id).first()
        result.append(_serialize_canonical_trip(s, driver.name if driver else "Unknown"))
    return {"sessions": result}


@router.get("/{session_id}")
def get_session_detail(
    session_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get session details."""
    session = (
        db.query(DrivingSession)
        .filter((DrivingSession.id == session_id) | (DrivingSession.client_uuid == session_id))
        .first()
    )
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")

    if not _can_access_session(user, session):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    driver = db.query(User).filter(User.id == session.driver_id).first()
    alerts = (
        db.query(SafetyAlert)
        .filter(SafetyAlert.session_id == session.id)
        .order_by(desc(SafetyAlert.timestamp))
        .all()
    )

    base = _serialize_canonical_trip(session, driver.name if driver else "Unknown")
    base["alerts"] = [
        {
            "id": a.id,
            "clientUuid": a.client_uuid or a.id,
            "category": a.category,
            "title": a.title,
            "severity": a.severity,
            "timestamp": a.timestamp.strftime("%I:%M:%S %p") if a.timestamp else "",
            "acknowledged": a.acknowledged,
            "adminTriageStatus": a.admin_triage_status,
        }
        for a in alerts
    ]
    return base
