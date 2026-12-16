"""
DriveGuard AI — Platform Settings Service
Loads / caches singleton platform_settings with safe defaults and serialization.
"""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.models.superadmin import PlatformSettings

logger = logging.getLogger("PlatformSettings")

DEFAULT_BANK_DETAILS = {
    "bankName": "DriveGuard Commercial Bank",
    "accountTitle": "DriveGuard AI Fleet Services Ltd.",
    "accountNumber": "DG-9042-8810-4419",
    "iban": "PK00DGAI000904288104419",
    "swiftCode": "DGAIPKKA",
    "instructions": (
        "Include your Invoice ID in the transfer reference, "
        "then upload your transaction receipt on the Web Portal."
    ),
}

PLATFORM_SETTINGS_ID = "platform"


def _default_bank_json() -> str:
    return json.dumps(DEFAULT_BANK_DETAILS)


def get_or_create_platform_settings(db: Session) -> PlatformSettings:
    row = db.query(PlatformSettings).filter(PlatformSettings.id == PLATFORM_SETTINGS_ID).first()
    if row:
        return row

    row = PlatformSettings(
        id=PLATFORM_SETTINGS_ID,
        drowsiness_enabled=True,
        distraction_enabled=True,
        phone_detection_enabled=True,
        weapon_detection_enabled=True,
        accident_detection_enabled=True,
        dev_simulation_enabled=bool(getattr(settings, "ENABLE_DEV_SIMULATION", False)),
        ear_drowsiness_threshold=float(settings.EAR_DROWSINESS_THRESHOLD),
        ear_consec_frames=int(settings.EAR_CONSEC_FRAMES),
        mar_yawn_threshold=float(settings.MAR_YAWN_THRESHOLD),
        head_pitch_downward_threshold=float(settings.HEAD_PITCH_DOWNWARD_THRESHOLD),
        head_yaw_offroad_threshold=float(settings.HEAD_YAW_OFFROAD_THRESHOLD),
        phone_confidence=0.45,
        phone_min_visible_ms=1000.0,
        phone_cooldown_seconds=6.0,
        weapon_confidence=0.60,
        weapon_min_frames=8,
        accident_g_force_threshold=3.0,
        accident_speed_drop_kmh=25.0,
        accident_speed_drop_window_s=3.0,
        accident_cooldown_seconds=30.0,
        personal_free_trip_limit=10,
        fleet_free_max_drivers=3,
        fleet_pro_max_drivers=25,
        fleet_pro_monthly_price=49.0,
        bank_details_json=_default_bank_json(),
        min_ios_version=getattr(settings, "MIN_IOS_VERSION", "1.0.0"),
        min_android_version=getattr(settings, "MIN_ANDROID_VERSION", "1.0.0"),
    )
    db.add(row)
    try:
        db.commit()
        db.refresh(row)
    except Exception as exc:
        db.rollback()
        logger.warning("Failed to create platform settings (race?): %s", exc)
        row = db.query(PlatformSettings).filter(PlatformSettings.id == PLATFORM_SETTINGS_ID).first()
        if not row:
            raise
    return row


def serialize_platform_settings(row: PlatformSettings) -> Dict[str, Any]:
    try:
        bank = json.loads(row.bank_details_json or "{}")
        if not isinstance(bank, dict):
            bank = DEFAULT_BANK_DETAILS.copy()
    except Exception:
        bank = DEFAULT_BANK_DETAILS.copy()

    return {
        "id": row.id,
        "modules": {
            "drowsinessEnabled": bool(row.drowsiness_enabled),
            "distractionEnabled": bool(row.distraction_enabled),
            "phoneDetectionEnabled": bool(row.phone_detection_enabled),
            "weaponDetectionEnabled": bool(row.weapon_detection_enabled),
            "accidentDetectionEnabled": bool(row.accident_detection_enabled),
            "devSimulationEnabled": bool(row.dev_simulation_enabled),
        },
        "thresholds": {
            "earDrowsinessThreshold": float(row.ear_drowsiness_threshold),
            "earConsecFrames": int(row.ear_consec_frames),
            "marYawnThreshold": float(row.mar_yawn_threshold),
            "headPitchDownwardThreshold": float(row.head_pitch_downward_threshold),
            "headYawOffroadThreshold": float(row.head_yaw_offroad_threshold),
            "phoneConfidence": float(row.phone_confidence),
            "phoneMinVisibleMs": float(row.phone_min_visible_ms),
            "phoneCooldownSeconds": float(row.phone_cooldown_seconds),
            "weaponConfidence": float(row.weapon_confidence),
            "weaponMinFrames": int(row.weapon_min_frames),
            "accidentGForceThreshold": float(row.accident_g_force_threshold),
            "accidentSpeedDropKmh": float(row.accident_speed_drop_kmh),
            "accidentSpeedDropWindowS": float(row.accident_speed_drop_window_s),
            "accidentCooldownSeconds": float(row.accident_cooldown_seconds),
        },
        "billing": {
            "personalFreeTripLimit": int(row.personal_free_trip_limit),
            "fleetFreeMaxDrivers": int(row.fleet_free_max_drivers),
            "fleetProMaxDrivers": int(row.fleet_pro_max_drivers),
            "fleetProMonthlyPrice": float(row.fleet_pro_monthly_price),
            "bankDetails": bank,
        },
        "mobile": {
            "minIosVersion": row.min_ios_version,
            "minAndroidVersion": row.min_android_version,
        },
        "updatedBy": row.updated_by,
        "updatedAt": row.updated_at.isoformat() if row.updated_at else None,
    }


