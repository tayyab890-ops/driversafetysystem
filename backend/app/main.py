"""
DriveGuard AI — Main FastAPI Application
Real-Time AI Computer Vision Driver Safety Telemetry & Dispatch Operations Backend
"""
import time
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from backend.app.core.config import settings
from backend.app.database.connection import engine, SessionLocal
from backend.app.database.base import Base

# Import all models to ensure metadata registration
import backend.app.models.organization  # noqa: F401
import backend.app.models.user  # noqa: F401
import backend.app.models.session  # noqa: F401
import backend.app.models.alert  # noqa: F401
import backend.app.models.telemetry  # noqa: F401
import backend.app.models.refresh_token  # noqa: F401
import backend.app.models.mobile_extensions  # noqa: F401
import backend.app.models.superadmin  # noqa: F401
import backend.app.dvr.models  # noqa: F401

# Import API routes
from backend.app.api.routes.auth import router as auth_router
from backend.app.api.routes.driver import router as driver_router
from backend.app.api.routes.admin import router as admin_router
from backend.app.api.routes.sessions import router as sessions_router
from backend.app.api.routes.alerts import router as alerts_router
from backend.app.api.routes.billing_and_devices import router as billing_router
from backend.app.api.routes.superadmin_auth import router as superadmin_auth_router
from backend.app.api.routes.superadmin import router as superadmin_router
from backend.app.api.routes.public_contact import router as public_contact_router
from backend.app.dvr import router as dvr_router, stream_manager as dvr_stream_manager

# Import WebSocket handlers
from backend.app.websocket.monitoring import (
    monitoring_websocket,
    driver_dashboard_websocket,
    admin_dashboard_websocket,
)
from backend.app.websocket.ai_lab import superadmin_ai_lab_websocket

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("DriveGuardApp")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Ensure database tables are created
    try:
        logger.info("Initializing database schema...")
        Base.metadata.create_all(bind=engine)
        logger.info("Database schema initialized successfully.")
    except Exception as e:
        logger.warning(f"Database initialization warning (will retry on query): {e}")
    yield
    # Shutdown
    dvr_stream_manager.stop_all()
    logger.info("DriveGuard AI Backend shutting down.")


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="Real-Time AI Computer Vision Driver Safety Telemetry & Dispatch Operations Backend",
    lifespan=lifespan,
)

# CORS Configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX if settings.ENV != "production" else None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount REST Routers
app.include_router(auth_router, prefix=settings.API_PREFIX)
app.include_router(driver_router, prefix=settings.API_PREFIX)
app.include_router(admin_router, prefix=settings.API_PREFIX)
app.include_router(sessions_router, prefix=settings.API_PREFIX)
app.include_router(alerts_router, prefix=settings.API_PREFIX)
app.include_router(billing_router, prefix=settings.API_PREFIX)
app.include_router(superadmin_auth_router, prefix=settings.API_PREFIX)
app.include_router(superadmin_router, prefix=settings.API_PREFIX)
app.include_router(public_contact_router, prefix=settings.API_PREFIX)
app.include_router(dvr_router, prefix=settings.API_PREFIX)


# Mount WebSockets
@app.websocket("/ws/monitor/{session_id}")
async def ws_monitor_endpoint(websocket: WebSocket, session_id: str, token: str = None):
    await monitoring_websocket(websocket, session_id, token)


@app.websocket("/ws/dashboard/driver/{user_id}")
async def ws_driver_dashboard_endpoint(websocket: WebSocket, user_id: str, token: str = None):
    await driver_dashboard_websocket(websocket, user_id, token)


@app.websocket("/ws/dashboard/admin")
async def ws_admin_dashboard_endpoint(websocket: WebSocket, token: str = None):
    await admin_dashboard_websocket(websocket, token)


@app.websocket("/ws/superadmin/ai-lab")
async def ws_superadmin_ai_lab_endpoint(websocket: WebSocket, token: str = None):
    """Sessionless live AI test for platform superadmins (no drive session)."""
    await superadmin_ai_lab_websocket(websocket, token)


@app.get("/")
def root():
    return {
        "system": settings.PROJECT_NAME,
        "status": "ONLINE",
        "version": settings.VERSION,
        "docs": "/docs",
        "apiPrefix": settings.API_PREFIX,
    }


@app.get("/health")
def health_check():
    t0 = time.perf_counter()
    db_ok = False
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
            db_ok = True
    except Exception:
        db_ok = False
    db_ms = round((time.perf_counter() - t0) * 1000, 1)
    return {
        "status": "healthy" if db_ok else "degraded",
        "database": "connected" if db_ok else "unreachable",
        "dbLatencyMs": db_ms,
        "version": settings.VERSION,
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.app.main:app", host=settings.HOST, port=settings.PORT, reload=True)
