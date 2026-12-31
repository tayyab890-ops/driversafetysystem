"""
DriveGuard AI — Fleet Admin DVR Management & Live Streaming API Routes
Strictly scoped to authenticated Fleet Admins (JWT kind="user", role="admin")
and isolated by organization_id. Never exposes passwords or RTSP URLs.
"""
from typing import List, Optional
from urllib.parse import quote
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import FileResponse, Response, StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import desc

from backend.app.core.permissions import require_admin
from backend.app.core.security import decode_access_token
from backend.app.database.connection import get_db
from backend.app.models.organization import Organization
from backend.app.models.user import User
from backend.app.dvr.crypto import decrypt_secret, encrypt_secret
from backend.app.dvr.models import DvrDevice
from backend.app.dvr.rtsp import (
    check_tcp_connectivity,
    find_ffmpeg_binary,
    probe_rtsp_options,
)
from backend.app.dvr.schemas import (
    DvrConnectResponse,
    DvrDeviceCreate,
    DvrDeviceResponse,
    DvrDeviceUpdate,
    DvrHealthResponse,
    DvrRuntimeStatus,
    StreamType,
)
from backend.app.dvr.stream_manager import stream_manager

router = APIRouter(prefix="/dvr", tags=["DVR Monitoring (Fleet Admin)"])


def _serialize_device(device: DvrDevice) -> DvrDeviceResponse:
    runtime = stream_manager.get_status(device.id, db_connected=bool(device.is_connected))
    return DvrDeviceResponse(
        id=device.id,
        organization_id=device.organization_id,
        name=device.name,
        host=device.host,
        http_port=device.http_port,
        rtsp_port=device.rtsp_port,
        username=device.username,
        has_password=bool(device.password),
        channels=device.channels,
        default_stream=device.default_stream if device.default_stream in ("main", "sub") else "sub",
        is_connected=bool(runtime["is_connected"]),
        status=runtime["status"],
        is_streaming=bool(runtime["is_streaming"]),
        active_channel=runtime["active_channel"],
        active_stream=runtime["active_stream"],
        error=runtime["error"],
        created_at=device.created_at,
        updated_at=device.updated_at,
    )


def _validate_fleet_org(user: User, db: Session) -> User:
    if not user.organization_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Fleet organization membership required for DVR access.",
        )
    org = db.query(Organization).filter(Organization.id == user.organization_id).first()
    if not org or org.org_type == "personal":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="DVR monitoring is only available for fleet organizations.",
        )
    return user


def _require_fleet_admin(
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> User:
    return _validate_fleet_org(user, db)


def _get_org_device_or_404(device_id: str, organization_id: str, db: Session) -> DvrDevice:
    device = (
        db.query(DvrDevice)
        .filter(
            DvrDevice.id == device_id,
            DvrDevice.organization_id == organization_id,
        )
        .first()
    )
    if device is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="DVR device not found",
        )
    return device


def _require_fleet_admin_for_stream(
    request: Request,
    token: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> User:
    """
    Native video players and <img> tags cannot always send Authorization headers,
    so stream endpoints accept either a Bearer header or a ?token= query parameter.
    Strictly enforces a tenant Fleet Admin JWT (kind="user", role="admin") and
    active fleet organization membership.
    """
    raw_token = token
    auth_header = request.headers.get("authorization")
    if auth_header and auth_header.lower().startswith("bearer "):
        raw_token = auth_header.split(" ", 1)[1].strip()

    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token required for DVR stream",
        )

    payload = decode_access_token(raw_token)
    if payload.get("kind") == "superadmin" or payload.get("role") == "superadmin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Platform superadmin tokens cannot access tenant DVR streams.",
        )

    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing subject claim",
        )

    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account deactivated",
        )
    if user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access required",
        )
    return _validate_fleet_org(user, db)


