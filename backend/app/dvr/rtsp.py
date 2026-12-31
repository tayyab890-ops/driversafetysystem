"""
DriveGuard AI — Hikvision RTSP URL Builder, Connectivity Check & FFmpeg Locator
Supports system FFmpeg, FFMPEG_PATH env var, and ffmpeg-static binaries.
Never exposes passwords or full RTSP URLs in logs or error messages.
"""
import os
import re
import shutil
import socket
from pathlib import Path
from typing import Optional, Tuple
from urllib.parse import quote


_RTSP_URL_PATTERN = re.compile(r"rtsp://\S+", re.IGNORECASE)


def build_hikvision_rtsp_url(
    host: str,
    rtsp_port: int,
    username: str,
    password: str,
    channel: int = 1,
    stream_type: str = "sub",
) -> str:
    """
    Build a standard Hikvision RTSP URL:
      rtsp://<user>:<pass>@<host>:<port>/Streaming/Channels/<ch>0<1|2>
    Channel stream code:
      - 'main' -> 1 (e.g. CH 1 main = 101, CH 4 main = 401)
      - 'sub'  -> 2 (e.g. CH 1 sub  = 102, CH 4 sub  = 402)
    """
    if channel < 1 or channel > 32:
        raise ValueError("Channel must be between 1 and 32")
    if stream_type not in ("main", "sub"):
        raise ValueError("Stream type must be 'main' or 'sub'")

    stream_code = 1 if stream_type == "main" else 2
    hik_channel_id = channel * 100 + stream_code

    encoded_user = quote(username, safe="")
    encoded_pass = quote(password, safe="")

    clean_host = host.strip()
    if ":" in clean_host and not clean_host.startswith("["):
        clean_host = f"[{clean_host}]"

    return f"rtsp://{encoded_user}:{encoded_pass}@{clean_host}:{rtsp_port}/Streaming/Channels/{hik_channel_id}"


def redact_sensitive(text: str) -> str:
    """Remove any full RTSP URLs (and embedded credentials) from logs or errors."""
    if not text:
        return ""
    return _RTSP_URL_PATTERN.sub("[rtsp-url-redacted]", text)


def find_ffmpeg_binary() -> Tuple[Optional[str], Optional[str]]:
    """
    Locate an FFmpeg executable in priority order:
      1. FFMPEG_PATH environment variable
      2. System PATH (shutil.which)
      3. FFMPEG_STATIC_PATH environment variable
      4. Common ffmpeg-static package paths inside the repository (web-app/node_modules, etc.)
    Returns (absolute_path, source_label) or (None, None).
    """
    exe_name = "ffmpeg.exe" if os.name == "nt" else "ffmpeg"

    env_path = os.getenv("FFMPEG_PATH")
    if env_path and Path(env_path).is_file():
        return str(Path(env_path).resolve()), "env:FFMPEG_PATH"

    which_path = shutil.which("ffmpeg")
    if which_path:
        return which_path, "system:PATH"

    static_env = os.getenv("FFMPEG_STATIC_PATH")
    if static_env and Path(static_env).is_file():
        return str(Path(static_env).resolve()), "env:FFMPEG_STATIC_PATH"

    repo_root = Path(__file__).resolve().parents[3]
    candidates = [
        repo_root / "node_modules" / "ffmpeg-static" / exe_name,
        repo_root / "web-app" / "node_modules" / "ffmpeg-static" / exe_name,
        repo_root / "backend" / "bin" / exe_name,
        repo_root / "backend" / "app" / "dvr" / "bin" / exe_name,
    ]
    for candidate in candidates:
        if candidate.is_file():
            return str(candidate.resolve()), f"ffmpeg-static:{candidate.parent.name}"

    if os.name == "nt":
        local_appdata = os.getenv("LOCALAPPDATA")
        if local_appdata:
            winget_link = Path(local_appdata) / "Microsoft" / "WinGet" / "Links" / exe_name
            if winget_link.is_file():
                return str(winget_link.resolve()), "winget:Links"
            winget_pkgs = Path(local_appdata) / "Microsoft" / "WinGet" / "Packages"
            if winget_pkgs.is_dir():
                for match in winget_pkgs.glob(f"*{os.sep}**{os.sep}{exe_name}"):
                    if match.is_file():
                        return str(match.resolve()), "winget:Packages"

    return None, None


