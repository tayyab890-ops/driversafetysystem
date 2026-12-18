"""
DriveGuard AI — Phone Object Detection (YOLOv8n COCO cell phone)
Real phone-box detection separate from MediaPipe head-pose distraction.
"""
from __future__ import annotations

import logging
import os
import time
from typing import Any, Dict, Optional, Tuple

import numpy as np

from backend.app.ai.engine_config import AiEngineSnapshot, recommended_snapshot

logger = logging.getLogger("PhoneDetection")

# COCO class id for "cell phone"
COCO_CELL_PHONE_ID = 67

_RECOMMENDED = recommended_snapshot().thresholds
DEFAULT_CONFIDENCE = float(_RECOMMENDED["phoneConfidence"])
DEFAULT_MIN_VISIBLE_MS = float(_RECOMMENDED["phoneMinVisibleMs"])
DEFAULT_COOLDOWN_S = float(_RECOMMENDED["phoneCooldownSeconds"])


def _clear_payload(
    *,
    available: bool,
    model_info: str,
    reason: str = "CLEAR",
) -> Dict[str, Any]:
    return {
        "detected": False,
        "status": "CLEAR",
        "confidence": 0.0,
        "boundingBox": None,
        "durationMs": 0.0,
        "combinedWithHeadDown": False,
        "severity": "low",
        "available": available,
        "is_new_alert": False,
        "modelInfo": model_info,
        "reason": reason,
    }


