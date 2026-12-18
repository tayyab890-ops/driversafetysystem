"""
DriveGuard AI — WebSocket Connection Manager
Manages live connections for monitoring, driver dashboard, and multi-tenant admin dashboards.
"""
import logging
from typing import Dict, List, Optional, Tuple
from fastapi import WebSocket

logger = logging.getLogger("DriveGuardWS")


class ConnectionManager:
    """Manages WebSocket connections grouped by channel and organization tenant."""

    def __init__(self):
        # session_id -> list of websockets (monitoring)
        self.monitor_connections: Dict[str, List[WebSocket]] = {}
        # user_id -> list of websockets (driver dashboard)
        self.driver_connections: Dict[str, List[WebSocket]] = {}
        # (websocket, organization_id) for tenant-isolated admin dashboards
        self.admin_connections: List[Tuple[WebSocket, Optional[str]]] = []

    async def connect_monitor(self, websocket: WebSocket, session_id: str):
        await websocket.accept()
        if session_id not in self.monitor_connections:
            self.monitor_connections[session_id] = []
        self.monitor_connections[session_id].append(websocket)
        logger.info(f"Monitor WS connected: session={session_id}")

    async def connect_driver(self, websocket: WebSocket, user_id: str):
        await websocket.accept()
        if user_id not in self.driver_connections:
            self.driver_connections[user_id] = []
        self.driver_connections[user_id].append(websocket)
        logger.info(f"Driver dashboard WS connected: user={user_id}")

    async def connect_admin(self, websocket: WebSocket, organization_id: Optional[str] = None):
        await websocket.accept()
        self.admin_connections.append((websocket, organization_id))
        logger.info(f"Admin dashboard WS connected: org={organization_id}")

    def disconnect_monitor(self, websocket: WebSocket, session_id: str):
        if session_id in self.monitor_connections:
            self.monitor_connections[session_id] = [
                ws for ws in self.monitor_connections[session_id] if ws != websocket
            ]
            if not self.monitor_connections[session_id]:
                del self.monitor_connections[session_id]
        logger.info(f"Monitor WS disconnected: session={session_id}")

    def disconnect_driver(self, websocket: WebSocket, user_id: str):
        if user_id in self.driver_connections:
            self.driver_connections[user_id] = [
                ws for ws in self.driver_connections[user_id] if ws != websocket
            ]
            if not self.driver_connections[user_id]:
                del self.driver_connections[user_id]

    def disconnect_admin(self, websocket: WebSocket):
        self.admin_connections = [
            (ws, org_id) for (ws, org_id) in self.admin_connections if ws != websocket
        ]

    async def broadcast_to_session(self, session_id: str, data: dict):
        """Send data to all WebSockets watching a monitoring session."""
        dead = []
        for ws in self.monitor_connections.get(session_id, []):
            try:
                await ws.send_json(data)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect_monitor(ws, session_id)

    async def broadcast_to_driver(self, user_id: str, data: dict):
        """Send data to all WebSockets for a driver's dashboard."""
        dead = []
        for ws in self.driver_connections.get(user_id, []):
            try:
                await ws.send_json(data)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect_driver(ws, user_id)

    async def broadcast_to_admins(self, data: dict, organization_id: Optional[str] = None):
        """Send data strictly to admin dashboard WebSockets belonging to organization_id."""
        dead = []
        for ws, conn_org_id in list(self.admin_connections):
            if organization_id and conn_org_id and conn_org_id != organization_id:
                continue
            try:
                await ws.send_json(data)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect_admin(ws)


# Singleton manager
ws_manager = ConnectionManager()
