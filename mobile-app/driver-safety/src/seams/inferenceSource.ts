import type {
  AlertCategory,
  AlertSeverity,
  FrameObservation,
  InferenceMode,
  SafetyAlertMetadata,
} from '../domain/types';

export type InferenceConnectionState = 'connecting' | 'open' | 'reconnecting';

/** Server-side detector alert (phone YOLO / weapon YOLO) forwarded from FastAPI WS. */
export interface RemoteSafetyAlertEvent {
  category: AlertCategory;
  severity: AlertSeverity;
  title: string;
  description: string;
  confidence: number;
  metadata?: SafetyAlertMetadata;
}

export interface InferenceSourceCallbacks {
  onObservation: (observation: FrameObservation) => void;
  onError: (message: string) => void;
  onStatusChange?: (state: InferenceConnectionState, detail?: string) => void;
  /** One-shot alerts persisted by the FastAPI monitor (phone / weapon). */
  onRemoteAlert?: (event: RemoteSafetyAlertEvent) => void;
  onRemoteAlertCleared?: (category: AlertCategory) => void;
}

export interface InferenceStartOptions {
  sessionId?: string;
}

export interface InferenceSource {
  readonly mode: InferenceMode;
  readonly requiresNetwork: boolean;
  start(callbacks: InferenceSourceCallbacks, options?: InferenceStartOptions): Promise<void>;
  stop(): Promise<void>;
  pushFrame(observationOrBase64: FrameObservation | string): void;
  setTargetFps?(fps: number): void;
}

/**
 * Placeholder adapter when EXPO_PUBLIC_INFERENCE_MODE=on_device is set.
 * Transparently reports that an on-device MediaPipe/TFLite runtime is not bundled
 * in this Expo build rather than fabricating synthetic green safety scores.
 */
export class OnDeviceMediaPipeAdapter implements InferenceSource {
  public readonly mode: InferenceMode = 'on_device';
  public readonly requiresNetwork = false;
  private callbacks: InferenceSourceCallbacks | null = null;
  private active = false;

  async start(callbacks: InferenceSourceCallbacks): Promise<void> {
    this.callbacks = callbacks;
    this.active = true;
    this.callbacks.onError(
      'On-device AI model is not bundled in this build. Set EXPO_PUBLIC_INFERENCE_MODE=server to stream camera frames to the FastAPI MediaPipe backend.',
    );
  }

  async stop(): Promise<void> {
    this.active = false;
    this.callbacks = null;
  }

  pushFrame(_observationOrBase64: FrameObservation | string): void {
    if (!this.active || !this.callbacks) return;
    this.callbacks.onError(
      'On-device AI model is unavailable in this build. Switch EXPO_PUBLIC_INFERENCE_MODE=server.',
    );
  }
}

const WS_CONNECT_TIMEOUT_MS = 8_000;
const WS_MAX_RECONNECT_ATTEMPTS = 5;
const WS_BACKOFF_DELAYS_MS = [1000, 2000, 4000, 8000, 8000];

/**
 * Server WebSocket frame source.
 * Streams throttled JPEG frames (max 4 FPS) to FastAPI MediaPipe CV with
 * handshake timeouts, automatic exponential-backoff reconnect, and truthful error reporting.
 */
export class ServerWsFrameAdapter implements InferenceSource {
  public readonly mode: InferenceMode = 'server';
  public readonly requiresNetwork = true;
  private callbacks: InferenceSourceCallbacks | null = null;
  private socket: WebSocket | null = null;
  private minIntervalMs = 250; // 4 FPS cap
  private lastSentMs = 0;
  private active = false;
  private sessionId: string | undefined;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private connectTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly wsUrlFactory: (sessionId?: string) => Promise<string>;

  constructor(wsUrlFactory: (sessionId?: string) => Promise<string>) {
    this.wsUrlFactory = wsUrlFactory;
  }

  setTargetFps(fps: number): void {
    const safeFps = Math.max(1, Math.min(5, fps));
    this.minIntervalMs = Math.round(1000 / safeFps);
  }

  async start(callbacks: InferenceSourceCallbacks, options?: InferenceStartOptions): Promise<void> {
    this.clearTimers();
    this.callbacks = callbacks;
    this.active = true;
    this.sessionId = options?.sessionId ?? this.sessionId;
    this.reconnectAttempt = 0;
    await this.openSocket(false);
  }