def apply_platform_settings_patch(
    row: PlatformSettings,
    payload: Dict[str, Any],
    actor_id: Optional[str] = None,
) -> PlatformSettings:
    modules = payload.get("modules") or {}
    thresholds = payload.get("thresholds") or {}
    billing = payload.get("billing") or {}
    mobile = payload.get("mobile") or {}

    bool_map = {
        "drowsinessEnabled": "drowsiness_enabled",
        "distractionEnabled": "distraction_enabled",
        "phoneDetectionEnabled": "phone_detection_enabled",
        "weaponDetectionEnabled": "weapon_detection_enabled",
        "accidentDetectionEnabled": "accident_detection_enabled",
        "devSimulationEnabled": "dev_simulation_enabled",
    }
    for src, dst in bool_map.items():
        if src in modules and modules[src] is not None:
            setattr(row, dst, bool(modules[src]))

    float_map = {
        "earDrowsinessThreshold": ("ear_drowsiness_threshold", 0.05, 0.40),
        "marYawnThreshold": ("mar_yawn_threshold", 0.20, 1.0),
        "headPitchDownwardThreshold": ("head_pitch_downward_threshold", -45.0, -5.0),
        "headYawOffroadThreshold": ("head_yaw_offroad_threshold", 5.0, 60.0),
        "phoneConfidence": ("phone_confidence", 0.20, 0.95),
        "phoneMinVisibleMs": ("phone_min_visible_ms", 300.0, 5000.0),
        "phoneCooldownSeconds": ("phone_cooldown_seconds", 1.0, 120.0),
        "weaponConfidence": ("weapon_confidence", 0.30, 0.99),
        "accidentGForceThreshold": ("accident_g_force_threshold", 1.5, 10.0),
        "accidentSpeedDropKmh": ("accident_speed_drop_kmh", 5.0, 80.0),
        "accidentSpeedDropWindowS": ("accident_speed_drop_window_s", 1.0, 10.0),
        "accidentCooldownSeconds": ("accident_cooldown_seconds", 5.0, 300.0),
        "fleetProMonthlyPrice": ("fleet_pro_monthly_price", 1.0, 9999.0),
    }
    for src, (dst, lo, hi) in float_map.items():
        bucket = thresholds if src in thresholds else billing
        if src in bucket and bucket[src] is not None:
            val = float(bucket[src])
            if val < lo or val > hi:
                raise ValueError(f"{src} must be between {lo} and {hi}")
            setattr(row, dst, val)

    int_map = {
        "earConsecFrames": ("ear_consec_frames", thresholds, 3, 60),
        "weaponMinFrames": ("weapon_min_frames", thresholds, 1, 60),
        "personalFreeTripLimit": ("personal_free_trip_limit", billing, 0, 1000),
        "fleetFreeMaxDrivers": ("fleet_free_max_drivers", billing, 1, 100),
        "fleetProMaxDrivers": ("fleet_pro_max_drivers", billing, 1, 500),
    }
    for src, (dst, bucket, lo, hi) in int_map.items():
        if src in bucket and bucket[src] is not None:
            val = int(bucket[src])
            if val < lo or val > hi:
                raise ValueError(f"{src} must be between {lo} and {hi}")
            setattr(row, dst, val)

    if "bankDetails" in billing and billing["bankDetails"] is not None:
        if not isinstance(billing["bankDetails"], dict):
            raise ValueError("bankDetails must be an object")
        row.bank_details_json = json.dumps(billing["bankDetails"])

    if "minIosVersion" in mobile and mobile["minIosVersion"]:
        row.min_ios_version = str(mobile["minIosVersion"])[:20]
    if "minAndroidVersion" in mobile and mobile["minAndroidVersion"]:
        row.min_android_version = str(mobile["minAndroidVersion"])[:20]

    row.updated_by = actor_id
    row.updated_at = datetime.now(timezone.utc)
    return row
