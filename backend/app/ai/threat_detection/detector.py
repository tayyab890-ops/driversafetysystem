"""
DriveGuard AI — Threat / Weapon Detection Pipeline
Real Ultralytics YOLO inference only. No simulated / fabricated detections.
"""
from __future__ import annotations

import logging
import os
import time
from typing import Any, Dict, Optional, Set, Tuple

import numpy as np

from backend.app.ai.engine_config import AiEngineSnapshot, recommended_snapshot

logger = logging.getLogger("ThreatDetection")

_RECOMMENDED = recommended_snapshot().thresholds
DEFAULT_CONFIDENCE = float(_RECOMMENDED["weaponConfidence"])
DEFAULT_MIN_VISIBLE_MS = 900.0
DEFAULT_COOLDOWN_S = 8.0

# Prefer explicit weapon weight filenames; never pick phone/COCO yolov8n.pt by accident
WEAPON_WEIGHT_CANDIDATES = (
    "weapon_yolov8n.pt",
    "threat_yolov8n.pt",
    "weapon_best.pt",
    "best_weapon.pt",
)

THREAT_CLASS_TOKENS = (
    "gun",
    "handgun",
    "pistol",
    "rifle",
    "firearm",
    "weapon",
    "knife",
    "blade",
    "dagger",
    "grenade",
    "explosive",
    "explosion",
)


def _cabin_clear(*, available: bool, model_info: str, reason: str = "clear") -> Dict[str, Any]:
    return {
        "detected": False,
        "objectClass": None,
        "confidence": 0.0,
        "requiresVerification": True,
        "boundingBox": None,
        "status": "CABIN CLEAR",
        "severity": "low",
        "available": available,
        "isSimulation": False,
        "is_new_alert": False,
        "modelInfo": model_info,
        "durationMs": 0.0,
        "reason": reason,
    }


def _is_threat_class(name: str) -> bool:
    n = (name or "").strip().lower()
    if not n:
        return False
    return any(tok in n for tok in THREAT_CLASS_TOKENS)


