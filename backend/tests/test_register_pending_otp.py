import os
import tempfile
import unittest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from backend.app.main import app
from backend.app.database.base import Base
from backend.app.database.connection import get_db
from backend.app.models.organization import Organization
from backend.app.models.user import User
from backend.app.models.mobile_extensions import PasswordResetCode
from backend.app.services.otp import hash_otp


class TestFleetRegisterPendingOtp(unittest.TestCase):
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

    def tearDown(self) -> None:
        app.dependency_overrides.clear()
        self.engine.dispose()
        if os.path.exists(self._tmp.name):
            os.remove(self._tmp.name)

    def test_fleet_register_pending_resume_verify_and_duplicate_409(self) -> None:
        email = "fleet.tester@example.com"
        payload = {
            "name": "Fleet Tester",
            "organization_name": "Tester Logistics",
            "email": email,
            "password": "Password123!",
            "role": "admin",
        }

        # 1. Initial registration creates pending user + org + OTP
        r1 = self.client.post("/api/auth/register-fleet", json=payload)
        self.assertEqual(r1.status_code, 201)
        self.assertEqual(r1.json()["email"], email)

        # 2. Retry while unverified resumes pending flow (no 409, no duplicate user/org)
        r2 = self.client.post("/api/auth/register-fleet", json=payload)
        self.assertEqual(r2.status_code, 201)
        self.assertEqual(r2.json()["emailMode"], "rate_limited")

        with self.SessionLocal() as db:
            users = db.query(User).filter(User.email == email).all()
            orgs = db.query(Organization).filter(Organization.name == "Tester Logistics").all()
            self.assertEqual(len(users), 1)
            self.assertEqual(len(orgs), 1)
            self.assertEqual(users[0].role, "admin")
            self.assertFalse(users[0].email_verified)
            # Set a known OTP hash to test verify-email endpoint end-to-end
            otp_row = (
                db.query(PasswordResetCode)
                .filter(PasswordResetCode.email == email, PasswordResetCode.purpose == "signup_verify")
                .first()
            )
            self.assertIsNotNone(otp_row)
            otp_row.code_hash = hash_otp("123456")
            db.commit()

        # 3. Verify OTP activates account and returns admin tokens
        r3 = self.client.post("/api/auth/verify-email", json={"email": email, "code": "123456"})
        self.assertEqual(r3.status_code, 200)
        body3 = r3.json()
        self.assertEqual(body3["user"]["role"], "admin")
        self.assertTrue(body3["user"]["email_verified"])
        self.assertTrue(body3["user"]["organization_id"])
        self.assertTrue(body3["access_token"])

        # 4. Duplicate registration after verification returns 409 Conflict
        r4 = self.client.post("/api/auth/register-fleet", json=payload)
        self.assertEqual(r4.status_code, 409)

        # 5. Login with newly created account succeeds
        r5 = self.client.post(
            "/api/auth/login",
            json={"email": email, "password": "Password123!"},
        )
        self.assertEqual(r5.status_code, 200)
        self.assertEqual(r5.json()["user"]["role"], "admin")
        self.assertEqual(r5.json()["user"]["organization_id"], body3["user"]["organization_id"])


if __name__ == "__main__":
    unittest.main()