def check_tcp_connectivity(host: str, port: int, timeout: float = 4.0) -> Tuple[bool, Optional[str]]:
    """Verify TCP reachability to the DVR host and port."""
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True, None
    except socket.gaierror:
        return False, f"Cannot resolve hostname '{host}'. Check the IP address or hostname."
    except socket.timeout:
        return False, f"Connection timed out reaching {host}:{port}. Verify the DVR is powered on and reachable."
    except ConnectionRefusedError:
        return False, f"Connection refused on {host}:{port}. Check the port number and DVR network settings."
    except OSError as exc:
        return False, f"Network error connecting to {host}:{port}: {exc.strerror or str(exc)}"


def probe_rtsp_options(
    host: str,
    rtsp_port: int,
    channel: int = 1,
    stream_type: str = "sub",
    timeout: float = 4.0,
) -> Tuple[bool, Optional[str]]:
    """
    Send a lightweight RTSP OPTIONS handshake (no credentials transmitted) to verify
    the target port responds like an RTSP server.
    """
    stream_code = 1 if stream_type == "main" else 2
    hik_channel_id = channel * 100 + stream_code
    clean_host = f"[{host}]" if ":" in host and not host.startswith("[") else host
    request = (
        f"OPTIONS rtsp://{clean_host}:{rtsp_port}/Streaming/Channels/{hik_channel_id} RTSP/1.0\r\n"
        f"CSeq: 1\r\n"
        f"User-Agent: DriveGuard-DVR\r\n\r\n"
    ).encode("ascii", errors="ignore")

    try:
        with socket.create_connection((host, rtsp_port), timeout=timeout) as sock:
            sock.settimeout(timeout)
            sock.sendall(request)
            response = sock.recv(1024).decode("utf-8", errors="ignore")
            if not response:
                return False, "RTSP port opened, but the DVR closed the connection without responding."
            first_line = response.splitlines()[0].strip()
            if first_line.startswith("RTSP/1."):
                return True, None
            return False, f"Port {rtsp_port} responded with unexpected protocol: {redact_sensitive(first_line)}"
    except socket.timeout:
        return False, f"Timed out waiting for RTSP handshake from {host}:{rtsp_port}."
    except OSError as exc:
        return False, f"RTSP handshake failed on {host}:{rtsp_port}: {exc.strerror or str(exc)}"


def format_ffmpeg_error(stderr_text: str) -> str:
    """Translate raw FFmpeg stderr output into a concise, redacted user-facing message."""
    lowered = stderr_text.lower()
    if "401 unauthorized" in lowered or "authorization failed" in lowered:
        return "Authentication failed (401 Unauthorized). Check the DVR username and password."
    if "404 not found" in lowered or "stream not found" in lowered:
        return "Camera channel or stream not found (404). Verify the channel number and stream type."
    if "connection refused" in lowered:
        return "DVR refused the RTSP connection. Verify the RTSP port and ensure RTSP is enabled on the DVR."
    if "connection timed out" in lowered or "timed out" in lowered:
        return "RTSP connection timed out. Check that the DVR is reachable on this network."
    if "network is unreachable" in lowered or "no route to host" in lowered:
        return "Network unreachable. Check the DVR IP address, subnet, or VPN/router settings."
    if "invalid data found" in lowered:
        return "Received invalid video stream data from DVR. Try switching between Main stream and Substream."
    if "403 forbidden" in lowered:
        return "Access denied by DVR (403 Forbidden). Check user permissions on the Hikvision device."

    lines = [line.strip() for line in stderr_text.splitlines() if line.strip()]
    if not lines:
        return "FFmpeg exited unexpectedly while reading the RTSP stream."
    return redact_sensitive(lines[-1])[:240]
