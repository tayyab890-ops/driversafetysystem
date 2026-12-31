"""
DriveGuard AI — DVR Pydantic Request / Response Schemas
Passwords and full RTSP URLs are strictly excluded from all response models.
"""
from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator


StreamType = Literal["main", "sub"]
ConnectionState = Literal["disconnected", "connecting", "connected", "streaming", "error"]


class DvrDeviceBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=120, description="Friendly device name")
    host: str = Field(..., min_length=1, max_length=255, description="DVR IP address or hostname")
    http_port: int = Field(default=80, ge=1, le=65535, description="HTTP port")
    rtsp_port: int = Field(default=554, ge=1, le=65535, description="RTSP port")
    username: str = Field(..., min_length=1, max_length=120, description="DVR username")
    channels: int = Field(default=4, ge=1, le=32, description="Number of camera channels")
    default_stream: StreamType = Field(default="sub", description="Preferred stream ('main' or 'sub')")

    @field_validator("name", "host", "username")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be empty or whitespace")
        return cleaned

    @field_validator("host")
    @classmethod
    def disallow_scheme_in_host(cls, value: str) -> str:
        cleaned = value.strip()
        if "://" in cleaned:
            raise ValueError("Enter only the IP address or hostname (without http:// or rtsp://)")
        if "/" in cleaned or " " in cleaned or "@" in cleaned:
            raise ValueError("Host must be a valid IP address or hostname")
        return cleaned


class DvrDeviceCreate(DvrDeviceBase):
    password: str = Field(..., min_length=1, max_length=512, description="DVR password")


class DvrDeviceUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    host: Optional[str] = Field(default=None, min_length=1, max_length=255)
    http_port: Optional[int] = Field(default=None, ge=1, le=65535)
    rtsp_port: Optional[int] = Field(default=None, ge=1, le=65535)
    username: Optional[str] = Field(default=None, min_length=1, max_length=120)
    # Omit or pass empty string to keep existing encrypted password
    password: Optional[str] = Field(default=None, max_length=512)
    channels: Optional[int] = Field(default=None, ge=1, le=32)
    default_stream: Optional[StreamType] = None

    @field_validator("name", "host", "username")
    @classmethod
    def strip_optional_text(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be empty or whitespace")
        return cleaned

    @field_validator("host")
    @classmethod
    def validate_optional_host(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if "://" in cleaned:
            raise ValueError("Enter only the IP address or hostname (without http:// or rtsp://)")
        if "/" in cleaned or " " in cleaned or "@" in cleaned:
            raise ValueError("Host must be a valid IP address or hostname")
        return cleaned


class DvrRuntimeStatus(BaseModel):
    device_id: str
    status: ConnectionState = "disconnected"
    is_connected: bool = False
    is_streaming: bool = False
    active_channel: Optional[int] = None
    active_stream: Optional[StreamType] = None
    error: Optional[str] = None
    started_at: Optional[str] = None
    frames_sent: int = 0
    ffmpeg_available: bool = False


class DvrDeviceResponse(BaseModel):
    id: str
    organization_id: Optional[str] = None
    name: str
    host: str
    http_port: int
    rtsp_port: int
    username: str
    has_password: bool = True
    channels: int
    default_stream: StreamType
    is_connected: bool
    status: ConnectionState = "disconnected"
    is_streaming: bool = False
    active_channel: Optional[int] = None
    active_stream: Optional[StreamType] = None
    error: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class DvrConnectResponse(BaseModel):
    device_id: str
    connected: bool
    status: ConnectionState
    message: str
    rtsp_reachable: bool
    http_reachable: bool
    ffmpeg_available: bool
    error: Optional[str] = None


class DvrHealthResponse(BaseModel):
    ffmpeg_available: bool
    ffmpeg_source: Optional[str] = None
    active_streams: int
    supported_streams: list[StreamType] = ["main", "sub"]
