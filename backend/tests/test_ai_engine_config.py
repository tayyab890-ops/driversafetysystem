"""Platform AI engine snapshot is the first source for detector thresholds."""
import sys
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from backend.app.ai.distraction.detector import DistractionDetector
from backend.app.ai.drowsiness.detector import DrowsinessDetector
from backend.app.ai.engine_config import (
    dev_simulation_allowed,
    get_ai_engine_snapshot,
    invalidate_ai_engine_cache,
    recommended_snapshot,
    snapshot_from_row,
)
from backend.app.ai.phone_detection.detector import PhoneDetector
from backend.app.ai.threat_detection.detector import ThreatDetector


def _row(**overrides):
    recommended = recommended_snapshot()
    values = {
        "drowsiness_enabled": True,
        "distraction_enabled": True,
        "phone_detection_enabled": True,
        "weapon_detection_enabled": True,
        "accident_detection_enabled": True,
        "dev_simulation_enabled": False,
        "ear_drowsiness_threshold": recommended.thresholds["earDrowsinessThreshold"],
        "ear_consec_frames": recommended.thresholds["earConsecFrames"],
        "mar_yawn_threshold": recommended.thresholds["marYawnThreshold"],
        "head_pitch_downward_threshold": recommended.thresholds["headPitchDownwardThreshold"],
        "head_yaw_offroad_threshold": recommended.thresholds["headYawOffroadThreshold"],
        "phone_confidence": recommended.thresholds["phoneConfidence"],
        "phone_min_visible_ms": recommended.thresholds["phoneMinVisibleMs"],
        "phone_cooldown_seconds": recommended.thresholds["phoneCooldownSeconds"],
        "weapon_confidence": recommended.thresholds["weaponConfidence"],
        "weapon_min_frames": recommended.thresholds["weaponMinFrames"],
        "accident_g_force_threshold": recommended.thresholds["accidentGForceThreshold"],
        "accident_speed_drop_kmh": recommended.thresholds["accidentSpeedDropKmh"],
        "accident_speed_drop_window_s": recommended.thresholds["accidentSpeedDropWindowS"],
        "accident_cooldown_seconds": recommended.thresholds["accidentCooldownSeconds"],
        "updated_at": datetime(2026, 12, 17, tzinfo=timezone.utc),
    }
    values.update(overrides)
    return SimpleNamespace(**values)


def test_platform_row_overrides_recommended_and_clamps_bad_values():
    snap = snapshot_from_row(
        _row(
            drowsiness_enabled=False,
            ear_drowsiness_threshold=0.22,
            head_yaw_offroad_threshold=40,
            phone_confidence=9.9,
        )
    )
    assert snap.source == "platform"
    assert snap.modules["drowsinessEnabled"] is False
    assert snap.thresholds["earDrowsinessThreshold"] == 0.22
    assert snap.thresholds["headYawOffroadThreshold"] == 40
    assert snap.thresholds["phoneConfidence"] == recommended_snapshot().thresholds["phoneConfidence"]
    public = snap.public_dict()
    assert "devSimulationEnabled" not in public["modules"]
    assert public["modules"]["drowsinessEnabled"] is False


def test_detectors_keep_platform_thresholds_through_calibration():
    snap = snapshot_from_row(
        _row(
            ear_drowsiness_threshold=0.21,
            mar_yawn_threshold=0.62,
            head_pitch_downward_threshold=-30,
            head_yaw_offroad_threshold=40,
            phone_confidence=0.8,
            phone_min_visible_ms=1500,
            weapon_confidence=0.77,
            weapon_min_frames=4,
        )
    )
    drowsy = DrowsinessDetector()
    distraction = DistractionDetector()
    phone = PhoneDetector()
    threat = ThreatDetector()
    drowsy.apply_engine_config(snap)
    distraction.apply_engine_config(snap)
    phone.apply_engine_config(snap)
    threat.apply_engine_config(snap)

    for _ in range(20):
        drowsy.evaluate(0.30, 0.10)
    assert drowsy.is_calibrated is True
    assert abs(drowsy.ear_threshold - 0.21) < 0.0001
    assert abs(drowsy.mar_threshold - 0.62) < 0.0001
    assert abs(distraction.pitch_down_threshold - (-30)) < 0.0001
    assert abs(distraction.yaw_deviation_threshold - 40) < 0.0001
    assert abs(phone.confidence_threshold - 0.8) < 0.0001
    assert phone.min_visible_ms == 1500
    assert abs(threat.confidence_threshold - 0.77) < 0.0001
    assert threat.min_frames == 4


def test_database_failure_uses_recommended_snapshot():
    class Down:
        def query(self, *_args, **_kwargs):
            raise RuntimeError("database down")

    invalidate_ai_engine_cache()
    snap = get_ai_engine_snapshot(Down())
    assert snap.source == "recommended"
    assert snap.thresholds["earDrowsinessThreshold"] == 0.180
    invalidate_ai_engine_cache()


def test_dev_simulation_requires_development_and_the_platform_flag():
    from backend.app.core.config import settings

    off = snapshot_from_row(_row(dev_simulation_enabled=False))
    on = snapshot_from_row(_row(dev_simulation_enabled=True))
    previous = settings.ENV
    try:
        settings.ENV = "production"
        assert dev_simulation_allowed(on) is False
        settings.ENV = "development"
        assert dev_simulation_allowed(off) is False
        assert dev_simulation_allowed(on) is True
    finally:
        settings.ENV = previous


if __name__ == "__main__":
    test_platform_row_overrides_recommended_and_clamps_bad_values()
    test_detectors_keep_platform_thresholds_through_calibration()
    test_database_failure_uses_recommended_snapshot()
    test_dev_simulation_requires_development_and_the_platform_flag()
    print("AI engine config tests passed")
