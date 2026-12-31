"""
DriveGuard AI — RTSP + FFmpeg Live Stream Manager
Manages per-device FFmpeg subprocesses producing browser-compatible MJPEG frames.
Strictly isolated from AI detection pipelines. Never logs passwords or RTSP URLs.
"""
import logging
import re
import shutil
import subprocess
import tempfile
import threading
import time
from collections import deque
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Generator, Optional

from backend.app.dvr.rtsp import (
    build_hikvision_rtsp_url,
    find_ffmpeg_binary,
    format_ffmpeg_error,
    redact_sensitive,
)

logger = logging.getLogger("DriveGuardDVR")

JPEG_SOI = b"\xff\xd8"
JPEG_EOI = b"\xff\xd9"
STARTUP_TIMEOUT_SECONDS = 15.0
READ_CHUNK_SIZE = 16384
_HLS_SEGMENT_RE = re.compile(r"^seg_\d+\.ts$")


@dataclass
class DeviceRuntime:
    status: str = "disconnected"  # disconnected | connecting | connected | streaming | error
    is_connected: bool = False
    is_streaming: bool = False
    active_channel: Optional[int] = None
    active_stream: Optional[str] = None
    error: Optional[str] = None
    started_at: Optional[str] = None
    frames_sent: int = 0
    process: Optional[subprocess.Popen] = None
    stream_token: int = 0
    hls_dir: Optional[Path] = None


