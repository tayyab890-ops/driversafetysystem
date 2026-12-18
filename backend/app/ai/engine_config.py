"""
Live AI engine settings.

The superadmin AI Engine page is the source of truth. Detectors and the mobile
app read one snapshot from platform_settings. Recommended constants below are
used only when that read fails or a stored value is outside its allowed range.

Keep these numbers aligned with mobile-app/driver-safety/src/domain/defaults.ts
(RECOMMENDED_AI_ENGINE).
"""
from __future__ import annotations

import logging
import threading
import time
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.database.connection import SessionLocal
from backend.app.services.platform_settings import get_or_create_platform_settings

logger = logging.getLogger("AiEngineConfig")

CACHE_TTL_SECONDS = 5.0

RECOMMENDED_MODULES: Dict[str, bool] = {
    "drowsinessEnabled": True,
    "distractionEnabled": True,
    "phoneDetectionEnabled": True,
    "weaponDetectionEnabled": True,
    "accidentDetectionEnabled": True,
    "devSimulationEnabled": False,
}

RECOMMENDED_THRESHOLDS: Dict[str, float] = {
    "earDrowsinessThreshold": 0.180,
    "earConsecFrames": 15,
    "marYawnThreshold": 0.550,
    "headPitchDownwardThreshold": -20.0,
    "headYawOffroadThreshold": 25.0,
    "phoneConfidence": 0.45,
    "phoneMinVisibleMs": 1000.0,
    "phoneCooldownSeconds": 6.0,
    "weaponConfidence": 0.60,
    "weaponMinFrames": 8,
    "accidentGForceThreshold": 3.0,
    "accidentSpeedDropKmh": 25.0,
    "accidentSpeedDropWindowS": 3.0,
    "accidentCooldownSeconds": 30.0,
}

_MODULE_COLUMNS = {
    "drowsinessEnabled": "drowsiness_enabled",
    "distractionEnabled": "distraction_enabled",
    "phoneDetectionEnabled": "phone_detection_enabled",
    "weaponDetectionEnabled": "weapon_detection_enabled",
    "accidentDetectionEnabled": "accident_detection_enabled",
    "devSimulationEnabled": "dev_simulation_enabled",
}

_THRESHOLD_COLUMNS = {
    "earDrowsinessThreshold": "ear_drowsiness_threshold",
    "earConsecFrames": "ear_consec_frames",
    "marYawnThreshold": "mar_yawn_threshold",
    "headPitchDownwardThreshold": "head_pitch_downward_threshold",
    "headYawOffroadThreshold": "head_yaw_offroad_threshold",
    "phoneConfidence": "phone_confidence",
    "phoneMinVisibleMs": "phone_min_visible_ms",
    "phoneCooldownSeconds": "phone_cooldown_seconds",
    "weaponConfidence": "weapon_confidence",
    "weaponMinFrames": "weapon_min_frames",
    "accidentGForceThreshold": "accident_g_force_threshold",
    "accidentSpeedDropKmh": "accident_speed_drop_kmh",
    "accidentSpeedDropWindowS": "accident_speed_drop_window_s",
    "accidentCooldownSeconds": "accident_cooldown_seconds",
}

_FLOAT_RANGES = {
    "earDrowsinessThreshold": (0.05, 0.40),
    "marYawnThreshold": (0.20, 1.0),
    "headPitchDownwardThreshold": (-45.0, -5.0),
    "headYawOffroadThreshold": (5.0, 60.0),
    "phoneConfidence": (0.20, 0.95),
    "phoneMinVisibleMs": (300.0, 5000.0),
    "phoneCooldownSeconds": (1.0, 120.0),
    "weaponConfidence": (0.30, 0.99),
    "accidentGForceThreshold": (1.5, 10.0),
    "accidentSpeedDropKmh": (5.0, 80.0),
    "accidentSpeedDropWindowS": (1.0, 10.0),
    "accidentCooldownSeconds": (5.0, 300.0),
}

_INT_KEYS = {"earConsecFrames", "weaponMinFrames"}
_INT_RANGES = {
    "earConsecFrames": (3, 60),
    "weaponMinFrames": (1, 60),
}