@router.get("/health", response_model=DvrHealthResponse)
def dvr_health(admin: User = Depends(_require_fleet_admin)):
    """Check FFmpeg availability (including ffmpeg-static) and active stream count."""
    ffmpeg_bin, source = find_ffmpeg_binary()
    return DvrHealthResponse(
        ffmpeg_available=ffmpeg_bin is not None,
        ffmpeg_source=source,
        active_streams=stream_manager.active_stream_count(),
    )


@router.get("/devices", response_model=List[DvrDeviceResponse])
def list_devices(
    admin: User = Depends(_require_fleet_admin),
    db: Session = Depends(get_db),
):
    """List Hikvision DVR devices belonging to the Fleet Admin's organization."""
    devices = (
        db.query(DvrDevice)
        .filter(DvrDevice.organization_id == admin.organization_id)
        .order_by(desc(DvrDevice.created_at))
        .all()
    )
    return [_serialize_device(d) for d in devices]


@router.post("/devices", response_model=DvrDeviceResponse, status_code=status.HTTP_201_CREATED)
def create_device(
    payload: DvrDeviceCreate,
    admin: User = Depends(_require_fleet_admin),
    db: Session = Depends(get_db),
):
    """Add a new Hikvision DVR device to the Fleet Admin's organization (password encrypted at rest)."""
    device = DvrDevice(
        name=payload.name,
        host=payload.host,
        http_port=payload.http_port,
        rtsp_port=payload.rtsp_port,
        username=payload.username,
        password=encrypt_secret(payload.password),
        channels=payload.channels,
        default_stream=payload.default_stream,
        is_connected=False,
        organization_id=admin.organization_id,
        created_by_user_id=admin.id,
    )
    db.add(device)
    db.commit()
    db.refresh(device)
    return _serialize_device(device)


@router.get("/devices/{device_id}", response_model=DvrDeviceResponse)
def get_device(
    device_id: str,
    admin: User = Depends(_require_fleet_admin),
    db: Session = Depends(get_db),
):
    """Fetch a single DVR device belonging to the Fleet Admin's organization."""
    device = _get_org_device_or_404(device_id, admin.organization_id, db)
    return _serialize_device(device)


@router.put("/devices/{device_id}", response_model=DvrDeviceResponse)
def update_device(
    device_id: str,
    payload: DvrDeviceUpdate,
    admin: User = Depends(_require_fleet_admin),
    db: Session = Depends(get_db),
):
    """Update DVR settings. Blank or omitted password preserves the existing encrypted password."""
    device = _get_org_device_or_404(device_id, admin.organization_id, db)

    if payload.name is not None:
        device.name = payload.name
    if payload.host is not None:
        device.host = payload.host
    if payload.http_port is not None:
        device.http_port = payload.http_port
    if payload.rtsp_port is not None:
        device.rtsp_port = payload.rtsp_port
    if payload.username is not None:
        device.username = payload.username
    if payload.password:
        device.password = encrypt_secret(payload.password)
    if payload.channels is not None:
        device.channels = payload.channels
    if payload.default_stream is not None:
        device.default_stream = payload.default_stream

    stream_manager.stop_stream(device.id, mark_disconnected=False)
    db.commit()
    db.refresh(device)
    return _serialize_device(device)


@router.delete("/devices/{device_id}", status_code=status.HTTP_200_OK)
def delete_device(
    device_id: str,
    admin: User = Depends(_require_fleet_admin),
    db: Session = Depends(get_db),
):
    """Stop any active stream and permanently delete the DVR device."""
    device = _get_org_device_or_404(device_id, admin.organization_id, db)
    stream_manager.remove_device(device.id)
    db.delete(device)
    db.commit()
    return {"deleted": True, "id": device_id}