class DvrStreamManager:
    """Thread-safe manager for active Hikvision DVR FFmpeg streaming sessions."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._devices: Dict[str, DeviceRuntime] = {}
        self._hls_start_locks: Dict[str, threading.Lock] = {}

    def _get_hls_start_lock(self, device_id: str) -> threading.Lock:
        with self._lock:
            lock = self._hls_start_locks.get(device_id)
            if lock is None:
                lock = threading.Lock()
                self._hls_start_locks[device_id] = lock
            return lock

    def _get_or_create(self, device_id: str) -> DeviceRuntime:
        runtime = self._devices.get(device_id)
        if runtime is None:
            runtime = DeviceRuntime()
            self._devices[device_id] = runtime
        return runtime

    def get_status(self, device_id: str, db_connected: bool = False) -> dict:
        ffmpeg_bin, _ = find_ffmpeg_binary()
        with self._lock:
            rt = self._devices.get(device_id)
            if rt is None:
                return {
                    "device_id": device_id,
                    "status": "connected" if db_connected else "disconnected",
                    "is_connected": db_connected,
                    "is_streaming": False,
                    "active_channel": None,
                    "active_stream": None,
                    "error": None,
                    "started_at": None,
                    "frames_sent": 0,
                    "ffmpeg_available": ffmpeg_bin is not None,
                }
            return {
                "device_id": device_id,
                "status": rt.status,
                "is_connected": rt.is_connected or db_connected,
                "is_streaming": rt.is_streaming,
                "active_channel": rt.active_channel,
                "active_stream": rt.active_stream,
                "error": redact_sensitive(rt.error) if rt.error else None,
                "started_at": rt.started_at,
                "frames_sent": rt.frames_sent,
                "ffmpeg_available": ffmpeg_bin is not None,
            }

    def mark_connected(self, device_id: str) -> None:
        with self._lock:
            rt = self._get_or_create(device_id)
            rt.is_connected = True
            rt.error = None
            if not rt.is_streaming:
                rt.status = "connected"

    def mark_error(self, device_id: str, error_message: str, keep_connected: bool = False) -> None:
        safe_msg = redact_sensitive(error_message)
        with self._lock:
            rt = self._get_or_create(device_id)
            rt.error = safe_msg
            rt.is_connected = keep_connected
            if not rt.is_streaming:
                rt.status = "error"

    def stop_stream(self, device_id: str, mark_disconnected: bool = False) -> None:
        proc_to_stop: Optional[subprocess.Popen] = None
        hls_dir_to_clean: Optional[Path] = None
        with self._lock:
            rt = self._devices.get(device_id)
            if rt is None:
                if mark_disconnected:
                    new_rt = self._get_or_create(device_id)
                    new_rt.status = "disconnected"
                    new_rt.is_connected = False
                return
            proc_to_stop = rt.process
            hls_dir_to_clean = rt.hls_dir
            rt.process = None
            rt.hls_dir = None
            rt.stream_token += 1
            rt.is_streaming = False
            rt.active_channel = None
            rt.active_stream = None
            rt.started_at = None
            if mark_disconnected:
                rt.is_connected = False
                rt.status = "disconnected"
                rt.error = None
            elif rt.is_connected:
                rt.status = "connected"
            elif rt.status != "error":
                rt.status = "disconnected"

        self._terminate_process(proc_to_stop)
        if hls_dir_to_clean is not None:
            shutil.rmtree(hls_dir_to_clean, ignore_errors=True)

    def remove_device(self, device_id: str) -> None:
        self.stop_stream(device_id, mark_disconnected=True)
        with self._lock:
            self._devices.pop(device_id, None)

    def stop_all(self) -> None:
        with self._lock:
            device_ids = list(self._devices.keys())
        for device_id in device_ids:
            self.stop_stream(device_id, mark_disconnected=True)

    def active_stream_count(self) -> int:
        with self._lock:
            return sum(1 for rt in self._devices.values() if rt.is_streaming)

    @staticmethod
    def _terminate_process(proc: Optional[subprocess.Popen]) -> None:
        if proc is None:
            return
        try:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=2.0)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait(timeout=2.0)
        except Exception as exc:
            logger.debug("Error terminating FFmpeg process: %s", redact_sensitive(str(exc)))
        finally:
            for pipe in (proc.stdout, proc.stderr):
                if pipe is not None:
                    try:
                        pipe.close()
                    except Exception:
                        pass

    def _build_ffmpeg_command(self, ffmpeg_bin: str, rtsp_url: str, stream_type: str) -> list[str]:
        quality = "5" if stream_type == "main" else "7"
        fps = "15" if stream_type == "main" else "12"
        return [
            ffmpeg_bin,
            "-hide_banner",
            "-loglevel", "warning",
            "-rtsp_transport", "tcp",
            "-fflags", "nobuffer",
            "-flags", "low_delay",
            "-analyzeduration", "1000000",
            "-probesize", "1000000",
            "-i", rtsp_url,
            "-an",
            "-vcodec", "mjpeg",
            "-q:v", quality,
            "-r", fps,
            "-f", "image2pipe",
            "-",
        ]

    def _build_hls_command(
        self,
        ffmpeg_bin: str,
        rtsp_url: str,
        stream_type: str,
        hls_dir: Path,
    ) -> list[str]:
        fps_int = 15 if stream_type == "main" else 12
        fps = str(fps_int)
        gop = str(fps_int * 2)
        return [
            ffmpeg_bin,
            "-hide_banner",
            "-loglevel", "warning",
            "-rtsp_transport", "tcp",
            "-fflags", "nobuffer",
            "-flags", "low_delay",
            "-analyzeduration", "3000000",
            "-probesize", "3000000",
            "-i", rtsp_url,
            "-an",
            "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
            "-c:v", "libx264",
            "-preset", "ultrafast",
            "-tune", "zerolatency",
            "-pix_fmt", "yuv420p",
            "-r", fps,
            "-g", gop,
            "-sc_threshold", "0",
            "-f", "hls",
            "-hls_time", "2",
            "-hls_list_size", "6",
            "-hls_delete_threshold", "6",
            "-hls_flags", "delete_segments+omit_endlist+temp_file",
            "-hls_segment_filename", str(hls_dir / "seg_%05d.ts"),
            str(hls_dir / "index.m3u8"),
        ]

    def ensure_hls_stream(
        self,
        device_id: str,
        host: str,
        rtsp_port: int,
        username: str,
        password: str,
        channel: int,
        stream_type: str,
    ) -> Path:
        """
        Ensure an active FFmpeg HLS transcoding session exists for the given DVR channel
        and wait until the initial index.m3u8 playlist is ready.
        """
        start_lock = self._get_hls_start_lock(device_id)
        with start_lock:
            return self._ensure_hls_stream_locked(
                device_id=device_id,
                host=host,
                rtsp_port=rtsp_port,
                username=username,
                password=password,
                channel=channel,
                stream_type=stream_type,
            )

    def _ensure_hls_stream_locked(
        self,
        device_id: str,
        host: str,
        rtsp_port: int,
        username: str,
        password: str,
        channel: int,
        stream_type: str,
    ) -> Path:
        with self._lock:
            existing = self._devices.get(device_id)
            if (
                existing is not None
                and existing.hls_dir is not None
                and existing.hls_dir.is_dir()
                and existing.active_channel == channel
                and existing.active_stream == stream_type
                and existing.process is not None
                and existing.process.poll() is None
                and (existing.hls_dir / "index.m3u8").is_file()
            ):
                return existing.hls_dir

        ffmpeg_bin, source = find_ffmpeg_binary()
        if not ffmpeg_bin:
            msg = (
                "FFmpeg was not found. Install FFmpeg (or ffmpeg-static) or set the "
                "FFMPEG_PATH environment variable on the backend."
            )
            self.mark_error(device_id, msg, keep_connected=True)
            raise RuntimeError(msg)

        rtsp_url = build_hikvision_rtsp_url(
            host=host,
            rtsp_port=rtsp_port,
            username=username,
            password=password,
            channel=channel,
            stream_type=stream_type,
        )

        self.stop_stream(device_id, mark_disconnected=False)
        hls_dir = Path(tempfile.mkdtemp(prefix=f"dg_hls_{device_id}_"))

        logger.info(
            "Starting DVR HLS stream device=%s host=%s:%s ch=%s stream=%s ffmpeg=%s",
            device_id,
            host,
            rtsp_port,
            channel,
            stream_type,
            source,
        )

        cmd = self._build_hls_command(ffmpeg_bin, rtsp_url, stream_type, hls_dir)
        stderr_lines: deque[str] = deque(maxlen=40)

        try:
            proc = subprocess.Popen(
                cmd,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
            )
        except OSError as exc:
            shutil.rmtree(hls_dir, ignore_errors=True)
            msg = f"Failed to start FFmpeg process: {redact_sensitive(str(exc))}"
            self.mark_error(device_id, msg, keep_connected=True)
            raise RuntimeError(msg)

        with self._lock:
            rt = self._get_or_create(device_id)
            rt.stream_token += 1
            my_token = rt.stream_token
            rt.process = proc
            rt.hls_dir = hls_dir
            rt.is_connected = True
            rt.is_streaming = False
            rt.status = "connecting"
            rt.active_channel = channel
            rt.active_stream = stream_type
            rt.error = None
            rt.frames_sent = 0
            rt.started_at = datetime.now(timezone.utc).isoformat()

        def _drain_stderr() -> None:
            if proc.stderr is None:
                return
            try:
                for raw_line in iter(proc.stderr.readline, b""):
                    text = raw_line.decode("utf-8", errors="replace").strip()
                    if text:
                        stderr_lines.append(redact_sensitive(text))
            except Exception:
                pass

        stderr_thread = threading.Thread(target=_drain_stderr, daemon=True)
        stderr_thread.start()

        playlist_path = hls_dir / "index.m3u8"
        started_monotonic = time.monotonic()

        while True:
            with self._lock:
                current = self._devices.get(device_id)
                if current is None or current.stream_token != my_token:
                    raise RuntimeError("DVR stream was stopped before playback started.")

            if playlist_path.is_file() and playlist_path.stat().st_size > 0:
                content = playlist_path.read_text(encoding="utf-8", errors="ignore")
                if ".ts" in content:
                    with self._lock:
                        current = self._devices.get(device_id)
                        if current is not None and current.stream_token == my_token:
                            current.is_streaming = True
                            current.status = "streaming"
                            current.error = None
                    return hls_dir

            if proc.poll() is not None:
                stderr_thread.join(timeout=0.5)
                raw_stderr = "\n".join(stderr_lines)
                if raw_stderr:
                    logger.warning("FFmpeg HLS exited (rc=%s) device=%s: %s", proc.returncode, device_id, raw_stderr)
                msg = format_ffmpeg_error(raw_stderr)
                self._record_stream_failure(device_id, my_token, msg)
                self.stop_stream(device_id, mark_disconnected=False)
                raise RuntimeError(msg)

            if (time.monotonic() - started_monotonic) > STARTUP_TIMEOUT_SECONDS:
                stderr_thread.join(timeout=0.3)
                raw_stderr = "\n".join(stderr_lines)
                if raw_stderr:
                    logger.warning("FFmpeg HLS startup timeout device=%s: %s", device_id, raw_stderr)
                err_text = format_ffmpeg_error(raw_stderr)
                msg = f"Timed out waiting for live HLS video segment. {err_text}"
                self._record_stream_failure(device_id, my_token, msg)
                self.stop_stream(device_id, mark_disconnected=False)
                raise RuntimeError(msg)

            time.sleep(0.15)

    def get_hls_segment_path(self, device_id: str, segment: str) -> Optional[Path]:
        """Return a validated .ts segment path inside the active device HLS directory."""
        if not _HLS_SEGMENT_RE.match(segment):
            return None
        with self._lock:
            rt = self._devices.get(device_id)
            if rt is None or rt.hls_dir is None:
                return None
            candidate = rt.hls_dir / segment
            if candidate.is_file():
                rt.frames_sent += 1
                return candidate
            return None

    def stream_mjpeg(
        self,
        device_id: str,
        host: str,
        rtsp_port: int,
        username: str,
        password: str,
        channel: int,
        stream_type: str,
    ) -> Generator[bytes, None, None]:
        """
        Start FFmpeg for the given Hikvision DVR channel and yield multipart MJPEG frames.
        Stops any prior stream on the same device first so switching cameras is clean.
        """
        ffmpeg_bin, source = find_ffmpeg_binary()
        if not ffmpeg_bin:
            msg = (
                "FFmpeg was not found. Install FFmpeg (or ffmpeg-static) or set the "
                "FFMPEG_PATH environment variable on the backend."
            )
            self.mark_error(device_id, msg, keep_connected=True)
            raise RuntimeError(msg)

        rtsp_url = build_hikvision_rtsp_url(
            host=host,
            rtsp_port=rtsp_port,
            username=username,
            password=password,
            channel=channel,
            stream_type=stream_type,
        )

        self.stop_stream(device_id, mark_disconnected=False)

        # Log device/channel metadata only — never log credentials or full RTSP URL.
        logger.info(
            "Starting DVR stream device=%s host=%s:%s ch=%s stream=%s ffmpeg=%s",
            device_id,
            host,
            rtsp_port,
            channel,
            stream_type,
            source,
        )

        cmd = self._build_ffmpeg_command(ffmpeg_bin, rtsp_url, stream_type)
        stderr_lines: deque[str] = deque(maxlen=40)

        try:
            proc = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                bufsize=0,
            )
        except OSError as exc:
            msg = f"Failed to start FFmpeg process: {redact_sensitive(str(exc))}"
            self.mark_error(device_id, msg, keep_connected=True)
            raise RuntimeError(msg)

        with self._lock:
            rt = self._get_or_create(device_id)
            rt.stream_token += 1
            my_token = rt.stream_token
            rt.process = proc
            rt.is_connected = True
            rt.is_streaming = False
            rt.status = "connecting"
            rt.active_channel = channel
            rt.active_stream = stream_type
            rt.error = None
            rt.frames_sent = 0
            rt.started_at = datetime.now(timezone.utc).isoformat()

        def _drain_stderr() -> None:
            if proc.stderr is None:
                return
            try:
                for raw_line in iter(proc.stderr.readline, b""):
                    text = raw_line.decode("utf-8", errors="replace").strip()
                    if text:
                        stderr_lines.append(redact_sensitive(text))
            except Exception:
                pass

        stderr_thread = threading.Thread(target=_drain_stderr, daemon=True)
        stderr_thread.start()

        buffer = bytearray()
        got_first_frame = False
        started_monotonic = time.monotonic()

        try:
            assert proc.stdout is not None
            while True:
                with self._lock:
                    current = self._devices.get(device_id)
                    if current is None or current.stream_token != my_token:
                        break

                if not got_first_frame and (time.monotonic() - started_monotonic) > STARTUP_TIMEOUT_SECONDS:
                    err_text = format_ffmpeg_error("\n".join(stderr_lines))
                    msg = f"Timed out waiting for live video frame. {err_text}"
                    self._record_stream_failure(device_id, my_token, msg)
                    break

                chunk = proc.stdout.read(READ_CHUNK_SIZE)
                if not chunk:
                    if proc.poll() is not None and not got_first_frame:
                        stderr_thread.join(timeout=0.5)
                        msg = format_ffmpeg_error("\n".join(stderr_lines))
                        self._record_stream_failure(device_id, my_token, msg)
                    elif proc.poll() is not None:
                        stderr_thread.join(timeout=0.5)
                        if stderr_lines and proc.returncode not in (0, -15, 255):
                            msg = format_ffmpeg_error("\n".join(stderr_lines))
                            self._record_stream_failure(device_id, my_token, msg)
                    break

                buffer.extend(chunk)

                while True:
                    start_idx = buffer.find(JPEG_SOI)
                    if start_idx == -1:
                        if len(buffer) > 2 * 1024 * 1024:
                            buffer.clear()
                        break

                    end_idx = buffer.find(JPEG_EOI, start_idx + 2)
                    if end_idx == -1:
                        if start_idx > 0:
                            del buffer[:start_idx]
                        break

                    frame = bytes(buffer[start_idx:end_idx + 2])
                    del buffer[:end_idx + 2]

                    if not got_first_frame:
                        got_first_frame = True
                        with self._lock:
                            current = self._devices.get(device_id)
                            if current is not None and current.stream_token == my_token:
                                current.is_streaming = True
                                current.status = "streaming"
                                current.error = None

                    with self._lock:
                        current = self._devices.get(device_id)
                        if current is not None and current.stream_token == my_token:
                            current.frames_sent += 1
                        else:
                            return

                    yield (
                        b"--frame\r\n"
                        b"Content-Type: image/jpeg\r\n"
                        + f"Content-Length: {len(frame)}\r\n\r\n".encode("ascii")
                        + frame
                        + b"\r\n"
                    )
        finally:
            self._terminate_process(proc)
            with self._lock:
                current = self._devices.get(device_id)
                if current is not None and current.stream_token == my_token:
                    current.process = None
                    current.is_streaming = False
                    if current.status in ("connecting", "streaming"):
                        current.status = "connected" if current.is_connected else "disconnected"
                        current.active_channel = None
                        current.active_stream = None
                        current.started_at = None

    def _record_stream_failure(self, device_id: str, my_token: int, error_message: str) -> None:
        safe_msg = redact_sensitive(error_message)
        logger.warning("DVR stream error device=%s: %s", device_id, safe_msg)
        with self._lock:
            current = self._devices.get(device_id)
            if current is not None and current.stream_token == my_token:
                current.is_streaming = False
                current.status = "error"
                current.error = safe_msg
                current.active_channel = None
                current.active_stream = None
                current.started_at = None


stream_manager = DvrStreamManager()