  private async openSocket(isReconnect: boolean): Promise<void> {
    if (!this.active || !this.callbacks) return;
    this.clearTimers();
    this.closeCurrentSocket();

    this.callbacks.onStatusChange?.(
      isReconnect ? 'reconnecting' : 'connecting',
      isReconnect
        ? `Reconnecting to AI server (attempt ${this.reconnectAttempt}/${WS_MAX_RECONNECT_ATTEMPTS})...`
        : 'Connecting to backend AI monitoring server...',
    );

    try {
      const url = await this.wsUrlFactory(this.sessionId);
      if (!this.active) return;

      const ws = new WebSocket(url);
      this.socket = ws;

      this.connectTimer = setTimeout(() => {
        if (!this.active || this.socket !== ws) return;
        if (ws.readyState !== WebSocket.OPEN) {
          try {
            ws.close();
          } catch {
            // ignore
          }
          this.scheduleReconnect('AI server connection timed out (8s). Check backend IP & Wi-Fi.');
        }
      }, WS_CONNECT_TIMEOUT_MS);

      ws.onopen = () => {
        if (!this.active || this.socket !== ws) return;
        this.clearConnectTimer();
        this.reconnectAttempt = 0;
        this.callbacks?.onStatusChange?.('open', 'Connected to live AI server.');
      };

      ws.onmessage = (event) => {
        if (!this.active || !this.callbacks || this.socket !== ws) return;
        try {
          const payload = JSON.parse(String(event.data));
          if (payload?.type === 'metrics') {
            this.callbacks.onObservation({
              timestampMs: Date.now(),
              faceDetected: Boolean(payload.faceDetected),
              faceConfidence: Number(payload.faceConfidence ?? 0),
              ear: Number(payload.drowsiness?.ear ?? 0),
              mar: Number(payload.drowsiness?.mar ?? 0.18),
              yaw: Number(payload.distraction?.yaw ?? 0),
              pitch: Number(payload.distraction?.pitch ?? 0),
              roll: Number(payload.distraction?.roll ?? 0),
              isCorrupt: Boolean(payload.error),
              errorReason: payload.error ? String(payload.error) : undefined,
            });
            // Continuous clear when YOLO objects leave the cabin (server also sends alert_cleared)
            if (payload.phone && typeof payload.phone.detected === 'boolean' && !payload.phone.detected) {
              this.callbacks.onRemoteAlertCleared?.('phone');
            }
            if (payload.weapon && typeof payload.weapon.detected === 'boolean' && !payload.weapon.detected) {
              this.callbacks.onRemoteAlertCleared?.('weapon');
            }
          } else if (payload?.type === 'alert_created' && payload.alert) {
            const alert = payload.alert as Record<string, unknown>;
            const rawCat = String(alert.category ?? '');
            if (rawCat !== 'phone' && rawCat !== 'weapon') return;
            const rawSev = String(alert.severity ?? 'high');
            const severity: AlertSeverity =
              rawSev === 'low' || rawSev === 'medium' || rawSev === 'high' || rawSev === 'critical'
                ? rawSev
                : 'high';
            this.callbacks.onRemoteAlert?.({
              category: rawCat,
              severity,
              title: String(alert.title ?? (rawCat === 'weapon' ? 'Weapon Candidate' : 'Phone Detected')),
              description: String(alert.description ?? ''),
              confidence: Number(alert.confidence ?? 0.9),
              metadata: {
                objectClass: alert.objectClass ? String(alert.objectClass) : undefined,
                requiresVerification: rawCat === 'weapon' ? true : undefined,
              },
            });
          } else if (payload?.type === 'alert_cleared' && payload.category) {
            const cat = String(payload.category);
            if (cat === 'phone' || cat === 'weapon') {
              this.callbacks.onRemoteAlertCleared?.(cat);
            }
          } else if (payload?.type === 'error') {
            this.callbacks.onError(String(payload.message ?? 'Backend AI model processing error.'));
          }
        } catch {
          this.callbacks.onError('Malformed telemetry response received from AI server.');
        }
      };

      ws.onerror = () => {
        if (!this.active || this.socket !== ws) return;
        this.clearConnectTimer();
        this.scheduleReconnect('Unable to reach backend AI server. Check server status and network.');
      };

      ws.onclose = (ev) => {
        if (!this.active || this.socket !== ws) return;
        this.clearConnectTimer();
        const code = typeof ev?.code === 'number' ? ev.code : 0;
        if (code === 4001 || code === 4003) {
          this.callbacks?.onError('Monitoring stream authorization failed. Please sign in again.');
          return;
        }
        if (code === 4004) {
          this.callbacks?.onError('Remote driving session was closed or not found on server.');
          return;
        }
        this.scheduleReconnect('Backend AI connection lost. Attempting to reconnect...');
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start server AI stream.';
      this.scheduleReconnect(msg);
    }
  }

  private scheduleReconnect(reason: string): void {
    if (!this.active || !this.callbacks) return;
    if (this.reconnectTimer) return; // already scheduled

    if (this.reconnectAttempt >= WS_MAX_RECONNECT_ATTEMPTS) {
      this.callbacks.onError(`${reason} Tap Retry Connection to reconnect.`);
      return;
    }

    const delay = WS_BACKOFF_DELAYS_MS[this.reconnectAttempt] ?? 8000;
    this.reconnectAttempt += 1;
    this.callbacks.onStatusChange?.(
      'reconnecting',
      `${reason} Retrying in ${Math.round(delay / 1000)}s (${this.reconnectAttempt}/${WS_MAX_RECONNECT_ATTEMPTS})...`,
    );

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.active) return;
      void this.openSocket(true);
    }, delay);
  }

  private clearConnectTimer(): void {
    if (this.connectTimer) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearConnectTimer();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeCurrentSocket(): void {
    if (this.socket) {
      const prev = this.socket;
      this.socket = null;
      try {
        prev.onopen = null;
        prev.onmessage = null;
        prev.onerror = null;
        prev.onclose = null;
        prev.close();
      } catch {
        // Ignore close errors
      }
    }
  }

  async stop(): Promise<void> {
    this.active = false;
    this.callbacks = null;
    this.sessionId = undefined;
    this.reconnectAttempt = 0;
    this.clearTimers();
    this.closeCurrentSocket();
  }

  pushFrame(observationOrBase64: FrameObservation | string): void {
    if (!this.active || !this.callbacks) return;
    if (typeof observationOrBase64 !== 'string') {
      this.callbacks.onObservation(observationOrBase64);
      return;
    }
    const now = Date.now();
    if (now - this.lastSentMs < this.minIntervalMs) return;
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      // Do not overwrite active connecting/reconnecting status on every capture tick
      return;
    }
    this.lastSentMs = now;
    try {
      this.socket.send(JSON.stringify({ frame: observationOrBase64 }));
    } catch {
      this.scheduleReconnect('Failed to upload camera frame to AI server.');
    }
  }
}

