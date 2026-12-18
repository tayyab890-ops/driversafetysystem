"""
DriveGuard AI — Superadmin AI Lab WebSocket
Sessionless live camera test for platform operators configuring models.
Does NOT create driving sessions or persist alerts/telemetry.
"""
from __future__ import annotations

import asyncio
import base64
import json
import logging
from typing import Any, Dict, Optional

from fastapi import WebSocket, WebSocketDisconnect

from backend.app.core.security import decode_access_token
from backend.app.ai.face_detection.processor import FaceMeshProcessor
from backend.app.ai.drowsiness.detector import DrowsinessDetector
from backend.app.ai.distraction.detector import DistractionDetector
from backend.app.ai.phone_detection.detector import PhoneDetector
from backend.app.ai.threat_detection.detector import ThreatDetector
from backend.app.ai.engine_config import refresh_detectors
from backend.app.database.connection import SessionLocal
from backend.app.models.superadmin import SuperAdmin

logger = logging.getLogger("DriveGuardAiLab")


def _empty_phone(available: bool = False, model_info: Optional[str] = None) -> Dict[str, Any]:
    return {
        "detected": False,
        "status": "CLEAR",
        "confidence": 0.0,
        "boundingBox": None,
        "durationMs": 0.0,
        "combinedWithHeadDown": False,
        "severity": "low",
        "available": available,
        "modelInfo": model_info,
    }


