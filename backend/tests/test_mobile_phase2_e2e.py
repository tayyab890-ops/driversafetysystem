"""
DriveGuard AI — Phase 2 Mobile Backend E2E & SaaS Multi-Tenant Integration Suite (unittest)
Covers:
- Health DB latency probe & mobile config bounds
- SaaS Fleet Manager (Admin) sign-up + Organization provisioning + blocking public driver signup
- Personal Driver register-personal (solo org, driver role, no admin fleet list)
- Fleet free seat cap enforcement on enroll
- Admin-enrolled Driver account creation (temporary password, must_change_password, SMTP email status)
- Strict multi-tenant isolation (Fleet Manager B cannot view or mutate Fleet Manager A's drivers/alerts)
- Auth lifecycle (unified login without role, multi-device refresh, consent, data export,
  forgot/reset/change password, DELETE /account)
- Driver preferences clamping & profile persistence
- Session /stop fix across warning/critical states & idempotent offline batch sync (including telemetry dedup)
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
from backend.app.models.mobile_extensions import PasswordResetCode
from backend.app.models.organization import Organization
from backend.app.models.session import DrivingSession
from backend.app.models.user import User


class TestMobilePhase2E2E(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    @classmethod
    def tearDownClass(cls):
        db = SessionLocal()
        try:
            db.query(User).filter(User.email.like("phase2.%@driveguard.ai")).delete(synchronize_session=False)
            db.query(Organization).filter(Organization.name.like("Phase2 Fleet%")).delete(synchronize_session=False)
            db.query(Organization).filter(Organization.name.like("Phase2 Personal%")).delete(synchronize_session=False)
            db.query(Organization).filter(Organization.name.like("%'s Personal")).delete(synchronize_session=False)
            db.commit()
        finally:
            db.close()

    def setUp(self):
        self.suffix = uuid.uuid4().hex[:10]
        self.admin_email = f"phase2.adm.{self.suffix}@driveguard.ai"
        self.driver_email = f"phase2.drv.{self.suffix}@driveguard.ai"
        self.personal_email = f"phase2.per.{self.suffix}@driveguard.ai"
        self.password = "Phase2Pass#2026"

    def _register_fleet_admin(self, suffix: str = None, device_id: str = "adm-dev-1"):
        sfx = suffix or self.suffix
        email = f"phase2.adm.{sfx}@driveguard.ai"
        res = self.client.post(
            "/api/auth/register-fleet",
            json={
                "organization_name": f"Phase2 Fleet {sfx}",
                "name": f"Fleet Manager {sfx}",
                "email": email.upper(),
                "password": self.password,
                "role": "admin",
                "device_id": device_id,
                "platform": "ios",
            },
        )
        self.assertIn(res.status_code, (200, 201), res.text)
        body = res.json()
        self.assertEqual(body["user"]["role"], "admin")
        self.assertEqual(body["user"]["org_type"], "fleet")
        self.assertTrue(body["user"]["is_org_owner"])
        self.assertEqual(body["user"]["plan_tier"], "free")
        self.assertEqual(body["user"]["max_drivers"], 3)
        return body

    def _register_personal_driver(self, suffix: str = None, device_id: str = "per-dev-1"):
        sfx = suffix or self.suffix
        email = f"phase2.per.{sfx}@driveguard.ai"
        res = self.client.post(
            "/api/auth/register-personal",
            json={
                "name": f"Phase2 Personal {sfx}",
                "email": email.upper(),
                "password": self.password,
                "vehicle_id": "PERS-CAR-1",
                "device_id": device_id,
                "platform": "ios",
            },
        )
        self.assertIn(res.status_code, (200, 201), res.text)
        body = res.json()
        self.assertEqual(body["user"]["role"], "driver")
        self.assertEqual(body["user"]["org_type"], "personal")
        self.assertTrue(body["user"]["is_org_owner"])
        self.assertEqual(body["user"]["plan_tier"], "free")
        self.assertEqual(body["user"]["max_drivers"], 1)
        return body

    def _enroll_and_login_driver(self, admin_token: str, device_id: str = "dev-ios-1"):
        enroll = self.client.post(
            "/api/admin/drivers",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={
                "name": f"Phase2 Driver {self.suffix}",
                "email": self.driver_email.upper(),
                "password": self.password,
                "vehicle": "TRK-900",
                "phone": "+1-555-0199",
            },
        )
        self.assertEqual(enroll.status_code, 201, enroll.text)
        enroll_body = enroll.json()
        self.assertEqual(enroll_body["temporaryPassword"], self.password)
        self.assertIn("emailSent", enroll_body)

        login = self.client.post(
            "/api/auth/login",
            json={
                "email": self.driver_email,
                "password": self.password,
                "device_id": device_id,
                "platform": "ios",
            },
        )
        self.assertEqual(login.status_code, 200, login.text)
        return login.json()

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

    def test_02_saas_roles_tenant_isolation_and_auth_lifecycle(self):
        # Public driver self-registration MUST be rejected (403)
        blocked = self.client.post(
            "/api/auth/register",
            json={
                "name": "Unauthorized Self Driver",
                "email": f"phase2.blocked.{self.suffix}@driveguard.ai",
                "password": self.password,
                "role": "driver",
            },
        )
        self.assertEqual(blocked.status_code, 403)

        # Register Fleet Manager A + Fleet Manager B (separate SaaS orgs)
        adm_a = self._register_fleet_admin(suffix=f"a{self.suffix}")
        adm_b = self._register_fleet_admin(suffix=f"b{self.suffix}")
        self.assertEqual(adm_a["user"]["role"], "admin")
        self.assertNotEqual(adm_a["user"]["organization_id"], adm_b["user"]["organization_id"])

        # Personal Driver signup is separate (driver UI only, never fleet admin list)
        personal = self._register_personal_driver(suffix=f"p{self.suffix}")
        self.assertEqual(personal["user"]["role"], "driver")
        personal_billing = self.client.get(
            "/api/billing/status",
            headers={"Authorization": f"Bearer {personal['access_token']}"},
        )
        self.assertEqual(personal_billing.status_code, 200)
        pb = personal_billing.json()
        self.assertEqual(pb["accountMode"], "personal")
        self.assertEqual(pb["orgType"], "personal")
        self.assertEqual(pb["freeTripsLimit"], 10)
        # Personal owner cannot call admin driver list
        personal_admin = self.client.get(
            "/api/admin/drivers",
            headers={"Authorization": f"Bearer {personal['access_token']}"},
        )
        self.assertIn(personal_admin.status_code, (401, 403))

        # Admin A enrolls Driver -> must_change_password=True
        drv_a = self._enroll_and_login_driver(adm_a["access_token"], device_id="phone-a")
        self.assertEqual(drv_a["user"]["email"], self.driver_email)
        self.assertEqual(drv_a["user"]["organization_id"], adm_a["user"]["organization_id"])
        self.assertTrue(drv_a["user"]["must_change_password"])
        self.assertFalse(drv_a["user"]["is_org_owner"])
        self.assertEqual(drv_a["user"]["org_type"], "fleet")

        # Tenant isolation: Admin B MUST NOT see Admin A's driver
        b_list = self.client.get(
            "/api/admin/drivers",
            headers={"Authorization": f"Bearer {adm_b['access_token']}"},
        )
        self.assertEqual(b_list.status_code, 200)
        b_ids = [d["id"] for d in b_list.json()["drivers"]]
        self.assertNotIn(drv_a["user"]["id"], b_ids)

        b_detail = self.client.get(
            f"/api/admin/drivers/{drv_a['user']['id']}",
            headers={"Authorization": f"Bearer {adm_b['access_token']}"},
        )
        self.assertEqual(b_detail.status_code, 404)

        # Multi-device login without role + concurrent refresh
        refresh_a = drv_a["refresh_token"]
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

        ref_a = self.client.post(
            "/api/auth/refresh",
            json={"refresh_token": refresh_a, "device_id": "phone-a", "platform": "ios"},
        )
        self.assertEqual(ref_a.status_code, 200, ref_a.text)

        # Consent + data export
        c_res = self.client.post(
            "/api/auth/consent",
            headers={"Authorization": f"Bearer {token_b}"},
            json={"policyVersion": "2026.12", "consentType": "biometric_camera", "accepted": True},
        )
        self.assertEqual(c_res.status_code, 200, c_res.text)

        exp = self.client.get("/api/auth/export-data", headers={"Authorization": f"Bearer {token_b}"})
        self.assertEqual(exp.status_code, 200, exp.text)
        self.assertEqual(exp.json()["account"]["email"], self.driver_email)

        # Forgot + Reset password clears must_change_password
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
        self.assertFalse(re_login.json()["user"]["must_change_password"])
        token_c = re_login.json()["access_token"]

        # Change password & Delete account
        cp = self.client.post(
            "/api/auth/change-password",
            headers={"Authorization": f"Bearer {token_c}"},
            json={"current_password": new_pw, "new_password": self.password},
        )
        self.assertEqual(cp.status_code, 200, cp.text)

        del_res = self.client.request(
            "DELETE",
            "/api/auth/account",
            headers={"Authorization": f"Bearer {token_c}"},
            json={"verification": self.password},
        )
        self.assertEqual(del_res.status_code, 200, del_res.text)

        post_del = self.client.post(
            "/api/auth/login",
            json={"email": self.driver_email, "password": self.password},
        )
        self.assertEqual(post_del.status_code, 401)

    def test_03_preferences_clamping_profile_and_push_tokens(self):
        adm = self._register_fleet_admin()
        drv = self._enroll_and_login_driver(adm["access_token"])
        tok = drv["access_token"]

        put_res = self.client.put(
            "/api/driver/preferences",
            headers={"Authorization": f"Bearer {tok}"},
            json={
                "preset": "custom",
                "thresholds": {
                    "drowsyMs": 200,
                    "microsleepMs": 9999,
                    "distractionMs": 850,
                    "faceAbsentMs": 2500,
                    "earThreshold": 0.19,
                    "yawDegrees": 24,
                    "pitchDownDegrees": -18,
                },
                "voicePromptsEnabled": True,
                "chimeVolume": 1.5,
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

        prof = self.client.patch(
            "/api/driver/profile",
            headers={"Authorization": f"Bearer {tok}"},
            json={"name": "Updated Driver", "phone": "+1-555-7777", "vehicle_id": "TRK-777"},
        )
        self.assertEqual(prof.status_code, 200, prof.text)
        self.assertEqual(prof.json()["phone"], "+1-555-7777")
        self.assertEqual(prof.json()["vehicle_id"], "TRK-777")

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

    def test_04_stop_warning_trip_batch_sync_idempotency_and_triage(self):
        adm = self._register_fleet_admin()
        adm_tok = adm["access_token"]
        drv = self._enroll_and_login_driver(adm_tok)
        drv_tok = drv["access_token"]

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

        # Active sessions filter MUST include warning/critical live trips
        act = self.client.get(
            "/api/admin/sessions?status=active",
            headers={"Authorization": f"Bearer {adm_tok}"},
        )
        self.assertEqual(act.status_code, 200)
        self.assertIn(sid, [s["id"] for s in act.json()["sessions"]])

        stop_res = self.client.post(
            f"/api/sessions/{sid}/stop",
            headers={"Authorization": f"Bearer {drv_tok}"},
        )
        self.assertEqual(stop_res.status_code, 200, stop_res.text)
        self.assertEqual(stop_res.json()["lifecycleState"], "completed")

        # Offline idempotent batch sync
        trip_uuid = f"trip-offline-{self.suffix}"
        alert_uuid = f"alert-offline-{self.suffix}"
        ts_now = datetime.now(timezone.utc).isoformat()
        batch_payload = {
            "trip": {
                "id": trip_uuid,
                "clientUuid": trip_uuid,
                "vehicle": "TRK-OFFLINE-1",
                "startTime": ts_now,
                "endTime": ts_now,
                "durationMinutes": 12,
                "lifecycleState": "completed",
                "safetyState": "warning",
                "safetyScore": 74,
                "mileage": 9.5,
            },
            "telemetry": [
                {
                    "timestamp": ts_now,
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
                    "timestamp": ts_now,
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

    def test_05_web_invoice_verify_unlocks_mobile_pro_entitlement(self):
        adm = self._register_fleet_admin()
        adm_tok = adm["access_token"]
        drv = self._enroll_and_login_driver(adm_tok)
        drv_tok = drv["access_token"]

        ent_before = self.client.get("/api/billing/status", headers={"Authorization": f"Bearer {drv_tok}"})
        self.assertEqual(ent_before.status_code, 200)
        before = ent_before.json()
        self.assertEqual(before["tier"], "free")
        self.assertEqual(before["accountMode"], "fleet")
        self.assertEqual(before["maxDrivers"], 3)

        adm_billing = self.client.get("/api/billing/status", headers={"Authorization": f"Bearer {adm_tok}"})
        self.assertEqual(adm_billing.status_code, 200)
        ab = adm_billing.json()
        self.assertEqual(ab["accountMode"], "fleet")
        self.assertEqual(ab["driversUsed"], 1)
        self.assertEqual(ab["maxDrivers"], 3)

        inv_res = self.client.post(
            "/api/billing/invoices",
            headers={"Authorization": f"Bearer {drv_tok}"},
            json={"plan_code": "fleet_pro_monthly", "amount": 49.0, "currency": "USD"},
        )
        self.assertEqual(inv_res.status_code, 201, inv_res.text)
        inv_id = inv_res.json()["id"]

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
        after = ent_after.json()
        self.assertEqual(after["tier"], "pro")
        self.assertEqual(after["maxDrivers"], 25)

        adm_after = self.client.get("/api/billing/status", headers={"Authorization": f"Bearer {adm_tok}"})
        self.assertEqual(adm_after.json()["maxDrivers"], 25)
        self.assertEqual(adm_after.json()["planTier"], "pro")

    def test_05b_fleet_seat_limit_blocks_fourth_driver(self):
        """Fleet free max_drivers=3: fourth enroll returns 402."""
        adm = self._register_fleet_admin(suffix=f"seat{self.suffix}")
        adm_tok = adm["access_token"]

        for i in range(3):
            res = self.client.post(
                "/api/admin/drivers",
                headers={"Authorization": f"Bearer {adm_tok}"},
                json={
                    "name": f"Seat Driver {i}",
                    "email": f"phase2.seat{i}.{self.suffix}@driveguard.ai",
                    "password": self.password,
                    "vehicle": f"SEAT-{i}",
                    "send_email": False,
                },
            )
            self.assertEqual(res.status_code, 201, res.text)

        blocked = self.client.post(
            "/api/admin/drivers",
            headers={"Authorization": f"Bearer {adm_tok}"},
            json={
                "name": "Seat Driver Over",
                "email": f"phase2.seatover.{self.suffix}@driveguard.ai",
                "password": self.password,
                "vehicle": "SEAT-X",
                "send_email": False,
            },
        )
        self.assertEqual(blocked.status_code, 402, blocked.text)
        self.assertIn("seat", blocked.json()["detail"].lower())

        billing = self.client.get(
            "/api/billing/status",
            headers={"Authorization": f"Bearer {adm_tok}"},
        )
        self.assertEqual(billing.json()["driversUsed"], 3)
        self.assertEqual(billing.json()["maxDrivers"], 3)

    def test_06_websocket_auth_guards_corrupt_frames_and_ms_escalation(self):
        adm = self._register_fleet_admin()
        drv = self._enroll_and_login_driver(adm["access_token"])
        drv_tok = drv["access_token"]
        drv_id = drv["user"]["id"]

        st = self.client.post(
            "/api/sessions/start",
            headers={"Authorization": f"Bearer {drv_tok}"},
            json={"vehicle": "TRK-WS-1"},
        )
        sid = st.json()["sessionId"]

        with self.assertRaises(Exception):
            with self.client.websocket_connect(f"/ws/monitor/{sid}"):
                pass
        with self.assertRaises(Exception):
            with self.client.websocket_connect(f"/ws/dashboard/driver/{drv_id}"):
                pass
        with self.assertRaises(Exception):
            with self.client.websocket_connect("/ws/dashboard/admin"):
                pass
        with self.assertRaises(Exception):
            with self.client.websocket_connect(f"/ws/dashboard/admin?token={drv_tok}"):
                pass

        with self.client.websocket_connect(f"/ws/monitor/{sid}?token={drv_tok}") as ws:
            ws.send_json({"command": "ping"})
            self.assertEqual(ws.receive_json().get("type"), "pong")

            bad_bytes = base64.b64encode(b"not-a-valid-jpeg").decode("utf-8")
            ws.send_json({"frame": bad_bytes})
            metrics = ws.receive_json()
            self.assertEqual(metrics.get("safetyState"), "error")
            self.assertEqual(metrics.get("error"), "invalid_frame_bytes")
            self.assertFalse(metrics.get("faceDetected"))

        det = DrowsinessDetector()
        for t in range(15):
            det.evaluate(0.29, 0.18, now_ms=float(t * 100))
        _, drowsy1, sev1, new1 = det.evaluate(0.11, 0.18, now_ms=2000.0)
        self.assertFalse(drowsy1)
        _, drowsy2, sev2, new2 = det.evaluate(0.11, 0.18, now_ms=3150.0)
        self.assertTrue(drowsy2)
        self.assertEqual(sev2, "high")
        self.assertTrue(new2)
        _, ms3, sev3, new3 = det.evaluate(0.11, 0.18, now_ms=3850.0)
        self.assertTrue(ms3)
        self.assertEqual(sev3, "critical")
        self.assertTrue(new3)


if __name__ == "__main__":
    unittest.main()
