"""
DriveGuard AI — Admin Dashboard & Fleet Management Routes (SaaS Multi-Tenant Scoped)
"""
import secrets
from datetime import datetime, timezone, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, Query, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session
from sqlalchemy import desc

from backend.app.core.permissions import require_admin
from backend.app.core.security import hash_password
from backend.app.database.connection import get_db
from backend.app.models.alert import SafetyAlert
from backend.app.models.mobile_extensions import PlanEntitlement
from backend.app.models.organization import (
    FLEET_FREE_MAX_DRIVERS,
    FLEET_PRO_MAX_DRIVERS,
    Organization,
)
from backend.app.models.session import DrivingSession
from backend.app.models.user import User
from backend.app.models.vehicle import Vehicle
from backend.app.services.email import send_driver_credentials_email

router = APIRouter(prefix="/admin", tags=["Admin"])


def _generate_temp_password() -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    part1 = "".join(secrets.choice(alphabet) for _ in range(4))
    part2 = "".join(secrets.choice(alphabet) for _ in range(4))
    return f"DG-{part1}-{part2}!"


class AdminCreateDriverRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    password: Optional[str] = Field(default=None, max_length=128)
    vehicle: Optional[str] = None  # vehicle id or label
    phone: Optional[str] = None
    send_email: bool = True


class VehicleCreateRequest(BaseModel):
    label: str = Field(..., min_length=1, max_length=120)
    plate: Optional[str] = Field(default=None, max_length=40)
    make_model: Optional[str] = Field(default=None, max_length=120)


class VehicleUpdateRequest(BaseModel):
    label: Optional[str] = Field(default=None, min_length=1, max_length=120)
    plate: Optional[str] = Field(default=None, max_length=40)
    make_model: Optional[str] = Field(default=None, max_length=120)
    is_active: Optional[bool] = None


class AssignVehicleRequest(BaseModel):
    vehicle_id: Optional[str] = None  # null = unassign


def _serialize_vehicle(v: Vehicle, assigned_driver_id: Optional[str] = None) -> dict:
    return {
        "id": v.id,
        "organizationId": v.organization_id,
        "label": v.label,
        "plate": v.plate,
        "makeModel": v.make_model,
        "isActive": bool(v.is_active),
        "assignedDriverId": assigned_driver_id,
        "createdAt": v.created_at.isoformat() if v.created_at else None,
    }


def _vehicle_assignee(db: Session, vehicle_id: str, org_id: str) -> Optional[str]:
    driver = (
        db.query(User)
        .filter(
            User.organization_id == org_id,
            User.role == "driver",
            User.vehicle_id == vehicle_id,
        )
        .first()
    )
    return driver.id if driver else None


def _vehicle_display_label(db: Session, vehicle_id: Optional[str]) -> str:
    if not vehicle_id:
        return "Unassigned"
    veh = db.query(Vehicle).filter(Vehicle.id == vehicle_id).first()
    return veh.label if veh else vehicle_id


def _scope_users(query, admin: User):
    if admin.organization_id:
        return query.filter(User.organization_id == admin.organization_id)
    return query


def _scope_sessions(query, admin: User):
    if admin.organization_id:
        return query.filter(DrivingSession.organization_id == admin.organization_id)
    return query


def _scope_alerts(query, admin: User):
    if admin.organization_id:
        return query.filter(SafetyAlert.organization_id == admin.organization_id)
    return query


