import type { FrameObservation, InferenceMode } from '../domain/types';

export interface InferenceSourceCallbacks {
  onObservation: (observation: FrameObservation) => void;
  onError: (message: string) => void;
}

export interface InferenceSource {
  readonly mode: InferenceMode;
  readonly requiresNetwork: boolean;
  start(callbacks: InferenceSourceCallbacks): Promise<void>;
  stop(): Promise<void>;
  pushFrame(observationOrBase64: FrameObservation | string): void;
  setTargetFps?(fps: number): void;
}

/**
 * Default on-device inference source.
 * Consumes local facial-landmark observations produced by the camera pipeline without
 * streaming raw video frames off the device.
 */
export class OnDeviceMediaPipeAdapter implements InferenceSource {
  public readonly mode: InferenceMode = 'on_device';
  public readonly requiresNetwork = false;
  private callbacks: InferenceSourceCallbacks | null = null;
  private active = false;

  async start(callbacks: InferenceSourceCallbacks): Promise<void> {
    this.callbacks = callbacks;
    this.active = true;
  }

  async stop(): Promise<void> {
    this.active = false;
    this.callbacks = null;
  }

  pushFrame(observationOrBase64: FrameObservation | string): void {
    if (!this.active || !this.callbacks) return;
    if (typeof observationOrBase64 === 'string') {
      this.callbacks.onError('On-device inference requires structured landmark observations.');
      return;
    }
    this.callbacks.onObservation(observationOrBase64);
  }
}

/**
 * Env-switchable server WebSocket frame source.
 * Throttles uploads (max 4 FPS) so cellular bandwidth and battery stay bounded when selected.
 */
export class ServerWsFrameAdapter implements InferenceSource {
  public readonly mode: InferenceMode = 'server';
  public readonly requiresNetwork = true;
  private callbacks: InferenceSourceCallbacks | null = null;
  private socket: WebSocket | null = null;
  private minIntervalMs = 250; // 4 FPS cap
  private lastSentMs = 0;
  private active = false;

  private readonly wsUrlFactory: () => Promise<string>;

  constructor(wsUrlFactory: () => Promise<string>) {
    this.wsUrlFactory = wsUrlFactory;
  }

  setTargetFps(fps: number): void {
    const safeFps = Math.max(1, Math.min(5, fps));
    this.minIntervalMs = Math.round(1000 / safeFps);
  }

  async start(callbacks: InferenceSourceCallbacks): Promise<void> {
    this.callbacks = callbacks;
    this.active = true;
    try {
      const url = await this.wsUrlFactory();
      const ws = new WebSocket(url);
      this.socket = ws;

      ws.onmessage = (event) => {
        if (!this.active || !this.callbacks) return;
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
          } else if (payload?.type === 'error') {
            this.callbacks.onError(String(payload.message ?? 'Server inference error'));
          }
        } catch {
          this.callbacks.onError('Malformed telemetry response from server.');
        }
      };

      ws.onerror = () => {
        this.callbacks?.onError('Server inference connection failed.');
      };

      ws.onclose = () => {
        if (this.active) {
          this.callbacks?.onError('Server inference stream disconnected.');
        }
      };
    } catch (err) {
      this.callbacks?.onError(err instanceof Error ? err.message : 'Unable to start server stream.');
    }
  }

  async stop(): Promise<void> {
    this.active = false;
    this.callbacks = null;
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
        // Ignore close errors
      }
      this.socket = null;
    }
  }

  pushFrame(observationOrBase64: FrameObservation | string): void {
    if (!this.active || !this.callbacks) return;
    if (typeof observationOrBase64 !== 'string') {
      // Allow structured fallback if caller provides observation directly
      this.callbacks.onObservation(observationOrBase64);
      return;
    }
    const now = Date.now();
    if (now - this.lastSentMs < this.minIntervalMs) return;
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      this.callbacks.onError('Server inference offline — cannot upload frame.');
      return;
    }
    this.lastSentMs = now;
    this.socket.send(JSON.stringify({ frame: observationOrBase64 }));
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

  constructor(mode: InferenceMode = 'on_device', requiresNetwork = false) {
    this.mode = mode;
    this.requiresNetwork = requiresNetwork;
  }

  async start(callbacks: InferenceSourceCallbacks): Promise<void> {
    this.callbacks = callbacks;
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
}
