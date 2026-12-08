"""
DriveGuard AI — Phase 2 Mobile Backend E2E & Integration Suite (unittest)
Covers all Phase 2 backend additions & fixes:
- Health DB latency probe & mobile config bounds
- Auth lifecycle (register, unified login without role, multi-device refresh,
  consent, data export, forgot/reset/change password, DELETE /account)
- Driver preferences clamping & profile persistence
- Session /stop fix across warning/critical states & idempotent offline batch sync
- Driver acknowledge vs Admin escalate/clear alert triage split
- Store-compliant billing split (Web invoice -> payment proof -> Admin verify -> Pro)
- Push token registration & unregistration
- WebSocket JWT pre-accept auth guards & honest error propagation on corrupt frames
- Millisecond-invariant DrowsinessDetector + independent microsleep escalation
"""
import base64
import hashlib
import os
import unittest
import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from backend.app.ai.drowsiness.detector import DrowsinessDetector
from backend.app.database.connection import SessionLocal
from backend.app.main import app
from backend.app.models.alert import SafetyAlert
from backend.app.models.mobile_extensions import PasswordResetCode
from backend.app.models.session import DrivingSession
from backend.app.models.user import User


class TestMobilePhase2E2E(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.created_user_ids = []

    @classmethod
    def tearDownClass(cls):
        db = SessionLocal()
        try:
            db.query(User).filter(User.email.like("phase2.drv.%@driveguard.ai")).delete(synchronize_session=False)
            db.commit()
        finally:
            db.close()

    def setUp(self):
        self.suffix = uuid.uuid4().hex[:10]
        self.driver_email = f"phase2.drv.{self.suffix}@driveguard.ai"
        self.password = "Phase2Pass#2026"
        self.admin_email = "ops.admin@driveguard.ai"
        self.admin_password = os.getenv("TEST_ADMIN_PASSWORD", "FleetOpsAdmin2026!")

    def _register_test_driver(self, device_id: str = "dev-ios-1"):
        res = self.client.post(
            "/api/auth/register",
            json={
                "name": f"Phase2 Driver {self.suffix}",
                "email": self.driver_email.upper(),
                "password": self.password,
                "role": "driver",
                "vehicle_id": "TRK-900",
                "device_id": device_id,
                "platform": "ios",
            },
        )
        self.assertIn(res.status_code, (200, 201), res.text)
        body = res.json()
        self.created_user_ids.append(body["user"]["id"])
        return body

    def _login_admin(self):
        res = self.client.post(
            "/api/auth/login",
            json={
                "email": self.admin_email,
                "password": self.admin_password,
                "device_id": "admin-test-1",
                "platform": "web",
            },
        )
        self.assertIn(res.status_code, (200, 201), res.text)
        return res.json()

    def test_01_health_and_mobile_config(self):
        h = self.client.get("/health")
        self.assertEqual(h.status_code, 200, h.text)
        hb = h.json()
        self.assertEqual(hb["status"], "healthy")
        self.assertEqual(hb["database"], "connected")
        self.assertIn("dbLatencyMs", hb)

        cfg = self.client.get("/api/config/mobile")
        self.assertEqual(cfg.status_code, 200, cfg.text)
        cb = cfg.json()
        self.assertIn("fleetPolicyBounds", cb)
        self.assertEqual(cb["fleetPolicyBounds"]["minDrowsyMs"], 700)
        self.assertEqual(cb["fleetPolicyBounds"]["maxDrowsyMs"], 1800)

    def test_02_auth_multi_device_compliance_and_delete(self):
        reg = self._register_test_driver(device_id="phone-a")
        token_a = reg["access_token"]
        refresh_a = reg["refresh_token"]
        self.assertEqual(reg["user"]["email"], self.driver_email)

        # Unified mobile login WITHOUT role + second device_id does not revoke phone-a
        login_b = self.client.post(
            "/api/auth/login",
            json={
                "email": self.driver_email,
                "password": self.password,
                "device_id": "phone-b",
                "platform": "android",
            },
        )
        self.assertEqual(login_b.status_code, 200, login_b.text)
        token_b = login_b.json()["access_token"]

        # Refresh on phone-a still works concurrently
        ref_a = self.client.post(
            "/api/auth/refresh",
            json={"refresh_token": refresh_a, "device_id": "phone-a", "platform": "ios"},
        )
        self.assertEqual(ref_a.status_code, 200, ref_a.text)

        # Consent persistence
        c_res = self.client.post(
            "/api/auth/consent",
            headers={"Authorization": f"Bearer {token_b}"},
            json={
                "policyVersion": "2026.12",
                "consentType": "biometric_camera",
                "accepted": True,
            },
        )
        self.assertEqual(c_res.status_code, 200, c_res.text)

        # Data export
        exp = self.client.get("/api/auth/export-data", headers={"Authorization": f"Bearer {token_b}"})
        self.assertEqual(exp.status_code, 200, exp.text)
        self.assertEqual(exp.json()["account"]["email"], self.driver_email)
        self.assertGreaterEqual(len(exp.json()["consents"]), 1)

        # Forgot + Reset password
        fp = self.client.post("/api/auth/forgot-password", json={"email": self.driver_email})
        self.assertEqual(fp.status_code, 200)
        db = SessionLocal()
        try:
            known_code = "654321"
            db.add(
                PasswordResetCode(
                    email=self.driver_email,
                    code_hash=hashlib.sha256(known_code.encode()).hexdigest(),
                    expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
                )
            )
            db.commit()
        finally:
            db.close()

        new_pw = "ResetPass#2026!"
        rp = self.client.post(
            "/api/auth/reset-password",
            json={"email": self.driver_email, "code": known_code, "new_password": new_pw},
        )
        self.assertEqual(rp.status_code, 200, rp.text)

        re_login = self.client.post(
            "/api/auth/login",
            json={"email": self.driver_email, "password": new_pw, "device_id": "phone-c"},
        )
        self.assertEqual(re_login.status_code, 200, re_login.text)
        token_c = re_login.json()["access_token"]

        # Change password
        cp = self.client.post(
            "/api/auth/change-password",
            headers={"Authorization": f"Bearer {token_c}"},
            json={"current_password": new_pw, "new_password": self.password},
        )
        self.assertEqual(cp.status_code, 200, cp.text)

        # Delete account (GDPR / Apple 5.1.1(v))
        del_res = self.client.request(
            "DELETE",
            "/api/auth/account",
            headers={"Authorization": f"Bearer {token_c}"},
            json={"verification": self.password},
        )
        self.assertEqual(del_res.status_code, 200, del_res.text)

        # Verify user cannot login anymore
        post_del = self.client.post(
            "/api/auth/login",
            json={"email": self.driver_email, "password": self.password},
        )
        self.assertEqual(post_del.status_code, 401)

    def test_03_preferences_clamping_profile_and_push_tokens(self):
        reg = self._register_test_driver()
        tok = reg["access_token"]

        # Put out-of-bounds thresholds and confirm clamping to FleetPolicyBounds
        put_res = self.client.put(
            "/api/driver/preferences",
            headers={"Authorization": f"Bearer {tok}"},
            json={
                "preset": "custom",
                "thresholds": {
                    "drowsyMs": 200,       # below 700 -> clamped to 700
                    "microsleepMs": 9999,  # above 2600 -> clamped to 2600
                    "distractionMs": 850,
                    "faceAbsentMs": 2500,
                    "earThreshold": 0.19,
                    "yawDegrees": 24,
                    "pitchDownDegrees": -18,
                },
                "voicePromptsEnabled": True,
                "chimeVolume": 1.5,        # clamped to 1.0
                "hapticsEnabled": False,
                "autoNightMode": True,
                "optInMileage": True,
            },
        )
        self.assertEqual(put_res.status_code, 200, put_res.text)
        saved = put_res.json()
        self.assertEqual(saved["thresholds"]["drowsyMs"], 700)
        self.assertEqual(saved["thresholds"]["microsleepMs"], 2600)
        self.assertEqual(saved["chimeVolume"], 1.0)
        self.assertTrue(saved["optInMileage"])

        # Patch profile with phone & vehicle
        prof = self.client.patch(
            "/api/driver/profile",
            headers={"Authorization": f"Bearer {tok}"},
            json={"name": "Updated Driver", "phone": "+1-555-7777", "vehicle_id": "TRK-777"},
        )
        self.assertEqual(prof.status_code, 200, prof.text)
        self.assertEqual(prof.json()["phone"], "+1-555-7777")
        self.assertEqual(prof.json()["vehicle_id"], "TRK-777")

        # Push token register & unregister
        push_tok = f"ExponentPushToken[{self.suffix}]"
        p_reg = self.client.post(
            "/api/devices/push-token",
            headers={"Authorization": f"Bearer {tok}"},
            json={"token": push_tok, "platform": "ios"},
        )
        self.assertEqual(p_reg.status_code, 200)
        p_del = self.client.request(
            "DELETE",
            "/api/devices/push-token",
            headers={"Authorization": f"Bearer {tok}"},
            json={"token": push_tok, "platform": "ios"},
        )
        self.assertEqual(p_del.status_code, 200)

        self.client.request(
            "DELETE",
            "/api/auth/account",
            headers={"Authorization": f"Bearer {tok}"},
            json={},
        )

    def test_04_stop_warning_trip_batch_sync_idempotency_and_triage(self):
        reg = self._register_test_driver()
        drv_tok = reg["access_token"]
        drv_id = reg["user"]["id"]
        adm_tok = self._login_admin()["access_token"]

        # Start session & simulate warning state -> /stop MUST succeed (P0 fix)
        st = self.client.post(
            "/api/sessions/start",
            headers={"Authorization": f"Bearer {drv_tok}"},
            json={"vehicle": "TRK-STOP-FIX"},
        )
        self.assertEqual(st.status_code, 200, st.text)
        sid = st.json()["sessionId"]

        db = SessionLocal()
        try:
            ses = db.query(DrivingSession).filter(DrivingSession.id == sid).first()
            ses.status = "warning"
            ses.safety_state = "warning"
            db.commit()
        finally:
            db.close()

        stop_res = self.client.post(
            f"/api/sessions/{sid}/stop",
            headers={"Authorization": f"Bearer {drv_tok}"},
        )
        self.assertEqual(stop_res.status_code, 200, stop_res.text)
        self.assertEqual(stop_res.json()["lifecycleState"], "completed")

        # Offline idempotent batch sync (ADR-0002)
        trip_uuid = f"trip-offline-{self.suffix}"
        alert_uuid = f"alert-offline-{self.suffix}"
        batch_payload = {
            "trip": {
                "id": trip_uuid,
                "clientUuid": trip_uuid,
                "vehicle": "TRK-OFFLINE-1",
                "startTime": datetime.now(timezone.utc).isoformat(),
                "endTime": datetime.now(timezone.utc).isoformat(),
                "durationMinutes": 12,
                "lifecycleState": "completed",
                "safetyState": "warning",
                "safetyScore": 74,
                "mileage": 9.5,
            },
            "telemetry": [
                {
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "safetyScore": 74,
                    "ear": 0.16,
                    "yaw": 12.0,
                    "pitch": -5.0,
                    "faceDetected": True,
                }
            ],
            "alerts": [
                {
                    "id": alert_uuid,
                    "clientUuid": alert_uuid,
                    "category": "drowsiness",
                    "title": "DROWSINESS DETECTED",
                    "description": "Offline edge drowsiness event",
                    "severity": "high",
                    "confidence": 0.94,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "metadata": {"ear": 0.16},
                }
            ],
        }
        b1 = self.client.post(
            f"/api/sessions/{trip_uuid}/events/batch",
            headers={"Authorization": f"Bearer {drv_tok}"},
            json=batch_payload,
        )
        self.assertEqual(b1.status_code, 200, b1.text)
        b2 = self.client.post(
            f"/api/sessions/{trip_uuid}/events/batch",
            headers={"Authorization": f"Bearer {drv_tok}"},
            json=batch_payload,
        )
        self.assertEqual(b2.status_code, 200, b2.text)

        # Free trips used incremented only once despite duplicate batch
        bill = self.client.get("/api/billing/status", headers={"Authorization": f"Bearer {drv_tok}"})
        self.assertEqual(bill.status_code, 200)
        self.assertEqual(bill.json()["freeTripsUsed"], 1)

        # Driver acknowledges -> adminTriageStatus stays pending
        drv_ack = self.client.patch(
            f"/api/alerts/{alert_uuid}/acknowledge",
            headers={"Authorization": f"Bearer {drv_tok}"},
            json={},
        )
        self.assertEqual(drv_ack.status_code, 200, drv_ack.text)
        self.assertIsNotNone(drv_ack.json()["driverAcknowledgedAt"])
        self.assertEqual(drv_ack.json()["adminTriageStatus"], "pending")

        # Admin escalates -> adminTriageStatus == escalated
        adm_esc = self.client.patch(
            f"/api/alerts/{alert_uuid}/escalate",
            headers={"Authorization": f"Bearer {adm_tok}"},
            json={"note": "Dispatch wellness call placed", "triage_status": "escalated"},
        )
        self.assertEqual(adm_esc.status_code, 200, adm_esc.text)
        self.assertEqual(adm_esc.json()["adminTriageStatus"], "escalated")
        self.assertEqual(adm_esc.json()["triageNote"], "Dispatch wellness call placed")

        # Admin clears -> adminTriageStatus == cleared
        adm_clr = self.client.patch(
            f"/api/alerts/{alert_uuid}/acknowledge",
            headers={"Authorization": f"Bearer {adm_tok}"},
            json={"note": "Verified safe stop", "triage_status": "cleared"},
        )
        self.assertEqual(adm_clr.status_code, 200, adm_clr.text)
        self.assertEqual(adm_clr.json()["adminTriageStatus"], "cleared")

        # Cleanup
        self.client.request(
            "DELETE",
            "/api/auth/account",
            headers={"Authorization": f"Bearer {drv_tok}"},
            json={},
        )

    def test_05_web_invoice_verify_unlocks_mobile_pro_entitlement(self):
        reg = self._register_test_driver()
        drv_tok = reg["access_token"]
        adm_tok = self._login_admin()["access_token"]

        ent_before = self.client.get("/api/billing/status", headers={"Authorization": f"Bearer {drv_tok}"})
        self.assertEqual(ent_before.status_code, 200)
        self.assertEqual(ent_before.json()["tier"], "free")

        inv_res = self.client.post(
            "/api/billing/invoices",
            headers={"Authorization": f"Bearer {drv_tok}"},
            json={"plan_code": "fleet_pro_monthly", "amount": 49.0, "currency": "USD"},
        )
        self.assertEqual(inv_res.status_code, 201, inv_res.text)
        inv_id = inv_res.json()["id"]
        self.assertEqual(inv_res.json()["status"], "draft")

        proof_res = self.client.post(
            f"/api/billing/invoices/{inv_id}/proof",
            headers={"Authorization": f"Bearer {drv_tok}"},
            json={"transaction_reference": f"BANK-REF-{self.suffix}"},
        )
        self.assertEqual(proof_res.status_code, 200, proof_res.text)
        self.assertEqual(proof_res.json()["status"], "submitted")

        verify_res = self.client.patch(
            f"/api/admin/billing/invoices/{inv_id}/verify",
            headers={"Authorization": f"Bearer {adm_tok}"},
            json={"approved": True},
        )
        self.assertEqual(verify_res.status_code, 200, verify_res.text)
        self.assertEqual(verify_res.json()["status"], "verified")

        ent_after = self.client.get("/api/billing/status", headers={"Authorization": f"Bearer {drv_tok}"})
        self.assertEqual(ent_after.status_code, 200)
        self.assertEqual(ent_after.json()["tier"], "pro")

        self.client.request(
            "DELETE",
            "/api/auth/account",
            headers={"Authorization": f"Bearer {drv_tok}"},
            json={},
        )

    def test_06_websocket_auth_guards_corrupt_frames_and_ms_escalation(self):
        reg = self._register_test_driver()
        drv_tok = reg["access_token"]
        drv_id = reg["user"]["id"]

        st = self.client.post(
            "/api/sessions/start",
            headers={"Authorization": f"Bearer {drv_tok}"},
            json={"vehicle": "TRK-WS-1"},
        )
        sid = st.json()["sessionId"]

        # Unauthenticated WebSockets must fail handshake
        with self.assertRaises(Exception):
            with self.client.websocket_connect(f"/ws/monitor/{sid}"):
                pass
        with self.assertRaises(Exception):
            with self.client.websocket_connect(f"/ws/dashboard/driver/{drv_id}"):
                pass
        with self.assertRaises(Exception):
            with self.client.websocket_connect("/ws/dashboard/admin"):
                pass

        # Driver JWT must be rejected on Admin WS
        with self.assertRaises(Exception):
            with self.client.websocket_connect(f"/ws/dashboard/admin?token={drv_tok}"):
                pass

        # Authenticated monitor WS succeeds, answers ping, and surfaces invalid frame error honestly
        with self.client.websocket_connect(f"/ws/monitor/{sid}?token={drv_tok}") as ws:
            ws.send_json({"command": "ping"})
            self.assertEqual(ws.receive_json().get("type"), "pong")

            bad_bytes = base64.b64encode(b"not-a-valid-jpeg").decode("utf-8")
            ws.send_json({"frame": bad_bytes})
            metrics = ws.receive_json()
            self.assertEqual(metrics.get("safetyState"), "error")
            self.assertEqual(metrics.get("error"), "invalid_frame_bytes")
            self.assertFalse(metrics.get("faceDetected"))

        # DrowsinessDetector millisecond threshold & independent microsleep escalation
        det = DrowsinessDetector()
        for t in range(15):
            det.evaluate(0.29, 0.18, now_ms=float(t * 100))
        _, drowsy1, sev1, new1 = det.evaluate(0.11, 0.18, now_ms=2000.0)
        self.assertFalse(drowsy1)
        _, drowsy2, sev2, new2 = det.evaluate(0.11, 0.18, now_ms=3150.0)  # elapsed 1150ms across 2 frames!
        self.assertTrue(drowsy2)
        self.assertEqual(sev2, "high")
        self.assertTrue(new2)
        _, ms3, sev3, new3 = det.evaluate(0.11, 0.18, now_ms=3850.0)  # elapsed 1850ms -> critical escalation!
        self.assertTrue(ms3)
        self.assertEqual(sev3, "critical")
        self.assertTrue(new3)

        self.client.request(
            "DELETE",
            "/api/auth/account",
            headers={"Authorization": f"Bearer {drv_tok}"},
            json={},
        )


if __name__ == "__main__":
    unittest.main()