class PhoneDetector:
    """
    YOLOv8n cell-phone detector with temporal persistence and region labels:
    ON_CALL | TEXTING | PHONE_DETECTED
    Head-down alone never triggers a phone alert (weak assist only).
    """

    def __init__(
        self,
        model_dir: str = "backend/pretrained_models",
        confidence: float = DEFAULT_CONFIDENCE,
        min_visible_ms: float = DEFAULT_MIN_VISIBLE_MS,
    ):
        self.model = None
        self.available = False
        self.model_name = "None"
        self.model_dir = model_dir
        self.confidence_threshold = confidence
        self.min_visible_ms = min_visible_ms

        self._visible_started_ms: Optional[float] = None
        self._last_box: Optional[Dict[str, float]] = None
        self._last_conf: float = 0.0
        self._last_label: str = "CLEAR"
        self._alert_active: bool = False
        self._new_alert_fired: bool = False
        self._last_alert_time: float = 0.0
        self.cooldown_seconds = DEFAULT_COOLDOWN_S

        self._initialize_model()

    def apply_engine_config(self, snapshot: AiEngineSnapshot) -> None:
        self.confidence_threshold = float(snapshot.thresholds["phoneConfidence"])
        self.min_visible_ms = float(snapshot.thresholds["phoneMinVisibleMs"])
        self.cooldown_seconds = float(snapshot.thresholds["phoneCooldownSeconds"])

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
                "ultralytics not installed in this Python env — phone detection unavailable. "
                "Install into backend venv: backend\\venv\\Scripts\\python -m pip install ultralytics"
            )
            return

        local_candidates = [
            os.path.join(self.model_dir, "yolov8n.pt"),
            os.path.join(self.model_dir, "phone_yolov8n.pt"),
            "backend/pretrained_models/yolov8n.pt",
            "pretrained_models/yolov8n.pt",
            "yolov8n.pt",
        ]
        weights = next((p for p in local_candidates if os.path.isfile(p)), "yolov8n.pt")

        try:
            self.model = YOLO(weights)
            self.available = True
            self.model_name = os.path.basename(weights) if os.path.isfile(weights) else "yolov8n.pt"
            logger.info(f"Phone detector loaded: {self.model_name} (COCO cell phone class)")
        except Exception as e:
            logger.warning(f"Failed to load YOLOv8n for phone detection: {e}")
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
            img = cv.imdecode(nparr, cv.IMREAD_COLOR)
            return img

        return None

    @staticmethod
    def _classify_region(
        box: Dict[str, float],
        frame_w: int,
        frame_h: int,
        face_bbox: Optional[Dict[str, float]] = None,
    ) -> str:
        """Map phone box location to ON_CALL / TEXTING / PHONE_DETECTED."""
        cx = box["x"] + box["width"] / 2.0
        cy = box["y"] + box["height"] / 2.0
        rel_y = cy / max(1.0, float(frame_h))

        if face_bbox:
            fx, fy = face_bbox["x"], face_bbox["y"]
            fw, fh = face_bbox["width"], face_bbox["height"]
            # Expand face region sideways/up for ear / cheek phone use
            ear_pad_x = fw * 0.55
            ear_pad_y = fh * 0.25
            near_face = (
                (fx - ear_pad_x) <= cx <= (fx + fw + ear_pad_x)
                and (fy - ear_pad_y) <= cy <= (fy + fh * 0.85)
            )
            if near_face and rel_y < 0.72:
                return "ON_CALL"

        if rel_y >= 0.55:
            return "TEXTING"

        return "PHONE_DETECTED"

    def _best_phone_box(self, results, frame_h: int, frame_w: int) -> Tuple[Optional[Dict[str, float]], float]:
        best_box = None
        best_conf = 0.0
        if not results:
            return None, 0.0

        result = results[0]
        boxes = getattr(result, "boxes", None)
        if boxes is None or len(boxes) == 0:
            return None, 0.0

        for box in boxes:
            cls_id = int(box.cls[0].item()) if box.cls is not None else -1
            if cls_id != COCO_CELL_PHONE_ID:
                continue
            conf = float(box.conf[0].item()) if box.conf is not None else 0.0
            if conf < self.confidence_threshold:
                continue
            if conf <= best_conf:
                continue
            xyxy = box.xyxy[0].tolist()
            x1, y1, x2, y2 = xyxy
            best_conf = conf
            best_box = {
                "x": float(max(0.0, x1)),
                "y": float(max(0.0, y1)),
                "width": float(max(1.0, x2 - x1)),
                "height": float(max(1.0, y2 - y1)),
            }

        return best_box, best_conf

    def analyze_frame(
        self,
        frame_input,
        face_bbox: Optional[Dict[str, float]] = None,
        head_down: bool = False,
        now_ms: Optional[float] = None,
    ) -> Dict[str, Any]:
        """
        Run phone detection on a JPEG byte buffer or BGR ndarray.
        Head-down alone never sets detected=True.
        """
        if self.available:
            model_info = self.model_name
        elif self.model_name == "ultralytics_missing":
            model_info = (
                "ultralytics missing in backend venv. "
                "Run: backend\\venv\\Scripts\\python -m pip install ultralytics"
            )
        else:
            model_info = "YOLOv8n unavailable — place yolov8n.pt in backend/pretrained_models/"
        if not self.available or self.model is None:
            return _clear_payload(available=False, model_info=model_info, reason="model_unavailable")

        img = self._decode_frame(frame_input)
        if img is None:
            return _clear_payload(available=True, model_info=model_info, reason="decode_failed")

        current_ms = now_ms if now_ms is not None else (time.monotonic() * 1000.0)
        frame_h, frame_w = img.shape[:2]

        try:
            # imgsz=320 keeps cabin FPS usable alongside MediaPipe
            results = self.model.predict(
                source=img,
                conf=self.confidence_threshold,
                classes=[COCO_CELL_PHONE_ID],
                imgsz=320,
                verbose=False,
            )
        except Exception as e:
            logger.warning(f"Phone YOLO inference failed: {e}")
            return _clear_payload(available=True, model_info=model_info, reason="inference_error")

        box, conf = self._best_phone_box(results, frame_h, frame_w)

        if box is None:
            was_active = self._alert_active
            self._visible_started_ms = None
            self._last_box = None
            self._last_conf = 0.0
            self._last_label = "CLEAR"
            self._alert_active = False
            self._new_alert_fired = False
            self._last_alert_time = 0.0
            payload = _clear_payload(available=True, model_info=model_info)
            payload["combinedWithHeadDown"] = bool(head_down)
            if was_active:
                payload["cleared"] = True
            return payload

        if self._visible_started_ms is None:
            self._visible_started_ms = current_ms

        duration_ms = max(0.0, current_ms - self._visible_started_ms)
        label = self._classify_region(box, frame_w, frame_h, face_bbox)
        self._last_box = box
        self._last_conf = conf
        self._last_label = label

        if duration_ms < self.min_visible_ms:
            return {
                "detected": False,
                "status": "CLEAR",
                "confidence": conf,
                "boundingBox": box,
                "durationMs": duration_ms,
                "combinedWithHeadDown": bool(head_down),
                "severity": "low",
                "available": True,
                "is_new_alert": False,
                "modelInfo": model_info,
                "reason": "pending_temporal",
                "pendingStatus": label,
            }

        severity = "high" if label in ("ON_CALL", "TEXTING") else "medium"
        self._alert_active = True

        is_new_alert = False
        now = time.time()
        if not self._new_alert_fired and (now - self._last_alert_time) >= self.cooldown_seconds:
            is_new_alert = True
            self._new_alert_fired = True
            self._last_alert_time = now
            logger.warning(
                f"[PhoneDetector] NEW ALERT: {label} conf={conf:.2f} "
                f"duration_ms={duration_ms:.0f} head_down={head_down}"
            )

        return {
            "detected": True,
            "status": label,
            "confidence": conf,
            "boundingBox": box,
            "durationMs": duration_ms,
            "combinedWithHeadDown": bool(head_down),
            "severity": severity,
            "available": True,
            "is_new_alert": is_new_alert,
            "modelInfo": model_info,
            "reason": "phone_box",
        }

    def reset(self) -> None:
        self._visible_started_ms = None
        self._last_box = None
        self._last_conf = 0.0
        self._last_label = "CLEAR"
        self._alert_active = False
        self._new_alert_fired = False
        self._last_alert_time = 0.0