def _serialize_alert_admin(alert: SafetyAlert, db: Session) -> dict:
    driver = db.query(User).filter(User.id == alert.driver_id).first()
    sess = db.query(DrivingSession).filter(DrivingSession.id == alert.session_id).first()
    driver_name = driver.name if driver else "Unknown"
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

    metrics_parts = []
    if alert.ear_value is not None:
        metrics_parts.append(f"EAR {alert.ear_value:.3f}")
    if alert.pitch_angle is not None:
        metrics_parts.append(f"Pitch {alert.pitch_angle:+.1f}°")
    if alert.yaw_angle is not None:
        metrics_parts.append(f"Yaw {alert.yaw_angle:+.1f}°")
    if alert.object_class:
        metrics_parts.append(f"Object: {alert.object_class}")
    metrics_str = " • ".join(metrics_parts) if metrics_parts else f"Confidence {int((alert.confidence or 0.9) * 100)}%"

    time_str = alert.timestamp.strftime("%I:%M %p") if alert.timestamp else ""

    return {
        "id": alert.id,
        "clientUuid": alert.client_uuid or alert.id,
        "sessionId": alert.session_id,
        "tripId": alert.session_id,
        "sessionRef": alert.session_id,
        "timestamp": time_str,
        "timestampIso": alert.timestamp.isoformat() if alert.timestamp else "",
        "time": time_str,
        "category": alert.category,
        "title": alert.title,
        "description": alert.description,
        "detail": alert.description,
        "severity": alert.severity,
        "acknowledged": alert.acknowledged,
        "driverAcknowledgedAt": alert.driver_acknowledged_at.isoformat() if alert.driver_acknowledged_at else None,
        "adminTriageStatus": alert.admin_triage_status or "pending",
        "triageNote": alert.triage_note,
        "driverId": alert.driver_id,
        "driverName": driver_name,
        "vehicle": sess.vehicle if sess else "Vehicle",
        "confidence": alert.confidence,
        "syncStatus": "synced",
        "metrics": metrics_str,
        "metadata": metadata if metadata else None,
    }


def _serialize_session_admin(session: DrivingSession, db: Session) -> dict:
    driver = db.query(User).filter(User.id == session.driver_id).first()
    driver_name = driver.name if driver else "Unknown"
    drowsiness_count = db.query(SafetyAlert).filter(
        SafetyAlert.session_id == session.id, SafetyAlert.category == "drowsiness"
    ).count()
    distraction_count = db.query(SafetyAlert).filter(
        SafetyAlert.session_id == session.id, SafetyAlert.category == "distraction"
    ).count()

    return {
        "id": session.id,
        "clientUuid": session.client_uuid or session.id,
        "driverId": session.driver_id,
        "driverName": driver_name,
        "driverAvatar": driver.avatar if driver else None,
        "vehicle": session.vehicle,
        "startTime": session.start_time.strftime("%I:%M %p") if session.start_time else "",
        "startTimeIso": session.start_time.isoformat() if session.start_time else "",
        "endTime": session.end_time.strftime("%I:%M %p") if session.end_time else None,
        "endTimeIso": session.end_time.isoformat() if session.end_time else None,
        "durationMinutes": session.duration_minutes or 0,
        "status": session.status,
        "lifecycleState": session.lifecycle_state or ("completed" if session.status == "completed" else "active"),
        "safetyState": session.safety_state or "normal",
        "safetyScore": session.safety_score if session.safety_score is not None else 100,
        "alertCount": session.alert_count or 0,
        "criticalAlerts": session.critical_alerts or 0,
        "mileage": round(float(session.miles_monitored or 0.0), 2),
        "milesMonitored": round(float(session.miles_monitored or 0.0), 2),
        "syncStatus": "synced",
        "drowsinessFlags": drowsiness_count,
        "distractionFlags": distraction_count,
    }