@router.post("/devices/{device_id}/connect", response_model=DvrConnectResponse)
def connect_device(
    device_id: str,
    admin: User = Depends(_require_fleet_admin),
    db: Session = Depends(get_db),
):
    """Verify TCP + RTSP handshake reachability to the Hikvision DVR."""
    device = _get_org_device_or_404(device_id, admin.organization_id, db)
    ffmpeg_bin, _ = find_ffmpeg_binary()

    rtsp_ok, rtsp_err = check_tcp_connectivity(device.host, device.rtsp_port, timeout=4.0)
    http_ok, _ = check_tcp_connectivity(device.host, device.http_port, timeout=2.5)

    if not rtsp_ok:
        device.is_connected = False
        db.commit()
        error_msg = rtsp_err or f"Unable to reach RTSP port {device.rtsp_port} on {device.host}."
        stream_manager.mark_error(device.id, error_msg, keep_connected=False)
        return DvrConnectResponse(
            device_id=device.id,
            connected=False,
            status="error",
            message="Failed to connect to DVR RTSP port.",
            rtsp_reachable=False,
            http_reachable=http_ok,
            ffmpeg_available=ffmpeg_bin is not None,
            error=error_msg,
        )

    handshake_ok, handshake_err = probe_rtsp_options(
        device.host,
        device.rtsp_port,
        channel=1,
        stream_type=device.default_stream if device.default_stream in ("main", "sub") else "sub",
        timeout=4.0,
    )
    if not handshake_ok:
        device.is_connected = False
        db.commit()
        error_msg = handshake_err or "DVR did not respond to RTSP handshake."
        stream_manager.mark_error(device.id, error_msg, keep_connected=False)
        return DvrConnectResponse(
            device_id=device.id,
            connected=False,
            status="error",
            message="RTSP handshake failed.",
            rtsp_reachable=True,
            http_reachable=http_ok,
            ffmpeg_available=ffmpeg_bin is not None,
            error=error_msg,
        )

    device.is_connected = True
    db.commit()
    stream_manager.mark_connected(device.id)

    warning = None
    message = f"Connected to {device.name} ({device.host}:{device.rtsp_port})."
    if not ffmpeg_bin:
        warning = (
            "DVR is reachable, but FFmpeg is not installed on the backend yet. "
            "Install FFmpeg / ffmpeg-static or set FFMPEG_PATH to start live video."
        )

    return DvrConnectResponse(
        device_id=device.id,
        connected=True,
        status="connected",
        message=message,
        rtsp_reachable=True,
        http_reachable=http_ok,
        ffmpeg_available=ffmpeg_bin is not None,
        error=warning,
    )


@router.post("/devices/{device_id}/disconnect", response_model=DvrRuntimeStatus)
def disconnect_device(
    device_id: str,
    admin: User = Depends(_require_fleet_admin),
    db: Session = Depends(get_db),
):
    """Stop any active live stream and disconnect the DVR device."""
    device = _get_org_device_or_404(device_id, admin.organization_id, db)
    stream_manager.stop_stream(device.id, mark_disconnected=True)
    device.is_connected = False
    db.commit()
    return DvrRuntimeStatus(**stream_manager.get_status(device.id, db_connected=False))


@router.get("/devices/{device_id}/status", response_model=DvrRuntimeStatus)
def get_device_status(
    device_id: str,
    admin: User = Depends(_require_fleet_admin),
    db: Session = Depends(get_db),
):
    """Return current runtime status, active channel/stream, and any redacted error."""
    device = _get_org_device_or_404(device_id, admin.organization_id, db)
    return DvrRuntimeStatus(**stream_manager.get_status(device.id, db_connected=bool(device.is_connected)))


@router.post("/devices/{device_id}/stream/stop", response_model=DvrRuntimeStatus)
def stop_device_stream(
    device_id: str,
    admin: User = Depends(_require_fleet_admin),
    db: Session = Depends(get_db),
):
    """Stop the active camera stream while keeping the DVR connected."""
    device = _get_org_device_or_404(device_id, admin.organization_id, db)
    stream_manager.stop_stream(device.id, mark_disconnected=False)
    return DvrRuntimeStatus(**stream_manager.get_status(device.id, db_connected=bool(device.is_connected)))


