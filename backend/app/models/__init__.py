"""Register all SQLAlchemy ORM models so mapper relationships resolve regardless of import entry point."""
from backend.app.models.organization import Organization
from backend.app.models.user import User
from backend.app.models.session import DrivingSession
from backend.app.models.alert import SafetyAlert
from backend.app.models.telemetry import TelemetryRecord
from backend.app.models.refresh_token import RefreshToken
from backend.app.models.mobile_extensions import (
    ConsentRecord,
    DriverPreference,
    DevicePushToken,
    PasswordResetCode,
    PlanEntitlement,
    BillingInvoice,
)
from backend.app.models.superadmin import (
    SuperAdmin,
    SuperAdminRefreshToken,
    PlatformSettings,
    AuditLog,
)
from backend.app.models.vehicle import Vehicle
from backend.app.dvr.models import DvrDevice

__all__ = [
    "Organization",
    "User",
    "DrivingSession",
    "SafetyAlert",
    "TelemetryRecord",
    "RefreshToken",
    "ConsentRecord",
    "DriverPreference",
    "DevicePushToken",
    "PasswordResetCode",
    "PlanEntitlement",
    "BillingInvoice",
    "SuperAdmin",
    "SuperAdminRefreshToken",
    "PlatformSettings",
    "AuditLog",
    "Vehicle",
    "DvrDevice",
]
