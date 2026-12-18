'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, RefreshCw } from 'lucide-react';
import { superadminApi } from '@/lib/superadminApi';
import { useCameraManager } from '@/lib/useCameraManager';

type LabMetrics = {
  faceDetected?: boolean;
  safetyScore?: number;
  safetyState?: string;
  fps?: number;
  latencyMs?: number;
  error?: string;
  drowsiness?: { status?: string; ear?: number; eyeState?: string; active?: boolean };
  distraction?: { status?: string; yaw?: number; pitch?: number; headPose?: string; active?: boolean };
  phone?: {
    detected?: boolean;
    status?: string;
    confidence?: number;
    available?: boolean;
    modelInfo?: string | null;
    boundingBox?: { x: number; y: number; width: number; height: number } | null;
  };
  weapon?: {
    detected?: boolean;
    status?: string;
    objectClass?: string | null;
    confidence?: number;
    available?: boolean;
    modelInfo?: string | null;
    boundingBox?: { x: number; y: number; width: number; height: number } | null;
  };
};

function wsBase(): string {
  if (typeof window === 'undefined') return 'ws://localhost:8000';
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = window.location.hostname === 'localhost' ? 'localhost:8000' : window.location.host;
  return `${proto}//${host}`;
}

export function AiLiveLab() {
  const [running, setRunning] = useState(false);
  const [wsState, setWsState] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [metrics, setMetrics] = useState<LabMetrics | null>(null);
  const [labNote, setLabNote] = useState('Start camera to test AI without creating a drive session.');
  const [error, setError] = useState('');
  const wsRef = useRef<WebSocket | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);

  const {
    devices,
    selectedCameraId,
    status,
    statusMessage,
    cameraError,
    videoRef,
    switchCamera,
    refreshCameras,
  } = useCameraManager({ isMonitoring: running });

  const stopLab = useCallback(() => {
    setRunning(false);
    setWsState('idle');
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        /* ignore */
      }
      wsRef.current = null;
    }
  }, []);

  const startLab = useCallback(async () => {
    setError('');
    const token = superadminApi.getAccessToken();
    if (!token) {
      setError('Superadmin token missing. Sign in again.');
      return;
    }

    setRunning(true);
    setWsState('connecting');
    setLabNote('Connecting AI Lab WebSocket…');

    const ws = new WebSocket(`${wsBase()}/ws/superadmin/ai-lab?token=${encodeURIComponent(token)}`);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsState('live');
      setLabNote('AI Lab live — frames are evaluated; nothing is saved to alerts/sessions.');
    };
    ws.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.type === 'lab_ready') {
          setLabNote(String(data.message || 'Lab ready'));
          return;
        }
        if (data.type === 'metrics') {
          setMetrics(data);
        }
      } catch {
        /* ignore */
      }
    };
    ws.onerror = () => {
      setWsState('error');
      setError('WebSocket error. Is the FastAPI backend running?');
    };
    ws.onclose = () => {
      setWsState('idle');
      setRunning(false);
      wsRef.current = null;
    };
  }, []);

  // Capture + send frames while running
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const ws = wsRef.current;
      if (!video || !canvas || !ws || ws.readyState !== WebSocket.OPEN) return;
      if (video.readyState < 2) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      canvas.width = 640;
      canvas.height = 360;
      ctx.drawImage(video, 0, 0, 640, 360);
      const frame = canvas.toDataURL('image/jpeg', 0.7);
      ws.send(JSON.stringify({ frame }));
    }, 220);
    return () => window.clearInterval(timer);
  }, [running, videoRef]);

  // Overlay boxes
  useEffect(() => {
    const canvas = overlayRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!metrics) return;

    const drawBox = (
      box: { x: number; y: number; width: number; height: number } | null | undefined,
      color: string,
      label: string,
    ) => {
      if (!box) return;
      // Lab frames are 640x360; detector boxes are in that pixel space roughly
      const scaleX = w / 640;
      const scaleY = h / 360;
      const x = box.x * scaleX;
      const y = box.y * scaleY;
      const bw = box.width * scaleX;
      const bh = box.height * scaleY;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, bw, bh);
      ctx.fillStyle = color;
      ctx.font = '12px monospace';
      ctx.fillText(label, x + 4, Math.max(14, y - 4));
    };

    if (metrics.phone?.detected) {
      drawBox(metrics.phone.boundingBox, '#f59e0b', metrics.phone.status || 'PHONE');
    }
    if (metrics.weapon?.detected) {
      drawBox(
        metrics.weapon.boundingBox,
        '#f43f5e',
        `${metrics.weapon.objectClass || 'THREAT'} ${Math.round((metrics.weapon.confidence || 0) * 100)}%`,
      );
    }
  }, [metrics, videoRef]);

  useEffect(() => () => stopLab(), [stopLab]);

  return (
    <div className="sa-lab">
      <div className="sa-card" style={{ marginBottom: 16 }}>
        <h3>Live AI Lab</h3>
        <p className="sa-muted" style={{ marginBottom: 12 }}>
          Turn on your camera and stream frames to the same MediaPipe + phone YOLO + weapon YOLO stack.
          No drive session is created and alerts are not persisted — safe for threshold tuning.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          {!running ? (
            <button type="button" className="sa-btn sa-btn-primary" onClick={startLab}>
              <Camera size={14} />
              Start live test
            </button>
          ) : (
            <button type="button" className="sa-btn sa-btn-danger" onClick={stopLab}>
              <CameraOff size={14} />
              Stop
            </button>
          )}
          <button type="button" className="sa-btn" onClick={() => refreshCameras()} disabled={running && status === 'switching'}>
            <RefreshCw size={14} />
            Refresh cameras
          </button>
          <select
            className="sa-select"
            style={{ maxWidth: 280 }}
            value={selectedCameraId}
            onChange={(e) => switchCamera(e.target.value)}
            disabled={!devices.length}
          >
            {devices.length === 0 && <option value="">No cameras yet</option>}
            {devices.map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label}
              </option>
            ))}
          </select>
          <span className={`sa-badge ${wsState === 'live' ? 'sa-badge-ok' : 'sa-badge-warn'}`}>
            WS: {wsState}
          </span>
          <span className="sa-muted sa-mono">{statusMessage || status}</span>
        </div>
        {(error || cameraError) && (
          <div className="sa-error" style={{ marginTop: 12 }}>
            {error || cameraError}
          </div>
        )}
        <div className="sa-muted" style={{ marginTop: 10 }}>{labNote}</div>
      </div>

      <div className="sa-grid sa-grid-2">
        <div className="sa-card sa-lab-stage">
          <div className="sa-lab-video-wrap">
            <video
              ref={videoRef as React.RefObject<HTMLVideoElement>}
              muted
              playsInline
              autoPlay
              className="sa-lab-video"
            />
            <canvas ref={overlayRef} className="sa-lab-overlay" width={640} height={360} />
            <canvas ref={canvasRef} className="sa-lab-capture" width={640} height={360} />
            {!running && <div className="sa-lab-idle">Camera standby</div>}
          </div>
        </div>

        <div className="sa-card">
          <h3>Live readouts</h3>
          {!metrics ? (
            <div className="sa-empty">Start the lab to see EAR, head pose, phone, and weapon outputs.</div>
          ) : (
            <div className="sa-lab-metrics">
              <div className="sa-lab-metric">
                <span>Safety</span>
                <strong>
                  {metrics.safetyScore ?? '—'} · {metrics.safetyState || '—'}
                </strong>
              </div>
              <div className="sa-lab-metric">
                <span>Face</span>
                <strong>{metrics.faceDetected ? 'locked' : 'searching'}</strong>
              </div>
              <div className="sa-lab-metric">
                <span>FPS / latency</span>
                <strong>
                  {Number(metrics.fps || 0).toFixed(1)} · {metrics.latencyMs ?? 0} ms
                </strong>
              </div>
              <div className="sa-lab-metric">
                <span>Drowsiness</span>
                <strong>
                  {metrics.drowsiness?.status || '—'}
                  {typeof metrics.drowsiness?.ear === 'number' ? ` · EAR ${metrics.drowsiness.ear.toFixed(3)}` : ''}
                </strong>
              </div>
              <div className="sa-lab-metric">
                <span>Distraction</span>
                <strong>
                  {metrics.distraction?.status || '—'}
                  {typeof metrics.distraction?.yaw === 'number'
                    ? ` · yaw ${metrics.distraction.yaw.toFixed(1)}° pitch ${Number(metrics.distraction.pitch || 0).toFixed(1)}°`
                    : ''}
                </strong>
              </div>
              <div className="sa-lab-metric">
                <span>Phone YOLO</span>
                <strong>
                  {!metrics.phone?.available
                    ? 'unavailable'
                    : metrics.phone?.detected
                    ? `${metrics.phone.status} (${Math.round((metrics.phone.confidence || 0) * 100)}%)`
                    : metrics.phone?.status || 'CLEAR'}
                </strong>
              </div>
              <div className="sa-lab-metric">
                <span>Weapon YOLO</span>
                <strong>
                  {!metrics.weapon?.available
                    ? 'unavailable'
                    : metrics.weapon?.detected
                    ? `${metrics.weapon.objectClass || 'candidate'} (${Math.round((metrics.weapon.confidence || 0) * 100)}%)`
                    : metrics.weapon?.status || 'CABIN CLEAR'}
                </strong>
              </div>
              {(metrics.phone?.modelInfo || metrics.weapon?.modelInfo) && (
                <div className="sa-muted sa-mono" style={{ marginTop: 8 }}>
                  {[metrics.phone?.modelInfo, metrics.weapon?.modelInfo]
                    .filter(Boolean)
                    .filter((v, i, a) => a.indexOf(v) === i)
                    .join(' · ')}
                </div>
              )}
              {metrics.error && <div className="sa-error" style={{ marginTop: 8 }}>{metrics.error}</div>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
