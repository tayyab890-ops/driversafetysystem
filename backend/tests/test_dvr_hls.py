import os
import tempfile
import unittest
from pathlib import Path
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from backend.app.main import app
from backend.app.core.security import create_access_token, hash_password
from backend.app.database.base import Base
from backend.app.database.connection import get_db
from backend.app.dvr.crypto import is_encrypted
from backend.app.dvr.models import DvrDevice
from backend.app.dvr.rtsp import build_hikvision_rtsp_url, format_ffmpeg_error, redact_sensitive
from backend.app.dvr.stream_manager import DvrStreamManager
from backend.app.models.organization import Organization
from backend.app.models.superadmin import SuperAdmin
from backend.app.models.user import User


class TestDvrAuthorizationAndHls(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
        self._tmp.close()
        self.engine = create_engine(
            f"sqlite:///{self._tmp.name}",
            connect_args={"check_same_thread": False},
        )
        Base.metadata.create_all(bind=self.engine)
        self.SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=self.engine)

        def override_get_db():
            db = self.SessionLocal()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_get_db
        self.client = TestClient(app)

        with self.SessionLocal() as db:
            org_a = Organization(id="ORG-A", name="Fleet Alpha", org_type="fleet", plan_tier="pro", max_drivers=25)
            org_b = Organization(id="ORG-B", name="Fleet Beta", org_type="fleet", plan_tier="free", max_drivers=3)
            org_p = Organization(id="ORG-P", name="Solo Org", org_type="personal", plan_tier="free", max_drivers=1)
            db.add_all([org_a, org_b, org_p])

            admin_a = User(
                id="USR-ADM-A",
                organization_id="ORG-A",
                name="Admin A",
                email="admin.a@example.com",
                hashed_password=hash_password("Password123!"),
                role="admin",
                is_active=True,
                email_verified=True,
                is_org_owner=True,
            )
            admin_b = User(
                id="USR-ADM-B",
                organization_id="ORG-B",
                name="Admin B",
                email="admin.b@example.com",
                hashed_password=hash_password("Password123!"),
                role="admin",
                is_active=True,
                email_verified=True,
                is_org_owner=True,
            )
            driver_a = User(
                id="USR-DRV-A",
                organization_id="ORG-A",
                name="Driver A",
                email="driver.a@example.com",
                hashed_password=hash_password("Password123!"),
                role="driver",
                is_active=True,
                email_verified=True,
            )
            personal_owner = User(
                id="USR-PER-1",
                organization_id="ORG-P",
                name="Personal Owner",
                email="personal@example.com",
                hashed_password=hash_password("Password123!"),
                role="admin",
                is_active=True,
                email_verified=True,
                is_org_owner=True,
            )
            sa = SuperAdmin(
                id="SAD-TEST1",
                name="Platform SA",
                email="sa@example.com",
                hashed_password=hash_password("Password123!"),
                is_active=True,
            )
            legacy_dvr = DvrDevice(
                id="DVR-LEGACY",
                name="Legacy Unowned DVR",
                host="10.0.0.99",
                http_port=80,
                rtsp_port=554,
                username="admin",
                password="encrypted",
                channels=4,
                default_stream="sub",
                owner_id="SAD-TEST1",
                organization_id=None,
            )
            db.add_all([admin_a, admin_b, driver_a, personal_owner, sa, legacy_dvr])
            db.commit()

        self.token_admin_a = create_access_token({"sub": "USR-ADM-A", "role": "admin", "kind": "user"})
        self.token_admin_b = create_access_token({"sub": "USR-ADM-B", "role": "admin", "kind": "user"})
        self.token_driver_a = create_access_token({"sub": "USR-DRV-A", "role": "driver", "kind": "user"})
        self.token_personal = create_access_token({"sub": "USR-PER-1", "role": "admin", "kind": "user"})
        self.token_superadmin = create_access_token({"sub": "SAD-TEST1", "role": "superadmin", "kind": "superadmin"})

    def tearDown(self) -> None:
        app.dependency_overrides.clear()
        self.engine.dispose()
        if os.path.exists(self._tmp.name):
            os.remove(self._tmp.name)

    def test_unauthenticated_requests_rejected_401(self) -> None:
        self.assertEqual(self.client.get("/api/dvr/health").status_code, 401)
        self.assertEqual(self.client.get("/api/dvr/devices").status_code, 401)
        self.assertEqual(self.client.get("/api/dvr/devices/DVR-LEGACY/hls/index.m3u8").status_code, 401)
        self.assertEqual(self.client.get("/api/dvr/devices/DVR-LEGACY/hls/seg_00001.ts").status_code, 401)

    def test_non_fleet_admin_roles_rejected_403(self) -> None:
        for tok in (self.token_driver_a, self.token_personal, self.token_superadmin):
            headers = {"Authorization": f"Bearer {tok}"}
            self.assertEqual(self.client.get("/api/dvr/health", headers=headers).status_code, 403)
            self.assertEqual(self.client.get("/api/dvr/devices", headers=headers).status_code, 403)
            self.assertEqual(
                self.client.get(f"/api/dvr/devices/DVR-LEGACY/hls/index.m3u8?token={tok}").status_code,
                403,
            )
            self.assertEqual(
                self.client.get(f"/api/dvr/devices/DVR-LEGACY/hls/seg_00001.ts?token={tok}").status_code,
                403,
            )

    def test_fleet_admin_crud_and_cross_org_isolation(self) -> None:
        headers_a = {"Authorization": f"Bearer {self.token_admin_a}"}
        headers_b = {"Authorization": f"Bearer {self.token_admin_b}"}

        # Health succeeds for Fleet Admin
        health = self.client.get("/api/dvr/health", headers=headers_a)
        self.assertEqual(health.status_code, 200)

        # Create DVR under Org A
        create_resp = self.client.post(
            "/api/dvr/devices",
            headers=headers_a,
            json={
                "name": "Depot A NVR",
                "host": "192.168.10.50",
                "http_port": 80,
                "rtsp_port": 554,
                "username": "admin",
                "password": "SuperSecretDvrPassword!",
                "channels": 4,
                "default_stream": "sub",
            },
        )
        self.assertEqual(create_resp.status_code, 201)
        created = create_resp.json()
        dvr_id = created["id"]
        self.assertEqual(created["organization_id"], "ORG-A")
        self.assertNotIn("password", created)
        self.assertTrue(created["has_password"])

        # Verify password is encrypted at rest in DB
        with self.SessionLocal() as db:
            row = db.query(DvrDevice).filter(DvrDevice.id == dvr_id).first()
            self.assertIsNotNone(row)
            self.assertTrue(is_encrypted(row.password))
            self.assertNotIn("SuperSecretDvrPassword!", row.password)

        # Org A sees only its own device (not DVR-LEGACY)
        list_a = self.client.get("/api/dvr/devices", headers=headers_a).json()
        self.assertEqual([d["id"] for d in list_a], [dvr_id])

        # Org B sees empty list and cannot access Org A's DVR or legacy unowned DVR
        list_b = self.client.get("/api/dvr/devices", headers=headers_b).json()
        self.assertEqual(list_b, [])
        for target_id in (dvr_id, "DVR-LEGACY"):
            self.assertEqual(self.client.get(f"/api/dvr/devices/{target_id}", headers=headers_b).status_code, 404)
            self.assertEqual(
                self.client.put(f"/api/dvr/devices/{target_id}", headers=headers_b, json={"name": "Hijack"}).status_code,
                404,
            )
            self.assertEqual(self.client.delete(f"/api/dvr/devices/{target_id}", headers=headers_b).status_code, 404)
            self.assertEqual(
                self.client.post(f"/api/dvr/devices/{target_id}/connect", headers=headers_b).status_code,
                404,
            )
            self.assertEqual(
                self.client.post(f"/api/dvr/devices/{target_id}/disconnect", headers=headers_b).status_code,
                404,
            )
            self.assertEqual(
                self.client.get(f"/api/dvr/devices/{target_id}/status", headers=headers_b).status_code,
                404,
            )
            self.assertEqual(
                self.client.post(f"/api/dvr/devices/{target_id}/stream/stop", headers=headers_b).status_code,
                404,
            )
            self.assertEqual(
                self.client.get(f"/api/dvr/devices/{target_id}/stream?token={self.token_admin_b}").status_code,
                404,
            )
            self.assertEqual(
                self.client.get(f"/api/dvr/devices/{target_id}/hls/index.m3u8?token={self.token_admin_b}").status_code,
                404,
            )
            self.assertEqual(
                self.client.get(f"/api/dvr/devices/{target_id}/hls/seg_00001.ts?token={self.token_admin_b}").status_code,
                404,
            )

        # Org A can update, check status, and delete its own DVR
        upd = self.client.put(
            f"/api/dvr/devices/{dvr_id}",
            headers=headers_a,
            json={"name": "Depot A Updated", "channels": 8},
        )
        self.assertEqual(upd.status_code, 200)
        self.assertEqual(upd.json()["name"], "Depot A Updated")
        self.assertEqual(upd.json()["channels"], 8)

        st = self.client.get(f"/api/dvr/devices/{dvr_id}/status", headers=headers_a)
        self.assertEqual(st.status_code, 200)

        deleted = self.client.delete(f"/api/dvr/devices/{dvr_id}", headers=headers_a)
        self.assertEqual(deleted.status_code, 200)
        self.assertEqual(self.client.get("/api/dvr/devices", headers=headers_a).json(), [])

    def test_hls_segment_path_validation_blocks_traversal(self) -> None:
        mgr = DvrStreamManager()
        with tempfile.TemporaryDirectory() as tmp:
            hls_dir = Path(tmp)
            valid_seg = hls_dir / "seg_00001.ts"
            valid_seg.write_bytes(b"\x47\x40\x00\x10")
            secret_file = hls_dir / "secret.txt"
            secret_file.write_text("secret", encoding="utf-8")

            rt = mgr._get_or_create("DVR-TEST")
            rt.hls_dir = hls_dir

            self.assertEqual(mgr.get_hls_segment_path("DVR-TEST", "seg_00001.ts"), valid_seg)
            self.assertIsNone(mgr.get_hls_segment_path("DVR-TEST", "../secret.txt"))
            self.assertIsNone(mgr.get_hls_segment_path("DVR-TEST", "secret.txt"))
            self.assertIsNone(mgr.get_hls_segment_path("DVR-TEST", "index.m3u8"))
            self.assertEqual(mgr.get_status("DVR-TEST")["frames_sent"], 1)

    def test_rtsp_url_generation_and_redaction(self) -> None:
        main_url = build_hikvision_rtsp_url("192.168.100.242", 554, "admin", "p@ss:1", channel=2, stream_type="main")
        sub_url = build_hikvision_rtsp_url("192.168.100.242", 554, "admin", "p@ss:1", channel=2, stream_type="sub")
        self.assertEqual(main_url, "rtsp://admin:p%40ss%3A1@192.168.100.242:554/Streaming/Channels/201")
        self.assertEqual(sub_url, "rtsp://admin:p%40ss%3A1@192.168.100.242:554/Streaming/Channels/202")
        redacted = redact_sensitive(f"Error opening {sub_url}: 401 Unauthorized")
        self.assertNotIn("p%40ss", redacted)
        self.assertIn("[rtsp-url-redacted]", redacted)
        self.assertIn("Authentication failed (401 Unauthorized)", format_ffmpeg_error("401 Unauthorized"))

    def test_hls_stream_cleanup_on_stop(self) -> None:
        mgr = DvrStreamManager()
        hls_dir = Path(tempfile.mkdtemp(prefix="dg_hls_unit_"))
        (hls_dir / "index.m3u8").write_text("#EXTM3U\nseg_00001.ts\n", encoding="utf-8")
        (hls_dir / "seg_00001.ts").write_bytes(b"\x47\x40\x00\x10")
        rt = mgr._get_or_create("DVR-CLEANUP")
        rt.hls_dir = hls_dir
        rt.is_connected = True
        rt.is_streaming = True
        rt.status = "streaming"

        mgr.stop_stream("DVR-CLEANUP", mark_disconnected=False)
        self.assertFalse(hls_dir.exists())
        self.assertEqual(mgr.get_status("DVR-CLEANUP")["status"], "connected")


if __name__ == "__main__":
    unittest.main()