@router.get("/devices/{device_id}/stream")
def stream_device_camera(
    device_id: str,
    channel: int = Query(default=1, ge=1, le=32),
    stream: StreamType = Query(default="sub"),
    admin: User = Depends(_require_fleet_admin_for_stream),
    db: Session = Depends(get_db),
):
    """
    Live RTSP -> FFmpeg -> MJPEG video stream for a specific Hikvision DVR channel.
    No AI processing or recording is applied. Fleet Admin access only.
    """
    device = _get_org_device_or_404(device_id, admin.organization_id, db)
    if channel > device.channels:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Channel {channel} exceeds this DVR's configured channel count ({device.channels}).",
        )

    ffmpeg_bin, _ = find_ffmpeg_binary()
    if not ffmpeg_bin:
        msg = (
            "FFmpeg was not found on the backend. Install FFmpeg (or ffmpeg-static) "
            "or set the FFMPEG_PATH environment variable."
        )
        stream_manager.mark_error(device.id, msg, keep_connected=bool(device.is_connected))
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=msg,
        )

    try:
        plain_password = decrypt_secret(device.password)
    except ValueError as exc:
        msg = str(exc)
        stream_manager.mark_error(device.id, msg, keep_connected=bool(device.is_connected))
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=msg,
        )

    device.is_connected = True
    db.commit()

    frame_generator = stream_manager.stream_mjpeg(
        device_id=device.id,
        host=device.host,
        rtsp_port=device.rtsp_port,
        username=device.username,
        password=plain_password,
        channel=channel,
        stream_type=stream,
    )

    return StreamingResponse(
        frame_generator,
        media_type="multipart/x-mixed-replace; boundary=frame",
        headers={
            "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
            "Pragma": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/devices/{device_id}/hls/index.m3u8")
def stream_device_hls_playlist(
    device_id: str,
    channel: int = Query(default=1, ge=1, le=32),
    stream: StreamType = Query(default="sub"),
    token: Optional[str] = Query(default=None),
    admin: User = Depends(_require_fleet_admin_for_stream),
    db: Session = Depends(get_db),
):
    """
    Live RTSP -> FFmpeg -> HLS (.m3u8) playlist for iOS / mobile native video playback.
    """
    device = _get_org_device_or_404(device_id, admin.organization_id, db)
    if channel > device.channels:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Channel {channel} exceeds this DVR's configured channel count ({device.channels}).",
        )

    try:
        plain_password = decrypt_secret(device.password)
    except ValueError as exc:
        msg = str(exc)
        stream_manager.mark_error(device.id, msg, keep_connected=bool(device.is_connected))
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=msg)

    try:
        hls_dir = stream_manager.ensure_hls_stream(
            device_id=device.id,
            host=device.host,
            rtsp_port=device.rtsp_port,
            username=device.username,
            password=plain_password,
            channel=channel,
            stream_type=stream,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc))

    device.is_connected = True
    db.commit()

    playlist_text = (hls_dir / "index.m3u8").read_text(encoding="utf-8", errors="ignore")
    if token:
        encoded_token = quote(token, safe="")
        lines = []
        for line in playlist_text.splitlines():
            stripped = line.strip()
            if stripped and not stripped.startswith("#") and stripped.endswith(".ts"):
                lines.append(f"{stripped}?token={encoded_token}")
            else:
                lines.append(line)
        playlist_text = "\n".join(lines) + "\n"

    return Response(
        content=playlist_text,
        media_type="application/vnd.apple.mpegurl",
        headers={
            "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
            "Pragma": "no-cache",
        },
    )


@router.get("/devices/{device_id}/hls/{segment}")
def stream_device_hls_segment(
    device_id: str,
    segment: str,
    admin: User = Depends(_require_fleet_admin_for_stream),
    db: Session = Depends(get_db),
):
    """Serve an individual HLS MPEG-TS segment for an active DVR stream."""
    _get_org_device_or_404(device_id, admin.organization_id, db)
    seg_path = stream_manager.get_hls_segment_path(device_id, segment)
    if seg_path is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="HLS segment not found or stream expired",
        )
    return FileResponse(
        path=str(seg_path),
        media_type="video/mp2t",
        headers={
            "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
            "Pragma": "no-cache",
        },
    )
