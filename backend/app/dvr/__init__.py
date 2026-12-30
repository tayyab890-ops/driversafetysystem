"""
DriveGuard AI — Isolated Hikvision DVR Connection & Live Viewing Module.
Strictly superadmin-only. No AI models or detection pipelines are connected.
"""
from backend.app.dvr.models import DvrDevice  # noqa: F401
from backend.app.dvr.stream_manager import stream_manager  # noqa: F401
from backend.app.dvr.routes import router  # noqa: F401