/**
 * Deterministic test double for feeding synthetic frame observations across the InferenceSource seam.
 */
export class SyntheticFrameAdapter implements InferenceSource {
  public readonly mode: InferenceMode;
  public readonly requiresNetwork: boolean;
  private callbacks: InferenceSourceCallbacks | null = null;
  public targetFpsHistory: number[] = [];
  public startedSessionIds: (string | undefined)[] = [];

  constructor(mode: InferenceMode = 'on_device', requiresNetwork = false) {
    this.mode = mode;
    this.requiresNetwork = requiresNetwork;
  }

  async start(callbacks: InferenceSourceCallbacks, options?: InferenceStartOptions): Promise<void> {
    this.callbacks = callbacks;
    this.startedSessionIds.push(options?.sessionId);
    this.callbacks.onStatusChange?.('open');
  }

  async stop(): Promise<void> {
    this.callbacks = null;
  }

  setTargetFps(fps: number): void {
    this.targetFpsHistory.push(fps);
  }

  pushFrame(observationOrBase64: FrameObservation | string): void {
    if (!this.callbacks) return;
    if (typeof observationOrBase64 === 'string') {
      this.callbacks.onError(observationOrBase64);
      return;
    }
    this.callbacks.onObservation(observationOrBase64);
  }

  emitError(message: string): void {
    this.callbacks?.onError(message);
  }

  emitStatus(state: InferenceConnectionState, detail?: string): void {
    this.callbacks?.onStatusChange?.(state, detail);
  }
}