@router.get("/dashboard")
def get_admin_dashboard(
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Fleet operations center dashboard — strictly scoped to admin's organization."""
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)

    enrolled_drivers = _scope_users(
        db.query(User).filter(User.role == "driver", User.is_active == True),  # noqa: E712
        user,
    ).count()

    active_sessions_q = (
        _scope_sessions(
            db.query(DrivingSession).filter(
                DrivingSession.lifecycle_state != "completed",
                DrivingSession.status != "completed",
            ),
            user,
        )
        .order_by(desc(DrivingSession.start_time))
        .limit(20)
        .all()
    )
    active_feeds = len(active_sessions_q)

    alerts_today_q = _scope_alerts(
        db.query(SafetyAlert).filter(SafetyAlert.timestamp >= today_start),
        user,
    )
    alerts_today = alerts_today_q.count()
    drowsiness_events = alerts_today_q.filter(SafetyAlert.category == "drowsiness").count()
    distraction_events = alerts_today_q.filter(SafetyAlert.category == "distraction").count()
    face_absent_events = alerts_today_q.filter(SafetyAlert.category == "face_absent").count()
    threat_detections = _scope_alerts(
        db.query(SafetyAlert).filter(SafetyAlert.category == "weapon"),
        user,
    ).count()
    safety_violations = alerts_today_q.filter(SafetyAlert.severity.in_(["high", "critical"])).count()

    all_fleet_sessions = _scope_sessions(db.query(DrivingSession), user).all()
    fleet_safety_score = (
        int(sum(s.safety_score for s in all_fleet_sessions) / len(all_fleet_sessions))
        if all_fleet_sessions
        else 100
    )
    total_alerts_count = _scope_alerts(db.query(SafetyAlert), user).count()
    total_sessions_count = len(all_fleet_sessions)
    resolved_alerts_today = alerts_today_q.filter(
        SafetyAlert.admin_triage_status != "pending"
    ).count()

    # Fleet trend — last 7 days
    fleet_trend = []
    for i in range(6, -1, -1):
        day = datetime.now(timezone.utc) - timedelta(days=i)
        day_start = day.replace(hour=0, minute=0, second=0, microsecond=0)
        day_end = day_start + timedelta(days=1)
        day_alerts = _scope_alerts(
            db.query(SafetyAlert).filter(SafetyAlert.timestamp >= day_start, SafetyAlert.timestamp < day_end),
            user,
        )
        drowsy_count = day_alerts.filter(SafetyAlert.category == "drowsiness").count()
        distract_count = day_alerts.filter(SafetyAlert.category == "distraction").count()
        other_count = day_alerts.filter(SafetyAlert.category.notin_(["drowsiness", "distraction"])).count()
        day_sessions_count = _scope_sessions(
            db.query(DrivingSession).filter(
                DrivingSession.start_time >= day_start,
                DrivingSession.start_time < day_end,
            ),
            user,
        ).count()
        fleet_trend.append({
            "day": "Today" if i == 0 else day.strftime("%a"),
            "date": day.strftime("%Y-%m-%d"),
            "drowsiness": drowsy_count,
            "distraction": distract_count,
            "other": other_count,
            "sessions": day_sessions_count,
        })

    # Priority alerts (pending admin triage, high/critical, recent)
    priority_alerts = (
        _scope_alerts(
            db.query(SafetyAlert).filter(
                SafetyAlert.admin_triage_status == "pending",
                SafetyAlert.severity.in_(["high", "critical"]),
            ),
            user,
        )
        .order_by(desc(SafetyAlert.timestamp))
        .limit(10)
        .all()
    )

    return {
        "enrolledDrivers": enrolled_drivers,
        "activeFeeds": active_feeds,
        "activeTripsCount": active_feeds,
        "alertsToday": alerts_today,
        "drowsinessEvents": drowsiness_events,
        "distractionEvents": distraction_events,
        "faceAbsentEvents": face_absent_events,
        "threatDetections": threat_detections,
        "safetyViolations": safety_violations,
        "fleetSafetyScore": fleet_safety_score,
        "totalAlerts": total_alerts_count,
        "totalSessions": total_sessions_count,
        "resolvedAlertsToday": resolved_alerts_today,
        "activeSessions": [_serialize_session_admin(s, db) for s in active_sessions_q],
        "activeTrips": [_serialize_session_admin(s, db) for s in active_sessions_q],
        "fleetTrend": fleet_trend,
        "priorityAlerts": [_serialize_alert_admin(a, db) for a in priority_alerts],
    }


