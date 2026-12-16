"""
DriveGuard AI — Admin Seed Script
Creates the initial admin user and demo driver accounts.

Usage (from project root):
    python -m backend.app.seeds.create_admin
"""
import sys
import os

# Ensure project root is in path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..")))

from backend.app.core.config import settings
from backend.app.core.security import hash_password
from backend.app.database.connection import SessionLocal, engine
from backend.app.database.base import Base
from backend.app.models.organization import FLEET_PRO_MAX_DRIVERS, Organization
from backend.app.models.user import User
from backend.app.models.session import DrivingSession
from backend.app.models.alert import SafetyAlert
from backend.app.models.telemetry import TelemetryRecord
from backend.app.models.refresh_token import RefreshToken
from backend.app.models.superadmin import SuperAdmin
from backend.app.services.platform_settings import get_or_create_platform_settings


def seed():
    """Create tables and seed default organization, admin, and demo driver accounts."""
    # Create all tables
    Base.metadata.create_all(bind=engine)
    print("[SEED] Database tables created.")

    db = SessionLocal()
    try:
        # --- Platform Superadmin (isolated table) ---
        sa_email = (getattr(settings, "SUPERADMIN_EMAIL", None) or "superadmin@driveguard.ai").strip().lower()
        existing_sa = db.query(SuperAdmin).filter(SuperAdmin.email == sa_email).first()
        if not existing_sa:
            sa = SuperAdmin(
                id="SAD-ROOT0001",
                name=getattr(settings, "SUPERADMIN_NAME", "Platform Superadmin"),
                email=sa_email,
                hashed_password=hash_password(
                    getattr(settings, "SUPERADMIN_PASSWORD", "PlatformRoot2026!")
                ),
                is_active=True,
                must_change_password=False,
            )
            db.add(sa)
            print(f"[SEED] Superadmin created: {sa_email} (use /superadmin/login)")
        else:
            print(f"[SEED] Superadmin already exists: {sa_email}")

        get_or_create_platform_settings(db)
        print("[SEED] Platform settings ready.")

        # --- Default SaaS Organization ---
        default_org_id = "ORG-DEFAULT01"
        org = db.query(Organization).filter(Organization.id == default_org_id).first()
        if not org:
            org = Organization(
                id=default_org_id,
                name="DriveGuard Default Fleet",
                org_type="fleet",
                plan_tier="pro",
                max_drivers=FLEET_PRO_MAX_DRIVERS,
            )
            db.add(org)
            db.flush()
            print(f"[SEED] Organization created: {org.name} ({org.id})")
        else:
            if not getattr(org, "org_type", None):
                org.org_type = "fleet"
            if not getattr(org, "max_drivers", None) or org.plan_tier == "pro":
                org.max_drivers = FLEET_PRO_MAX_DRIVERS

        # --- Admin Account ---
        admin_email = "ops.admin@driveguard.ai"
        existing_admin = db.query(User).filter(User.email == admin_email).first()
        if not existing_admin:
            admin = User(
                id="ADM-00000001",
                organization_id=default_org_id,
                name="Sarah Jenkins",
                email=admin_email,
                hashed_password=hash_password("FleetOpsAdmin2026!"),
                role="admin",
                vehicle_id=None,
                is_org_owner=True,
            )
            db.add(admin)
            print(f"[SEED] Admin created: {admin_email} / FleetOpsAdmin2026!")
        else:
            if not existing_admin.organization_id:
                existing_admin.organization_id = default_org_id
            existing_admin.is_org_owner = True
            print(f"[SEED] Admin already exists: {admin_email}")

        # --- Demo Driver Account ---
        driver_email = "alex.mercer@safefleet.com"
        existing_driver = db.query(User).filter(User.email == driver_email).first()
        if not existing_driver:
            driver = User(
                id="DRV-00000042",
                organization_id=default_org_id,
                name="Alex Mercer",
                email=driver_email,
                hashed_password=hash_password("DriveGuard2026!"),
                role="driver",
                vehicle_id="Volvo XC90 Safety Fleet #14",
                is_org_owner=False,
            )
            db.add(driver)
            print(f"[SEED] Driver created: {driver_email} / DriveGuard2026!")
        else:
            if not existing_driver.organization_id:
                existing_driver.organization_id = default_org_id
            print(f"[SEED] Driver already exists: {driver_email}")

        # --- Additional Demo Drivers ---
        demo_drivers = [
            ("DRV-00000019", "Elena Rostova", "elena.rostova@safefleet.com", "Freightliner Cascadia #03"),
            ("DRV-00000031", "Marcus Vance", "marcus.vance@safefleet.com", "Ford Transit Cargo #22"),
            ("DRV-00000055", "Sophia Lin", "sophia.lin@safefleet.com", "Kenworth T680 #88"),
            ("DRV-00000088", "Jamal Brooks", "jamal.brooks@safefleet.com", "Tesla Semi #07"),
        ]
        for did, name, email, vehicle in demo_drivers:
            existing = db.query(User).filter(User.email == email).first()
            if not existing:
                db.add(User(
                    id=did,
                    organization_id=default_org_id,
                    name=name,
                    email=email,
                    hashed_password=hash_password("DriveGuard2026!"),
                    role="driver",
                    vehicle_id=vehicle,
                    is_org_owner=False,
                ))
                print(f"[SEED] Driver created: {email}")
            elif not existing.organization_id:
                existing.organization_id = default_org_id

        db.commit()
        print("[SEED] All seed data committed successfully.")

    except Exception as e:
        db.rollback()
        print(f"[SEED ERROR] {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed()