async def superadmin_ai_lab_websocket(websocket: WebSocket, token: Optional[str] = None):
    """
    Client sends: {"frame": "<base64 JPEG>"} or {"command": "ping"}
    Server responds with metrics JSON (same shape as monitor, labMode=true).
    Auth: JWT kind=superadmin only.
    """
    if not token:
        await websocket.close(code=4001)
        return

    payload = decode_access_token(token)
    if not payload or not payload.get("sub"):
        await websocket.close(code=4001)
        return
    if payload.get("kind") != "superadmin" and payload.get("role") != "superadmin":
        await websocket.close(code=4003)
        return

    db = SessionLocal()
    try:
        admin = db.query(SuperAdmin).filter(SuperAdmin.id == payload.get("sub")).first()
        if not admin or not admin.is_active:
            await websocket.close(code=4003)
            return
    finally:
        db.close()

    face_processor = FaceMeshProcessor()
    drowsiness_detector = DrowsinessDetector()
    distraction_detector = DistractionDetector()
    phone_detector = PhoneDetector()
    threat_detector = ThreatDetector()
    engine = refresh_detectors(
        drowsiness_detector,
        distraction_detector,
        phone_detector,
        threat_detector,
    )
    modules = engine.modules

    await websocket.accept()
    await websocket.send_json({
        "type": "lab_ready",
        "labMode": True,
        "persistsAlerts": False,
        "modules": engine.public_dict()["modules"],
        "source": engine.source,
        "message": "AI Lab connected. No drive session is created and alerts are not saved. Stop and Start again after saving new thresholds.",
    })

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                continue

            if msg.get("command") == "ping":
                await websocket.send_json({"type": "pong", "labMode": True})
                continue

            frame_data = msg.get("frame")
            if not frame_data:
                continue

            try:
                if "," in frame_data:
                    frame_data = frame_data.split(",", 1)[1]
                img_bytes = base64.b64decode(frame_data)

                face_result = await asyncio.to_thread(face_processor.process_frame, img_bytes)

                if face_result.get("error"):
                    await websocket.send_json({
                        "type": "metrics",
                        "labMode": True,
                        "faceDetected": False,
                        "error": face_result["error"],
                        "safetyScore": 0,
                        "safetyState": "error",
                        "drowsiness": {"status": "PIPELINE ERROR", "ear": 0.0, "eyeState": "open"},
                        "distraction": {"status": "PIPELINE ERROR", "yaw": 0.0, "pitch": 0.0, "headPose": "forward"},
                        "phone": _empty_phone(phone_detector.available),
                        "weapon": {
                            "detected": False,
                            "status": "CABIN CLEAR",
                            "available": threat_detector.available,
                            "isSimulation": False,
                            "requiresVerification": True,
                            "confidence": 0.0,
                            "objectClass": None,
                        },
                    })
                    continue

                phone_res: Dict[str, Any] = _empty_phone(phone_detector.available)
                threat_res: Dict[str, Any] = {
                    "detected": False,
                    "objectClass": None,
                    "confidence": 0.0,
                    "requiresVerification": True,
                    "boundingBox": None,
                    "status": "CABIN CLEAR",
                    "severity": "low",
                    "available": threat_detector.available,
                    "isSimulation": False,
                    "modelInfo": threat_detector.model_name if threat_detector.available else None,
                }

                if face_result.get("face_detected"):
                    ear = face_result["ear"]
                    mar = face_result["mar"]
                    yaw = face_result["yaw"]
                    pitch = face_result["pitch"]
                    roll = face_result["roll"]
                    confidence = face_result.get("confidence", 0.98)

                    drowsy_status, is_drowsy, drowsy_sev, _ = ("ATTENTION NORMAL", False, "low", False)
                    distract_status, is_distracted, distract_sev, _ = ("FOCUSED ON ROAD", False, "low", False)

                    if modules["drowsinessEnabled"]:
                        drowsy_status, is_drowsy, drowsy_sev, _ = drowsiness_detector.evaluate(ear, mar)
                    else:
                        drowsy_status = "MODULE DISABLED"
                    if modules["distractionEnabled"]:
                        distract_status, is_distracted, distract_sev, _ = distraction_detector.evaluate(yaw, pitch)
                    else:
                        distract_status = "MODULE DISABLED"

                    head_down = distract_status in ("LOOKING DOWN", "GLANCING DOWN")
                    if modules["phoneDetectionEnabled"]:
                        phone_res = await asyncio.to_thread(
                            phone_detector.analyze_frame,
                            img_bytes,
                            face_result.get("boundingBox"),
                            head_down,
                        )
                    else:
                        phone_res = {**_empty_phone(phone_detector.available), "status": "MODULE DISABLED"}
                    if modules["weaponDetectionEnabled"]:
                        threat_res = await asyncio.to_thread(threat_detector.analyze_frame, img_bytes)
                    else:
                        threat_res = {**threat_res, "status": "MODULE DISABLED", "detected": False}

                    yaw_dev = yaw - distraction_detector.neutral_yaw
                    pitch_dev = pitch - distraction_detector.neutral_pitch
                    if abs(yaw_dev) > distraction_detector.yaw_deviation_threshold:
                        head_pose = "right" if yaw_dev > 0 else "left"
                    elif pitch_dev < distraction_detector.pitch_down_threshold:
                        head_pose = "down"
                    elif pitch_dev > 15.0:
                        head_pose = "up"
                    else:
                        head_pose = "forward"

                    eff = drowsiness_detector.ear_threshold
                    if ear < eff - 0.035:
                        eye_state = "closed"
                    elif ear < eff:
                        eye_state = "sluggish"
                    else:
                        eye_state = "open"

                    score = 100
                    if is_drowsy:
                        score -= 25 if drowsy_sev == "critical" else 15
                    if is_distracted:
                        score -= 12
                    if phone_res.get("detected"):
                        score -= 15
                    if threat_res.get("detected"):
                        score -= 30
                    score = max(40, min(100, score))
                    if score >= 88:
                        safety_state = "normal"
                    elif score >= 72:
                        safety_state = "caution"
                    elif score >= 55:
                        safety_state = "warning"
                    else:
                        safety_state = "critical"

                    await websocket.send_json({
                        "type": "metrics",
                        "labMode": True,
                        "persistsAlerts": False,
                        "fps": face_result.get("fps", 0),
                        "latencyMs": face_result.get("latency_ms", 0),
                        "faceDetected": True,
                        "faceConfidence": confidence,
                        "safetyScore": score,
                        "safetyState": safety_state,
                        "boundingBox": face_result.get("boundingBox"),
                        "drowsiness": {
                            "eyeState": eye_state,
                            "ear": ear,
                            "yawnDetected": bool(
                                modules["drowsinessEnabled"] and mar > drowsiness_detector.mar_threshold
                            ),
                            "confidence": confidence,
                            "status": drowsy_status,
                            "severity": drowsy_sev,
                            "active": is_drowsy,
                        },
                        "distraction": {
                            "headPose": head_pose,
                            "yaw": yaw,
                            "pitch": pitch,
                            "roll": roll,
                            "confidence": confidence,
                            "status": distract_status,
                            "severity": distract_sev,
                            "active": is_distracted,
                        },
                        "phone": {
                            "detected": phone_res.get("detected", False),
                            "status": phone_res.get("status", "CLEAR"),
                            "confidence": phone_res.get("confidence", 0.0),
                            "boundingBox": phone_res.get("boundingBox"),
                            "durationMs": phone_res.get("durationMs", 0.0),
                            "combinedWithHeadDown": phone_res.get("combinedWithHeadDown", False),
                            "severity": phone_res.get("severity", "low"),
                            "available": phone_detector.available,
                            "modelInfo": phone_res.get("modelInfo") or phone_detector.model_name,
                        },
                        "weapon": {
                            "detected": threat_res.get("detected", False),
                            "objectClass": threat_res.get("objectClass"),
                            "confidence": threat_res.get("confidence", 0.0),
                            "requiresVerification": True,
                            "boundingBox": threat_res.get("boundingBox"),
                            "status": threat_res.get("status", "CABIN CLEAR"),
                            "severity": threat_res.get("severity", "low"),
                            "available": threat_detector.available,
                            "isSimulation": False,
                            "modelInfo": threat_res.get("modelInfo"),
                        },
                    })
                else:
                    if modules["phoneDetectionEnabled"]:
                        phone_res = await asyncio.to_thread(phone_detector.analyze_frame, img_bytes, None, False)
                    else:
                        phone_res = {**_empty_phone(phone_detector.available), "status": "MODULE DISABLED"}
                    if modules["weaponDetectionEnabled"]:
                        threat_res = await asyncio.to_thread(threat_detector.analyze_frame, img_bytes)
                    else:
                        threat_res = {**threat_res, "status": "MODULE DISABLED", "detected": False}

                    await websocket.send_json({
                        "type": "metrics",
                        "labMode": True,
                        "persistsAlerts": False,
                        "fps": face_result.get("fps", 0),
                        "latencyMs": face_result.get("latency_ms", 0),
                        "faceDetected": False,
                        "faceConfidence": 0.0,
                        "safetyScore": 70,
                        "safetyState": "caution",
                        "boundingBox": None,
                        "drowsiness": {
                            "eyeState": "open",
                            "ear": 0.0,
                            "yawnDetected": False,
                            "confidence": 0.0,
                            "status": "SEARCHING FOR FACE",
                            "active": False,
                        },
                        "distraction": {
                            "headPose": "forward",
                            "yaw": 0.0,
                            "pitch": 0.0,
                            "roll": 0.0,
                            "confidence": 0.0,
                            "status": "FACE NOT DETECTED",
                            "active": False,
                        },
                        "phone": {
                            "detected": phone_res.get("detected", False),
                            "status": phone_res.get("status", "CLEAR"),
                            "confidence": phone_res.get("confidence", 0.0),
                            "boundingBox": phone_res.get("boundingBox"),
                            "durationMs": phone_res.get("durationMs", 0.0),
                            "available": phone_detector.available,
                            "modelInfo": phone_res.get("modelInfo") or phone_detector.model_name,
                        },
                        "weapon": {
                            "detected": threat_res.get("detected", False),
                            "objectClass": threat_res.get("objectClass"),
                            "confidence": threat_res.get("confidence", 0.0),
                            "requiresVerification": True,
                            "boundingBox": threat_res.get("boundingBox"),
                            "status": threat_res.get("status", "CABIN CLEAR"),
                            "available": threat_detector.available,
                            "isSimulation": False,
                            "modelInfo": threat_res.get("modelInfo"),
                        },
                    })
            except Exception as e:
                logger.error(f"AI Lab frame error: {e}")
                await websocket.send_json({
                    "type": "metrics",
                    "labMode": True,
                    "faceDetected": False,
                    "error": "frame_processing_exception",
                    "safetyState": "error",
                    "safetyScore": 0,
                })

    except WebSocketDisconnect:
        logger.info("AI Lab WS disconnected")
    except Exception as e:
        logger.error(f"AI Lab WS error: {e}")