_cache_lock = threading.Lock()
_cached_snapshot: Optional["AiEngineSnapshot"] = None
_cached_at = 0.0


@dataclass(frozen=True)
class AiEngineSnapshot:
    modules: Dict[str, bool]
    thresholds: Dict[str, float]
    source: str
    updated_at: Optional[str]

    def public_dict(self) -> Dict[str, Any]:
        modules = {
            key: bool(value)
            for key, value in self.modules.items()
            if key != "devSimulationEnabled"
        }
        return {
            "source": self.source,
            "modules": modules,
            "thresholds": dict(self.thresholds),
            "updatedAt": self.updated_at,
        }


def recommended_snapshot() -> AiEngineSnapshot:
    return AiEngineSnapshot(
        modules=dict(RECOMMENDED_MODULES),
        thresholds=dict(RECOMMENDED_THRESHOLDS),
        source="recommended",
        updated_at=None,
    )


def _clamp_threshold(key: str, raw: Any) -> float:
    fallback = RECOMMENDED_THRESHOLDS[key]
    try:
        if key in _INT_KEYS:
            value = int(raw)
            lo, hi = _INT_RANGES[key]
            if value < lo or value > hi:
                return float(fallback)
            return float(value)
        value_f = float(raw)
        lo, hi = _FLOAT_RANGES[key]
        if value_f < lo or value_f > hi:
            return float(fallback)
        return value_f
    except (TypeError, ValueError):
        return float(fallback)


def snapshot_from_row(row: Any) -> AiEngineSnapshot:
    modules = dict(RECOMMENDED_MODULES)
    for key, column in _MODULE_COLUMNS.items():
        if hasattr(row, column):
            modules[key] = bool(getattr(row, column))

    thresholds = dict(RECOMMENDED_THRESHOLDS)
    for key, column in _THRESHOLD_COLUMNS.items():
        if hasattr(row, column):
            thresholds[key] = _clamp_threshold(key, getattr(row, column))

    updated = getattr(row, "updated_at", None)
    updated_at = updated.isoformat() if isinstance(updated, datetime) else None
    return AiEngineSnapshot(
        modules=modules,
        thresholds=thresholds,
        source="platform",
        updated_at=updated_at,
    )


def invalidate_ai_engine_cache() -> None:
    global _cached_snapshot, _cached_at
    with _cache_lock:
        _cached_snapshot = None
        _cached_at = 0.0


def _load_snapshot(db: Session) -> AiEngineSnapshot:
    row = get_or_create_platform_settings(db)
    return snapshot_from_row(row)


def get_ai_engine_snapshot(db: Optional[Session] = None) -> AiEngineSnapshot:
    """Return the cached platform snapshot, refreshing from the database at most every 5 seconds."""
    global _cached_snapshot, _cached_at
    now = time.monotonic()
    with _cache_lock:
        if _cached_snapshot is not None and (now - _cached_at) < CACHE_TTL_SECONDS:
            return _cached_snapshot

    own_session = False
    session = db
    try:
        if session is None:
            session = SessionLocal()
            own_session = True
        snapshot = _load_snapshot(session)
    except Exception as exc:
        logger.warning("AI engine config fell back to recommended values: %s", exc)
        snapshot = recommended_snapshot()
    finally:
        if own_session and session is not None:
            session.close()

    with _cache_lock:
        _cached_snapshot = snapshot
        _cached_at = time.monotonic()
    return snapshot


def dev_simulation_allowed(snapshot: AiEngineSnapshot) -> bool:
    """Database flag applies only while the server itself is a development environment."""
    env = str(getattr(settings, "ENV", "development")).lower()
    if env not in {"development", "dev", "local"}:
        return False
    return bool(snapshot.modules.get("devSimulationEnabled"))


def refresh_detectors(drowsiness: Any, distraction: Any, phone: Any, threat: Any) -> AiEngineSnapshot:
    snapshot = get_ai_engine_snapshot()
    drowsiness.apply_engine_config(snapshot)
    distraction.apply_engine_config(snapshot)
    phone.apply_engine_config(snapshot)
    threat.apply_engine_config(snapshot)
    return snapshot