@router.get("/drivers")
def list_drivers(
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
    search: str = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    """Paginated driver directory strictly scoped to admin's organization."""
    query = _scope_users(db.query(User).filter(User.role == "driver"), user)
    if search:
        query = query.filter(
            User.name.ilike(f"%{search}%")
            | User.email.ilike(f"%{search}%")
            | User.vehicle_id.ilike(f"%{search}%")
        )

    total = query.count()
    offset = (page - 1) * limit
    drivers = query.order_by(User.name).offset(offset).limit(limit).all()

    result = []
    for d in drivers:
        d_sessions = db.query(DrivingSession).filter(DrivingSession.driver_id == d.id).all()
        session_count = len(d_sessions)
        avg_score = int(sum(s.safety_score for s in d_sessions) / max(session_count, 1)) if d_sessions else 100
        alert_count = db.query(SafetyAlert).filter(SafetyAlert.driver_id == d.id).count()
        active = any(s.lifecycle_state != "completed" and s.status != "completed" for s in d_sessions)

        result.append({
            "id": d.id,
            "name": d.name,
            "email": d.email,
            "phone": d.phone,
            "vehicle": _vehicle_display_label(db, d.vehicle_id),
            "vehicleId": d.vehicle_id,
            "avatar": d.avatar,
            "status": "active" if active else "inactive" if not d.is_active else "offline",
            "isActive": d.is_active,
            "safetyScore": avg_score,
            "totalSessions": session_count,
            "totalTrips": session_count,
            "totalHours": round(sum(s.duration_minutes for s in d_sessions) / 60.0, 1),
            "totalAlerts": alert_count,
            "memberSince": d.created_at.strftime("%Y-%m-%d") if d.created_at else "",
        })

    return {
        "drivers": result,
        "total": total,
        "page": page,
        "pages": max(1, (total + limit - 1) // limit),
    }


@router.post("/drivers", status_code=201)
def create_driver_admin(
    payload: AdminCreateDriverRequest,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Fleet Manager enrolls a new Driver into their organization, sets/generates temporary credentials,
    marks must_change_password=True, and dispatches an onboarding email via SMTP.
    Rejected for personal orgs and when the fleet seat cap (max_drivers) is reached.
    """
    org = None
    if user.organization_id:
        org = db.query(Organization).filter(Organization.id == user.organization_id).first()

    if not org:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Fleet Manager has no organization. Cannot enroll drivers.",
        )
    if org.org_type == "personal":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Personal Driver accounts cannot enroll fleet drivers. Create a separate Fleet Manager account.",
        )

    active_drivers = (
        db.query(User)
        .filter(
            User.organization_id == org.id,
            User.role == "driver",
            User.is_active == True,  # noqa: E712
        )
        .count()
    )
    seat_cap = org.max_drivers or (
        FLEET_PRO_MAX_DRIVERS if org.plan_tier == "pro" else FLEET_FREE_MAX_DRIVERS
    )
    if active_drivers >= seat_cap:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=(
                f"Driver seat limit reached ({active_drivers}/{seat_cap}). "
                "Upgrade to Fleet Pro for more seats, or deactivate an existing driver."
            ),
        )

    email = payload.email.lower().strip()
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this email already exists.",
        )

    raw_password = (payload.password or "").strip()
    if raw_password and len(raw_password) < 8:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Temporary password must be at least 8 characters (or leave blank to auto-generate).",
        )
    temp_password = raw_password if raw_password else _generate_temp_password()

    new_driver = User(
        organization_id=user.organization_id,
        name=payload.name.strip(),
        email=email,
        hashed_password=hash_password(temp_password),
        role="driver",
        vehicle_id=payload.vehicle.strip() if payload.vehicle else None,
        phone=payload.phone.strip() if payload.phone else None,
        is_active=True,
        must_change_password=True,
        is_org_owner=False,
        email_verified=True,  # enrolled by fleet manager; credentials emailed separately
    )
    db.add(new_driver)
    db.flush()

    org_tier = org.plan_tier or "free"
    db.add(
        PlanEntitlement(
            user_id=new_driver.id,
            tier=org_tier,
            free_trips_used=0,
            free_trips_limit=0,
            status_label=f"Fleet Driver ({org_tier.title()} org)",
        )
    )
    db.commit()
    db.refresh(new_driver)

    org_name = "DriveGuard Fleet"
    if user.organization_id:
        org = db.query(Organization).filter(Organization.id == user.organization_id).first()
        if org:
            org_name = org.name

    email_result = {"sent": False, "mode": "skipped", "detail": "Email notification skipped."}
    if payload.send_email:
        email_result = send_driver_credentials_email(
            to_email=new_driver.email,
            driver_name=new_driver.name,
            organization_name=org_name,
            temp_password=temp_password,
            vehicle=_vehicle_display_label(db, new_driver.vehicle_id),
        )

    driver_dict = {
        "id": new_driver.id,
        "name": new_driver.name,
        "email": new_driver.email,
        "vehicle": _vehicle_display_label(db, new_driver.vehicle_id),
        "vehicleId": new_driver.vehicle_id,
        "phone": new_driver.phone,
        "status": "offline",
        "isActive": True,
        "safetyScore": 100,
        "totalSessions": 0,
        "totalTrips": 0,
        "totalHours": 0.0,
        "totalAlerts": 0,
        "memberSince": new_driver.created_at.strftime("%Y-%m-%d") if new_driver.created_at else "",
    }

    return {
        "status": "success",
        "driver": driver_dict,
        "temporaryPassword": temp_password,
        "emailSent": bool(email_result.get("sent", False)),
        "emailMode": str(email_result.get("mode", "log_fallback")),
        "emailStatus": str(email_result.get("detail", "")),
        **{k: v for k, v in driver_dict.items() if k != "status"},
    }


@router.patch("/drivers/{driver_id}/status")
def toggle_driver_status(
    driver_id: str,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Toggle active/inactive status of a fleet driver in the admin's organization."""
    driver = _scope_users(
        db.query(User).filter(User.id == driver_id, User.role == "driver"),
        user,
    ).first()
    if not driver:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Driver not found")

    driver.is_active = not driver.is_active
    db.commit()
    db.refresh(driver)
    return {
        "id": driver.id,
        "isActive": driver.is_active,
        "status": "active" if driver.is_active else "inactive",
    }


@router.get("/drivers/{driver_id}")
def get_driver_detail(
    driver_id: str,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Get detailed driver profile scoped to admin's organization."""
    driver = _scope_users(
        db.query(User).filter(User.id == driver_id, User.role == "driver"),
        user,
    ).first()
    if not driver:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Driver not found")

    sessions = (
        db.query(DrivingSession)
        .filter(DrivingSession.driver_id == driver_id)
        .order_by(desc(DrivingSession.start_time))
        .all()
    )
    alerts = (
        db.query(SafetyAlert)
        .filter(SafetyAlert.driver_id == driver_id)
        .order_by(desc(SafetyAlert.timestamp))
        .limit(10)
        .all()
    )
    avg_score = int(sum(s.safety_score for s in sessions) / max(len(sessions), 1)) if sessions else 100

    return {
        "id": driver.id,
        "name": driver.name,
        "email": driver.email,
        "phone": driver.phone,
        "vehicle": _vehicle_display_label(db, driver.vehicle_id),
        "vehicleId": driver.vehicle_id,
        "avatar": driver.avatar,
        "isActive": driver.is_active,
        "safetyScore": avg_score,
        "memberSince": driver.created_at.strftime("%Y-%m-%d") if driver.created_at else "",
        "totalSessions": len(sessions),
        "totalTrips": len(sessions),
        "totalHours": round(sum(s.duration_minutes for s in sessions) / 60.0, 1),
        "avgSafetyScore": avg_score,
        "totalAlerts": db.query(SafetyAlert).filter(SafetyAlert.driver_id == driver_id).count(),
        "recentSessions": [_serialize_session_admin(s, db) for s in sessions[:5]],
        "recentTrips": [_serialize_session_admin(s, db) for s in sessions[:5]],
        "recentAlerts": [_serialize_alert_admin(a, db) for a in alerts],
    }


@router.get("/sessions")
def list_fleet_sessions(
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
    status: str = Query(None),
    search: str = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    """All fleet monitoring sessions scoped to admin's organization."""
    query = _scope_sessions(db.query(DrivingSession), user)
    if status and status != "all":
        if status == "active":
            query = query.filter(
                DrivingSession.lifecycle_state != "completed",
                DrivingSession.status != "completed",
            )
        elif status == "completed":
            query = query.filter(
                (DrivingSession.lifecycle_state == "completed") | (DrivingSession.status == "completed")
            )
        else:
            query = query.filter(DrivingSession.status == status)
    if search:
        query = query.join(User, DrivingSession.driver_id == User.id).filter(
            DrivingSession.id.ilike(f"%{search}%")
            | DrivingSession.vehicle.ilike(f"%{search}%")
            | User.name.ilike(f"%{search}%")
        )

    total = query.count()
    offset = (page - 1) * limit
    sessions = query.order_by(desc(DrivingSession.start_time)).offset(offset).limit(limit).all()
    active_count = _scope_sessions(
        db.query(DrivingSession).filter(
            DrivingSession.lifecycle_state != "completed",
            DrivingSession.status != "completed",
        ),
        user,
    ).count()

    return {
        "sessions": [_serialize_session_admin(s, db) for s in sessions],
        "total": total,
        "activeCount": active_count,
        "page": page,
        "pages": max(1, (total + limit - 1) // limit),
    }


@router.get("/sessions/active")
def list_active_sessions(
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """All currently active fleet sessions for admin's organization."""
    sessions = (
        _scope_sessions(
            db.query(DrivingSession).filter(
                DrivingSession.lifecycle_state != "completed",
                DrivingSession.status != "completed",
            ),
            user,
        )
        .order_by(desc(DrivingSession.start_time))
        .all()
    )
    return {"sessions": [_serialize_session_admin(s, db) for s in sessions]}


@router.get("/alerts")
def list_fleet_alerts(
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    category: str = Query(None),
    severity: str = Query(None),
    acknowledged: bool = Query(None),
    triage_status: str = Query(None),
):
    """Paginated fleet alerts scoped to admin's organization."""
    query = _scope_alerts(db.query(SafetyAlert), user)
    if category and category != "all":
        query = query.filter(SafetyAlert.category == category)
    if severity and severity != "all":
        query = query.filter(SafetyAlert.severity == severity)
    if acknowledged is not None:
        query = query.filter(SafetyAlert.acknowledged == acknowledged)
    if triage_status and triage_status != "all":
        query = query.filter(SafetyAlert.admin_triage_status == triage_status)

    total = query.count()
    offset = (page - 1) * limit
    alerts = query.order_by(desc(SafetyAlert.timestamp)).offset(offset).limit(limit).all()
    unack_count = _scope_alerts(
        db.query(SafetyAlert).filter(SafetyAlert.admin_triage_status == "pending"),
        user,
    ).count()

    return {
        "alerts": [_serialize_alert_admin(a, db) for a in alerts],
        "total": total,
        "unacknowledgedCount": unack_count,
        "page": page,
        "pages": max(1, (total + limit - 1) // limit),
    }


@router.get("/analytics")
def get_fleet_analytics(
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
    time_range: str = Query("7d"),
):
    """Comprehensive fleet safety analytics scoped to admin's organization."""
    num_days = 90 if time_range == "90d" else 30 if time_range == "30d" else 7

    all_sessions = _scope_sessions(db.query(DrivingSession), user).all()
    all_alerts = _scope_alerts(db.query(SafetyAlert), user).all()

    fleet_score_trend = []
    for i in range(num_days - 1, -1, -1):
        day = datetime.now(timezone.utc) - timedelta(days=i)
        day_start = day.replace(hour=0, minute=0, second=0, microsecond=0)
        day_end = day_start + timedelta(days=1)

        day_sessions = [
            s
            for s in all_sessions
            if s.start_time
            and day_start
            <= (s.start_time.replace(tzinfo=timezone.utc) if s.start_time.tzinfo is None else s.start_time)
            < day_end
        ]

        day_score = int(sum(s.safety_score for s in day_sessions) / len(day_sessions)) if day_sessions else 100
        fleet_score_trend.append({
            "label": day.strftime("%b %d") if num_days > 7 else ("Today" if i == 0 else day.strftime("%a")),
            "value": day_score,
            "date": day.strftime("%Y-%m-%d"),
            "sessions": len(day_sessions),
        })

    # Categorical distribution
    cat_names = [
        ("drowsiness", "Drowsiness"),
        ("distraction", "Head Turn Distraction"),
        ("face_absent", "Face Obscured"),
        ("weapon", "Threat Candidate"),
        ("system", "System Diagnostics"),
    ]
    total_alerts = len(all_alerts)
    category_distribution = []
    for cat_key, cat_label in cat_names:
        count = sum(1 for a in all_alerts if a.category == cat_key)
        category_distribution.append({
            "label": cat_label,
            "value": count,
            "percentage": f"{round((count / max(total_alerts, 1)) * 100, 1)}%",
        })

    # Hourly violation curve
    hourly_buckets = ["06:00", "09:00", "12:00", "15:00", "18:00", "21:00", "00:00"]
    hourly_counts = {b: 0 for b in hourly_buckets}
    for a in all_alerts:
        if a.timestamp:
            h = a.timestamp.hour
            if h < 8:
                hourly_counts["06:00"] += 1
            elif h < 11:
                hourly_counts["09:00"] += 1
            elif h < 14:
                hourly_counts["12:00"] += 1
            elif h < 17:
                hourly_counts["15:00"] += 1
            elif h < 20:
                hourly_counts["18:00"] += 1
            elif h < 23:
                hourly_counts["21:00"] += 1
            else:
                hourly_counts["00:00"] += 1
    hourly_violation_curve = [{"label": b, "value": hourly_counts[b]} for b in hourly_buckets]

    total_hours = round(sum(s.duration_minutes for s in all_sessions) / 60.0, 1)
    avg_attention = int(sum(s.safety_score for s in all_sessions) / len(all_sessions)) if all_sessions else 100
    critical_alerts = sum(1 for a in all_alerts if a.severity in ("high", "critical"))
    critical_ratio = f"{round((critical_alerts / max(total_alerts, 1)) * 100, 1)}%"
    threat_count = sum(1 for a in all_alerts if a.category == "weapon")

    csv_rows = [
        [item["label"], item["value"], item["percentage"]]
        for item in category_distribution
    ]

    return {
        "fleetScoreTrend": fleet_score_trend,
        "categoryDistribution": category_distribution,
        "hourlyViolationCurve": hourly_violation_curve,
        "fleetAttentionIndex": avg_attention,
        "fleetSafetyScore": avg_attention,
        "totalHoursMonitored": total_hours,
        "criticalSeverityRatio": critical_ratio,
        "criticalSeverityRatioNum": round((critical_alerts / max(total_alerts, 1)) * 100, 1),
        "threatClearances": threat_count,
        "totalAlerts": total_alerts,
        "totalSessions": len(all_sessions),
        "totalTrips": len(all_sessions),
        "csvRows": csv_rows,
    }


# ── Vehicles CRUD ────────────────────────────────────────────────────────────


@router.get("/vehicles")
def list_vehicles(
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
    active_only: bool = Query(default=True),
):
    if not user.organization_id:
        raise HTTPException(status_code=400, detail="No organization.")
    q = db.query(Vehicle).filter(Vehicle.organization_id == user.organization_id)
    if active_only:
        q = q.filter(Vehicle.is_active == True)  # noqa: E712
    rows = q.order_by(Vehicle.label.asc()).all()
    return {
        "items": [
            _serialize_vehicle(v, _vehicle_assignee(db, v.id, user.organization_id))
            for v in rows
        ]
    }


@router.post("/vehicles", status_code=201)
def create_vehicle(
    payload: VehicleCreateRequest,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if not user.organization_id:
        raise HTTPException(status_code=400, detail="No organization.")
    org = db.query(Organization).filter(Organization.id == user.organization_id).first()
    if not org or org.org_type == "personal":
        raise HTTPException(status_code=403, detail="Vehicles are managed on fleet organizations.")

    veh = Vehicle(
        organization_id=user.organization_id,
        label=payload.label.strip(),
        plate=(payload.plate or "").strip()[:40] or None,
        make_model=(payload.make_model or "").strip()[:120] or None,
        is_active=True,
    )
    db.add(veh)
    db.commit()
    db.refresh(veh)
    return _serialize_vehicle(veh)


@router.patch("/vehicles/{vehicle_id}")
def update_vehicle(
    vehicle_id: str,
    payload: VehicleUpdateRequest,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    veh = (
        db.query(Vehicle)
        .filter(Vehicle.id == vehicle_id, Vehicle.organization_id == user.organization_id)
        .first()
    )
    if not veh:
        raise HTTPException(status_code=404, detail="Vehicle not found.")
    if payload.label is not None:
        veh.label = payload.label.strip()
    if payload.plate is not None:
        veh.plate = payload.plate.strip()[:40] or None
    if payload.make_model is not None:
        veh.make_model = payload.make_model.strip()[:120] or None
    if payload.is_active is not None:
        veh.is_active = payload.is_active
        if not payload.is_active:
            # Unassign drivers pointing at this vehicle id
            db.query(User).filter(
                User.organization_id == user.organization_id,
                User.vehicle_id == vehicle_id,
            ).update({"vehicle_id": None})
    db.commit()
    db.refresh(veh)
    return _serialize_vehicle(veh, _vehicle_assignee(db, veh.id, user.organization_id))


@router.delete("/vehicles/{vehicle_id}")
def delete_vehicle(
    vehicle_id: str,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    veh = (
        db.query(Vehicle)
        .filter(Vehicle.id == vehicle_id, Vehicle.organization_id == user.organization_id)
        .first()
    )
    if not veh:
        raise HTTPException(status_code=404, detail="Vehicle not found.")
    db.query(User).filter(
        User.organization_id == user.organization_id,
        User.vehicle_id == vehicle_id,
    ).update({"vehicle_id": None})
    db.delete(veh)
    db.commit()
    return {"deleted": True, "id": vehicle_id}


@router.post("/drivers/{driver_id}/assign-vehicle")
def assign_vehicle_to_driver(
    driver_id: str,
    payload: AssignVehicleRequest,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    driver = (
        _scope_users(db.query(User).filter(User.id == driver_id, User.role == "driver"), user)
        .first()
    )
    if not driver:
        raise HTTPException(status_code=404, detail="Driver not found.")

    vehicle_id = (payload.vehicle_id or "").strip() or None
    if vehicle_id:
        veh = (
            db.query(Vehicle)
            .filter(
                Vehicle.id == vehicle_id,
                Vehicle.organization_id == user.organization_id,
                Vehicle.is_active == True,  # noqa: E712
            )
            .first()
        )
        if not veh:
            raise HTTPException(status_code=404, detail="Vehicle not found or inactive.")
        # One driver per vehicle: clear previous assignee
        db.query(User).filter(
            User.organization_id == user.organization_id,
            User.vehicle_id == vehicle_id,
            User.id != driver.id,
        ).update({"vehicle_id": None})
        driver.vehicle_id = vehicle_id
    else:
        driver.vehicle_id = None
    db.commit()
    return {
        "id": driver.id,
        "vehicleId": driver.vehicle_id,
        "vehicle": _vehicle_display_label(db, driver.vehicle_id),
    }