class ThreatDetector:
    """
    Loads a dedicated weapon YOLO checkpoint and runs real inference.
    Simulation paths are intentionally removed — unavailable means unavailable.
    """

    def __init__(
        self,
        model_dir: str = "backend/pretrained_models",
        confidence: float = DEFAULT_CONFIDENCE,
        min_visible_ms: float = DEFAULT_MIN_VISIBLE_MS,
        min_frames: int = 8,
    ):
        self.model = None
        self.available = False
        self.model_name = "None"
        self.model_path: Optional[str] = None
        self.model_dir = model_dir
        self.confidence_threshold = confidence
        self.min_visible_ms = min_visible_ms
        self.min_frames = max(1, int(min_frames))
        self.supported_classes: list[str] = []
        self.class_names: Dict[int, str] = {}

        self._visible_started_ms: Optional[float] = None
        self._consec_hits: int = 0
        self._last_box: Optional[Dict[str, float]] = None
        self._last_conf: float = 0.0
        self._last_class: Optional[str] = None
        self._alert_active: bool = False
        self._new_alert_fired: bool = False
        self._last_alert_time: float = 0.0
        self.cooldown_seconds = DEFAULT_COOLDOWN_S

        self._initialize_model()

    def apply_engine_config(self, snapshot: AiEngineSnapshot) -> None:
        self.confidence_threshold = float(snapshot.thresholds["weaponConfidence"])
        self.min_frames = max(1, int(snapshot.thresholds["weaponMinFrames"]))

    def _resolve_weight_path(self) -> Optional[str]:
        search_dirs = [
            self.model_dir,
            "backend/pretrained_models",
            "pretrained_models",
            os.path.join(self.model_dir, "weights"),
            "backend/pretrained_models/weights",
            "backend/pretrained_models/Subh775/Threat-Detection-YOLOv8n/weights",
        ]
        # Deduplicate while preserving order
        seen: Set[str] = set()
        dirs: list[str] = []
        for d in search_dirs:
            nd = os.path.normpath(d)
            if nd not in seen:
                seen.add(nd)
                dirs.append(d)

        for d in dirs:
            if not os.path.isdir(d):
                continue
            for name in WEAPON_WEIGHT_CANDIDATES:
                path = os.path.join(d, name)
                if os.path.isfile(path):
                    return path

        # HF download layout: .../weights/best.pt under Threat-Detection folder
        for d in dirs:
            if not os.path.isdir(d):
                continue
            best = os.path.join(d, "best.pt")
            parent = os.path.basename(os.path.normpath(d)).lower()
            if os.path.isfile(best) and ("weapon" in parent or "threat" in parent or parent == "weights"):
                # Avoid mistaking unrelated best.pt; require parent hint or sibling names
                return best

        # Explicit HF nested path after hf_hub_download(local_dir=...)
        nested = os.path.join(
            self.model_dir,
            "weights",
            "best.pt",
        )
        if os.path.isfile(nested):
            # Only accept if a marker sidecar or we renamed — still OK if user put weapon best.pt here
            # Prefer if yolov8n.pt is sibling (phone) AND this is weights/best from threat model
            return nested

        return None

    def _initialize_model(self) -> None:
        if not os.path.exists(self.model_dir):
            try:
                os.makedirs(self.model_dir, exist_ok=True)
            except Exception:
                pass

        try:
            from ultralytics import YOLO  # type: ignore
        except ImportError:
            self.model_name = "ultralytics_missing"
            logger.warning(
                "ultralytics not installed in this Python env — weapon detection unavailable. "
                "Install into backend venv: backend\\venv\\Scripts\\python -m pip install ultralytics"
            )
            return

        weights = self._resolve_weight_path()
        if not weights:
            logger.info(
                "No dedicated weapon YOLO weights found. Place weapon_yolov8n.pt "
                "(or Threat-Detection best.pt) in backend/pretrained_models/. "
                "Reporting available=false — no simulation fallback."
            )
            return

        # Never treat COCO yolov8n.pt as a weapon model
        base = os.path.basename(weights).lower()
        if base in ("yolov8n.pt", "yolov8s.pt", "yolov11n.pt") and "weapon" not in weights.lower():
            logger.warning(
                f"Refusing to use general COCO weights as weapon model: {weights}. "
                "Drop a dedicated gun/knife checkpoint named weapon_yolov8n.pt."
            )
            return

        try:
            self.model = YOLO(weights)
            names = getattr(self.model, "names", None) or {}
            if isinstance(names, dict):
                self.class_names = {int(k): str(v) for k, v in names.items()}
            else:
                self.class_names = {i: str(n) for i, n in enumerate(names)}
            self.supported_classes = [n for n in self.class_names.values() if _is_threat_class(n)]
            if not self.supported_classes:
                # Still allow all model classes but log honesty
                self.supported_classes = list(self.class_names.values())
                logger.warning(
                    f"Weapon model loaded but class names look unusual: {self.class_names}. "
                    "Will still score detections against threat token list."
                )

            self.available = True
            self.model_path = weights
            self.model_name = os.path.basename(weights)
            logger.info(
                f"Weapon detector loaded: {self.model_name} "
                f"classes={self.class_names} threat_focus={self.supported_classes}"
            )
        except Exception as e:
            logger.warning(f"Failed to load weapon YOLO model from {weights}: {e}")
            self.model = None
            self.available = False

    def _decode_frame(self, frame_input) -> Optional[np.ndarray]:
        try:
            import cv2 as cv
        except ImportError:
            return None

        if isinstance(frame_input, np.ndarray):
            return frame_input

        if isinstance(frame_input, (bytes, bytearray)):
            nparr = np.frombuffer(frame_input, np.uint8)
            return cv.imdecode(nparr, cv.IMREAD_COLOR)

        return None

    def _best_threat(
        self, results, frame_h: int, frame_w: int
    ) -> Tuple[Optional[Dict[str, float]], float, Optional[str]]:
        best_box = None
        best_conf = 0.0
        best_cls: Optional[str] = None
        if not results:
            return None, 0.0, None

        result = results[0]
        boxes = getattr(result, "boxes", None)
        if boxes is None or len(boxes) == 0:
            return None, 0.0, None

        for box in boxes:
            cls_id = int(box.cls[0].item()) if box.cls is not None else -1
            name = self.class_names.get(cls_id, str(cls_id))
            if not _is_threat_class(name):
                continue
            conf = float(box.conf[0].item()) if box.conf is not None else 0.0
            if conf < self.confidence_threshold:
                continue
            if conf <= best_conf:
                continue
            xyxy = box.xyxy[0].tolist()
            x1, y1, x2, y2 = xyxy
            best_conf = conf
            best_cls = name
            best_box = {
                "x": float(max(0.0, x1)),
                "y": float(max(0.0, y1)),
                "width": float(max(1.0, x2 - x1)),
                "height": float(max(1.0, y2 - y1)),
            }

        return best_box, best_conf, best_cls

    def analyze_frame(
        self,
        frame_input,
        simulate_scenario: Optional[str] = None,
        now_ms: Optional[float] = None,
    ) -> Dict[str, Any]:
        """
        Run real weapon detection. `simulate_scenario` is ignored (kept only for call-site compat).
        """
        if simulate_scenario and simulate_scenario not in ("normal", "", None):
            logger.info(
                f"Ignoring simulate_scenario={simulate_scenario!r} — weapon simulation disabled; "
                "real model inference only."
            )

        if self.available:
            model_info = f"Active: {self.model_name}"
        elif self.model_name == "ultralytics_missing":
            model_info = (
                "ultralytics missing in backend venv. "
                "Run: backend\\venv\\Scripts\\python -m pip install ultralytics"
            )
        else:
            model_info = (
                "Weapon YOLO weights not loaded. Place weapon_yolov8n.pt in backend/pretrained_models/."
            )

        if not self.available or self.model is None:
            return _cabin_clear(available=False, model_info=model_info, reason="model_unavailable")

        img = self._decode_frame(frame_input)
        if img is None:
            return _cabin_clear(available=True, model_info=model_info, reason="decode_failed")

        current_ms = now_ms if now_ms is not None else (time.monotonic() * 1000.0)

        try:
            results = self.model.predict(
                source=img,
                conf=self.confidence_threshold,
                imgsz=640,
                verbose=False,
            )
        except Exception as e:
            logger.warning(f"Weapon YOLO inference failed: {e}")
            return _cabin_clear(available=True, model_info=model_info, reason="inference_error")

        frame_h, frame_w = img.shape[:2]
        box, conf, cls_name = self._best_threat(results, frame_h, frame_w)

        if box is None:
            was_active = self._alert_active
            self._visible_started_ms = None
            self._consec_hits = 0
            self._last_box = None
            self._last_conf = 0.0
            self._last_class = None
            self._alert_active = False
            self._new_alert_fired = False
            self._last_alert_time = 0.0
            payload = _cabin_clear(available=True, model_info=model_info, reason="no_threat")
            if was_active:
                payload["cleared"] = True
            return payload

        self._consec_hits += 1
        if self._visible_started_ms is None:
            self._visible_started_ms = current_ms
        duration_ms = max(0.0, current_ms - self._visible_started_ms)
        self._last_box = box
        self._last_conf = conf
        self._last_class = cls_name

        temporal_ok = duration_ms >= self.min_visible_ms or self._consec_hits >= self.min_frames
        if not temporal_ok:
            return {
                "detected": False,
                "objectClass": cls_name,
                "confidence": conf,
                "requiresVerification": True,
                "boundingBox": box,
                "status": "CABIN CLEAR",
                "severity": "low",
                "available": True,
                "isSimulation": False,
                "is_new_alert": False,
                "modelInfo": model_info,
                "durationMs": duration_ms,
                "reason": "pending_temporal",
                "pendingClass": cls_name,
            }

        self._alert_active = True
        is_new_alert = False
        now = time.time()
        if not self._new_alert_fired and (now - self._last_alert_time) >= self.cooldown_seconds:
            is_new_alert = True
            self._new_alert_fired = True
            self._last_alert_time = now
            logger.warning(
                f"[ThreatDetector] NEW ALERT: {cls_name} conf={conf:.2f} "
                f"duration_ms={duration_ms:.0f} frames={self._consec_hits}"
            )

        return {
            "detected": True,
            "objectClass": cls_name,
            "confidence": conf,
            "requiresVerification": True,
            "boundingBox": box,
            "status": "UNCONFIRMED WEAPON CANDIDATE",
            "severity": "critical",
            "available": True,
            "isSimulation": False,
            "is_new_alert": is_new_alert,
            "modelInfo": model_info,
            "durationMs": duration_ms,
            "reason": "weapon_box",
        }

    def reset(self) -> None:
        self._visible_started_ms = None
        self._consec_hits = 0
        self._last_box = None
        self._last_conf = 0.0
        self._last_class = None
        self._alert_active = False
        self._new_alert_fired = False
        self._last_alert_time = 0.0
