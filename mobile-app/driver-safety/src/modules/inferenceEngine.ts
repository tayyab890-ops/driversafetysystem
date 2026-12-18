import {
  DEFAULT_DRIVER_PREFERENCES,
  DEFAULT_FLEET_POLICY_BOUNDS,
  RECOMMENDED_AI_ENGINE,
  clampThresholdsToPolicy,
  safetyStateFromScore,
} from '../domain/defaults';
import type {
  AiEngineConfig,
  AiEngineModules,
  AlertCategory,
  AlertSeverity,
  CalibrationBaseline,
  DetectionThresholds,
  DriverPreferences,
  EyeStatus,
  FleetPolicyBounds,
  FrameObservation,
  HeadPoseLabel,
  InferenceMode,
  InferenceSnapshot,
  SafetyAlertMetadata,
} from '../domain/types';
import type { DevicePlatform, ThermalState } from '../seams/devicePlatform';
import type {
  InferenceConnectionState,
  InferenceSource,
  InferenceStartOptions,
} from '../seams/inferenceSource';

export interface EmittedSafetyEvent {
  category: AlertCategory;
  severity: AlertSeverity;
  title: string;
  description: string;
  confidence: number;
  metadata: SafetyAlertMetadata;
}

export interface InferenceEngineCallbacks {
  onSnapshot?: (snapshot: InferenceSnapshot) => void;
  onAlert?: (event: EmittedSafetyEvent) => void;
  onAlertCleared?: (category: AlertCategory) => void;
}

const YAWN_MAR_FALLBACK = RECOMMENDED_AI_ENGINE.thresholds.marYawnThreshold;

const CALIBRATION_DURATION_MS = 1800;
const CALIBRATION_MIN_SAMPLES = 4;
const YAWN_DURATION_MS = 1200;
const DEFAULT_TARGET_FPS = 15;
const THROTTLED_TARGET_FPS = 8;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export class InferenceEngine {
  private callbacks: InferenceEngineCallbacks = {};
  private driverPreferences: DriverPreferences = { ...DEFAULT_DRIVER_PREFERENCES };
  private thresholds: DetectionThresholds = { ...DEFAULT_DRIVER_PREFERENCES.thresholds };
  private bounds: FleetPolicyBounds = { ...DEFAULT_FLEET_POLICY_BOUNDS };
  private platformConfig: AiEngineConfig | null = null;
  private modules: AiEngineModules = { ...RECOMMENDED_AI_ENGINE.modules };
  private marYawnThreshold = YAWN_MAR_FALLBACK;
  private baseline: CalibrationBaseline | null = null;
  private snapshot: InferenceSnapshot;
  private thermalUnsub: (() => void) | null = null;
  private lastStartOptions: InferenceStartOptions | undefined;
  private startedAtMs: number | null = null;

  // Calibration accumulators
  private calibrationStartMs: number | null = null;
  private calEarSamples: number[] = [];
  private calYawSamples: number[] = [];
  private calPitchSamples: number[] = [];

  // Elapsed-millisecond hazard timers (invariant to FPS changes)
  private drowsyStartMs: number | null = null;
  private drowsyFired = false;
  private microsleepFired = false;

  private distractStartMs: number | null = null;
  private distractFired = false;

  private absentStartMs: number | null = null;
  private absentFired = false;

  private yawnStartMs: number | null = null;

  /** Server YOLO detectors (phone / weapon) — audio/UI only; DB write already done on FastAPI. */
  private phoneRemoteActive = false;
  private weaponRemoteActive = false;

  private readonly source: InferenceSource;
  private readonly platform: DevicePlatform;

  constructor(source: InferenceSource, platform: DevicePlatform) {
    this.source = source;
    this.platform = platform;
    this.snapshot = this.createInitialSnapshot();
  }

  private createInitialSnapshot(): InferenceSnapshot {
    return {
      isRunning: false,
      isPaused: false,
      isCalibrating: false,
      calibrationProgress: 0,
      baseline: this.baseline,
      mode: this.source.mode,
      targetFps: DEFAULT_TARGET_FPS,
      thermalThrottled: false,
      sensorStatus: 'ready',
      sensorError: undefined,
      lastFrameAtMs: null,
      safetyScore: null,
      safetyState: 'normal',
      statusHeadline: 'Ready to Start',
      statusDetail: 'Mount your device and confirm camera framing.',
      eyeStatus: 'open',
      headPose: 'forward',
      ear: 0,
      yaw: 0,
      pitch: 0,
      faceDetected: false,
      faceConfidence: 0,
      yawnDetected: false,
    };
  }

  getSnapshot(): InferenceSnapshot {
    return this.snapshot;
  }

  getResolvedThresholds(): DetectionThresholds {
    return { ...this.thresholds };
  }

  getLiveEngineConfig(): AiEngineConfig | null {
    return this.platformConfig;
  }

  subscribe(callbacks: InferenceEngineCallbacks): () => void {
    this.callbacks = callbacks;
    return () => {
      this.callbacks = {};
    };
  }

  async start(
    bounds: FleetPolicyBounds = DEFAULT_FLEET_POLICY_BOUNDS,
    preferences: DriverPreferences = DEFAULT_DRIVER_PREFERENCES,
    callbacks?: InferenceEngineCallbacks,
    options?: InferenceStartOptions,
    platformConfig?: AiEngineConfig | null,
  ): Promise<void> {
    if (callbacks) {
      this.callbacks = callbacks;
    }
    this.bounds = bounds;
    this.driverPreferences = preferences;
    this.thresholds = clampThresholdsToPolicy(preferences.thresholds, bounds);
    this.applyPlatformConfig(platformConfig ?? null);
    this.lastStartOptions = options;
    this.startedAtMs = Date.now();
    this.resetTimers();

    const thermal = this.platform.getThermalState();
    const throttled = thermal === 'serious' || thermal === 'critical';
    const targetFps = throttled ? THROTTLED_TARGET_FPS : DEFAULT_TARGET_FPS;

    this.thermalUnsub?.();
    this.thermalUnsub = this.platform.subscribeThermalState((nextThermal) => {
      this.handleThermalChange(nextThermal);
    });

    const needsCalibration = this.baseline === null;
    this.snapshot = {
      ...this.createInitialSnapshot(),
      isRunning: true,
      isPaused: false,
      isCalibrating: needsCalibration,
      calibrationProgress: needsCalibration ? 0 : 1,
      baseline: this.baseline,
      mode: this.source.mode,
      targetFps,
      thermalThrottled: throttled,
      sensorStatus: this.source.requiresNetwork ? 'connecting' : needsCalibration ? 'calibrating' : 'active',
      safetyScore: null,
      statusHeadline: this.source.requiresNetwork
        ? 'Connecting to AI Server'
        : needsCalibration
          ? 'Calibrating'
          : 'Starting Sensor',
      statusDetail: this.source.requiresNetwork
        ? 'Establishing live monitoring link...'
        : needsCalibration
          ? 'Look straight ahead for 2 seconds.'
          : 'Waiting for first verified frame.',
    };
    this.emitSnapshot();

    // Start source AFTER setting isRunning=true so immediate synchronous errors
    // (such as unbundled on_device mode) update the snapshot truthfully instead of being overwritten!
    await this.source.start(
      {
        onObservation: (obs) => this.ingestFrame(obs),
        onError: (msg) => this.handleSourceError(msg),
        onStatusChange: (state, detail) => this.handleConnectionStatus(state, detail),
        onRemoteAlert: (ev) => this.handleRemoteAlert(ev),
        onRemoteAlertCleared: (category) => this.handleRemoteAlertCleared(category),
      },
      options,
    );
    this.source.setTargetFps?.(targetFps);
  }

  updatePreferences(preferences: DriverPreferences): void {
    this.driverPreferences = preferences;
    if (this.platformConfig?.source === 'platform') return;
    this.thresholds = clampThresholdsToPolicy(preferences.thresholds, this.bounds);
  }

  /**
   * Platform config wins over driver sensitivity presets.
   * Pass null when the backend cannot be read; presets stay as the offline fallback.
   */
  applyPlatformConfig(config: AiEngineConfig | null): void {
    if (!config || config.source !== 'platform') {
      this.platformConfig = null;
      this.modules = { ...RECOMMENDED_AI_ENGINE.modules };
      this.marYawnThreshold = YAWN_MAR_FALLBACK;
      this.thresholds = clampThresholdsToPolicy(this.driverPreferences.thresholds, this.bounds);
      return;
    }

    this.platformConfig = config;
    this.modules = { ...config.modules };
    this.marYawnThreshold = config.thresholds.marYawnThreshold;
    this.thresholds = {
      ...this.thresholds,
      earThreshold: config.thresholds.earDrowsinessThreshold,
      yawDegrees: config.thresholds.headYawOffroadThreshold,
      pitchDownDegrees: config.thresholds.headPitchDownwardThreshold,
    };
    if (!this.modules.drowsinessEnabled) this.clearDrowsinessTimer();
    if (!this.modules.distractionEnabled) this.clearDistractionTimer();
    if (!this.modules.phoneDetectionEnabled) this.handleRemoteAlertCleared('phone');
    if (!this.modules.weaponDetectionEnabled) this.handleRemoteAlertCleared('weapon');
  }

  recalibrate(): void {
    this.baseline = null;
    this.calibrationStartMs = null;
    this.calEarSamples = [];
    this.calYawSamples = [];
    this.calPitchSamples = [];
    this.resetTimers();
    this.snapshot = {
      ...this.snapshot,
      isCalibrating: true,
      calibrationProgress: 0,
      baseline: null,
      sensorStatus: 'calibrating',
      sensorError: undefined,
      safetyScore: null,
      statusHeadline: 'Calibrating',
      statusDetail: 'Look straight ahead for 2 seconds.',
    };
    this.emitSnapshot();
  }

  pause(): void {
    if (!this.snapshot.isRunning) return;
    this.resetTimers();
    this.snapshot = {
      ...this.snapshot,
      isPaused: true,
      sensorStatus: 'paused',
      statusHeadline: 'Paused',
      statusDetail: 'Camera capture and alerts paused.',
    };
    this.emitSnapshot();
  }

  resume(): void {
    if (!this.snapshot.isRunning) return;
    this.resetTimers();
    this.startedAtMs = Date.now();
    const calibrating = this.baseline === null;
    this.snapshot = {
      ...this.snapshot,
      isPaused: false,
      sensorStatus: calibrating ? 'calibrating' : 'active',
      sensorError: undefined,
      statusHeadline: calibrating ? 'Calibrating' : 'Focused',
      statusDetail: calibrating ? 'Look straight ahead for 2 seconds.' : 'Monitoring active.',
    };
    this.emitSnapshot();
  }

  async stop(): Promise<void> {
    this.thermalUnsub?.();
    this.thermalUnsub = null;
    await this.source.stop();
    this.baseline = null;
    this.startedAtMs = null;
    this.lastStartOptions = undefined;
    this.calibrationStartMs = null;
    this.calEarSamples = [];
    this.calYawSamples = [];
    this.calPitchSamples = [];
    this.resetTimers();
    this.snapshot = this.createInitialSnapshot();
    this.emitSnapshot();
  }

  /**
   * Reconnects the inference source without wiping calibration baseline so
   * network drops in tunnels do not force re-calibration mid-Trip.
   */
  async reconnectSource(options?: InferenceStartOptions): Promise<void> {
    if (!this.snapshot.isRunning) return;
    const nextOptions = options ?? this.lastStartOptions;
    this.lastStartOptions = nextOptions;
    this.startedAtMs = Date.now();
    await this.source.stop();
    this.snapshot = {
      ...this.snapshot,
      sensorStatus: this.source.requiresNetwork ? 'reconnecting' : this.baseline ? 'active' : 'calibrating',
      sensorError: undefined,
      safetyScore: null,
      statusHeadline: this.source.requiresNetwork ? 'Reconnecting' : this.baseline ? 'Focused' : 'Calibrating',
      statusDetail: this.source.requiresNetwork
        ? 'Re-establishing AI monitoring connection...'
        : 'Monitoring resumed.',
    };
    this.emitSnapshot();

    await this.source.start(
      {
        onObservation: (obs) => this.ingestFrame(obs),
        onError: (msg) => this.handleSourceError(msg),
        onStatusChange: (state, detail) => this.handleConnectionStatus(state, detail),
      },
      nextOptions,
    );
    this.source.setTargetFps?.(this.snapshot.targetFps);
  }

  /**
   * Reports an external sensor/camera/network failure transparently (never keeps a stale green score).
   */
  reportExternalError(message: string): void {
    if (!this.snapshot.isRunning) return;
    this.handleSourceError(message);
  }

  /**
   * Watchdog check: if no valid frame has arrived within maxAgeMs while running and active/calibrating,
   * transition transparently to an error state with safetyScore=null so stale green numbers are never shown.
   */
  checkStaleFrame(nowMs: number = Date.now(), maxAgeMs = 6000): boolean {
    if (!this.snapshot.isRunning || this.snapshot.isPaused) return false;
    if (
      this.snapshot.sensorStatus === 'error' ||
      this.snapshot.sensorStatus === 'connecting' ||
      this.snapshot.sensorStatus === 'reconnecting'
    ) {
      return false;
    }
    const refTime = this.snapshot.lastFrameAtMs ?? this.startedAtMs;
    if (refTime === null) return false;
    if (nowMs - refTime > maxAgeMs) {
      this.handleSourceError(
        'No live AI telemetry received from camera/server for over 6 seconds. Check connection or tap Retry.',
      );
      return true;
    }
    return false;
  }

  pushEncodedFrame(base64Jpeg: string): void {
    if (!this.snapshot.isRunning || this.snapshot.isPaused || !base64Jpeg) return;
    this.source.pushFrame(base64Jpeg);
  }

  ingestFrame(obs: FrameObservation): void {
    if (!this.snapshot.isRunning || this.snapshot.isPaused) return;

    if (obs.isCorrupt || obs.errorReason) {
      this.handleSourceError(obs.errorReason ?? 'Corrupt or unreadable camera frame.');
      return;
    }

    const nowMs = obs.timestampMs;

    // 1. Calibration phase (retained across reconnects)
    if (!this.baseline) {
      this.processCalibration(obs, nowMs);
      return;
    }

    // 2. Face Absent check
    if (!obs.faceDetected) {
      this.clearDrowsinessTimer();
      this.clearDistractionTimer();
      this.yawnStartMs = null;

      if (this.absentStartMs === null) this.absentStartMs = nowMs;
      const absentElapsed = nowMs - this.absentStartMs;

      if (absentElapsed >= this.thresholds.faceAbsentMs && !this.absentFired) {
        this.absentFired = true;
        this.emitAlert({
          category: 'face_absent',
          severity: 'high',
          title: 'Face Not Visible',
          description: 'Driver face has been out of view.',
          confidence: 0.95,
          metadata: { elapsedMs: absentElapsed },
        });
      }

      const score = absentElapsed >= this.thresholds.faceAbsentMs ? 58 : 76;
      this.snapshot = {
        ...this.snapshot,
        isCalibrating: false,
        calibrationProgress: 1,
        sensorStatus: 'active',
        sensorError: undefined,
        lastFrameAtMs: nowMs,
        faceDetected: false,
        faceConfidence: 0,
        ear: 0,
        yaw: 0,
        pitch: 0,
        eyeStatus: 'open',
        headPose: 'forward',
        yawnDetected: false,
        safetyScore: score,
        safetyState: safetyStateFromScore(score),
        statusHeadline: absentElapsed >= this.thresholds.faceAbsentMs ? 'Face Not Visible' : 'Center Your Face',
        statusDetail: 'Adjust camera angle so your face stays centered.',
      };
      this.emitSnapshot();
      return;
    }

    // Face is present — clear any absent state
    if (this.absentStartMs !== null) {
      const wasFired = this.absentFired;
      this.absentStartMs = null;
      this.absentFired = false;
      if (wasFired) this.callbacks.onAlertCleared?.('face_absent');
    }

    // 3. Drowsiness & Microsleep (elapsed milliseconds)
    const drowsinessOn = this.modules.drowsinessEnabled;
    const distractionOn = this.modules.distractionEnabled;
    const earThreshold = this.thresholds.earThreshold;
    let eyeStatus: EyeStatus = 'open';
    if (drowsinessOn && obs.ear < earThreshold - 0.03) eyeStatus = 'closed';
    else if (drowsinessOn && obs.ear < earThreshold) eyeStatus = 'sluggish';

    if (drowsinessOn && obs.ear < earThreshold) {
      if (this.drowsyStartMs === null) this.drowsyStartMs = nowMs;
      const drowsyElapsed = nowMs - this.drowsyStartMs;

      if (drowsyElapsed >= this.thresholds.drowsyMs && !this.drowsyFired) {
        this.drowsyFired = true;
        this.emitAlert({
          category: 'drowsiness',
          severity: 'high',
          title: 'Drowsiness Detected',
          description: 'Eyes closing longer than safe threshold.',
          confidence: obs.faceConfidence,
          metadata: { ear: obs.ear, elapsedMs: drowsyElapsed },
        });
      }

      // Independent microsleep escalation check — always emits critical alert
      if (drowsyElapsed >= this.thresholds.microsleepMs && !this.microsleepFired) {
        this.microsleepFired = true;
        this.emitAlert({
          category: 'drowsiness',
          severity: 'critical',
          title: 'Microsleep Warning',
          description: 'Prolonged eye closure detected. Pull over safely.',
          confidence: Math.max(0.9, obs.faceConfidence),
          metadata: { ear: obs.ear, elapsedMs: drowsyElapsed },
        });
      }
    } else {
      this.clearDrowsinessTimer();
    }

    // 4. Yawning check
    let yawnDetected = false;
    if (drowsinessOn && obs.ear >= earThreshold && obs.mar > this.marYawnThreshold) {
      if (this.yawnStartMs === null) this.yawnStartMs = nowMs;
      if (nowMs - this.yawnStartMs >= YAWN_DURATION_MS) yawnDetected = true;
    } else {
      this.yawnStartMs = null;
    }

    // 5. Distraction / Head Pose (relative to calibrated neutral posture)
    const yawDev = obs.yaw - this.baseline.neutralYaw;
    const pitchDev = obs.pitch - this.baseline.neutralPitch;
    const isLookingDown = distractionOn && pitchDev < this.thresholds.pitchDownDegrees;
    const isTurnedAside = distractionOn && Math.abs(yawDev) > this.thresholds.yawDegrees;

    let headPose: HeadPoseLabel = 'forward';
    if (yawDev > 16) headPose = 'right';
    else if (yawDev < -16) headPose = 'left';
    else if (pitchDev < -14) headPose = 'down';
    else if (pitchDev > 15) headPose = 'up';

    if (isLookingDown || isTurnedAside) {
      if (this.distractStartMs === null) this.distractStartMs = nowMs;
      const distractElapsed = nowMs - this.distractStartMs;

      if (distractElapsed >= this.thresholds.distractionMs && !this.distractFired) {
        this.distractFired = true;
        this.emitAlert({
          category: 'distraction',
          severity: isLookingDown ? 'high' : 'medium',
          title: isLookingDown ? 'Downward Gaze Detected' : 'Off-Road Gaze Detected',
          description: isLookingDown
            ? 'Eyes off road looking downward.'
            : 'Head turned away from forward road.',
          confidence: obs.faceConfidence,
          metadata: { yaw: yawDev, pitch: pitchDev, elapsedMs: distractElapsed },
        });
      }
    } else {
      this.clearDistractionTimer();
    }

    // 6. Composite Safety Score
    let score = 100;
    if (drowsinessOn && obs.ear < earThreshold) {
      score -= Math.min(48, (earThreshold - obs.ear) * 380);
    } else if (drowsinessOn && obs.ear < earThreshold + 0.04) {
      score -= 8;
    }
    if (this.microsleepFired) score = Math.min(score, 44);
    if (isLookingDown) {
      score -= Math.min(30, Math.abs(pitchDev - this.thresholds.pitchDownDegrees) * 2.2);
    }
    if (isTurnedAside) {
      score -= Math.min(25, (Math.abs(yawDev) - this.thresholds.yawDegrees) * 1.5);
    }
    if (yawnDetected) score -= 12;

    const finalScore = Math.max(35, Math.min(100, Math.round(score)));
    const safetyState = safetyStateFromScore(finalScore);

    let statusHeadline = 'Focused';
    let statusDetail = 'Eyes on the road.';
    if (this.microsleepFired) {
      statusHeadline = 'Wake Up — Pull Over';
      statusDetail = 'Microsleep detected. Take a rest break immediately.';
    } else if (this.drowsyFired) {
      statusHeadline = 'Eyes Closing';
      statusDetail = 'Signs of drowsiness detected. Stay alert.';
    } else if (this.distractFired) {
      statusHeadline = 'Look Ahead';
      statusDetail = isLookingDown ? 'Keep your eyes up on the road.' : 'Return attention to the road.';
    } else if (yawnDetected) {
      statusHeadline = 'Fatigue Sign';
      statusDetail = 'Yawning detected. Consider a short break soon.';
    }

    this.snapshot = {
      ...this.snapshot,
      isCalibrating: false,
      calibrationProgress: 1,
      baseline: this.baseline,
      sensorStatus: 'active',
      sensorError: undefined,
      lastFrameAtMs: nowMs,
      safetyScore: finalScore,
      safetyState,
      statusHeadline,
      statusDetail,
      eyeStatus,
      headPose,
      ear: Number(obs.ear.toFixed(3)),
      yaw: Number(yawDev.toFixed(1)),
      pitch: Number(pitchDev.toFixed(1)),
      faceDetected: true,
      faceConfidence: Number(obs.faceConfidence.toFixed(2)),
      yawnDetected,
    };
    this.emitSnapshot();
  }

  private processCalibration(obs: FrameObservation, nowMs: number): void {
    const validSample =
      obs.faceDetected &&
      obs.ear >= 0.16 &&
      Math.abs(obs.yaw) < 20 &&
      obs.pitch > -22 &&
      obs.pitch < 20;

    if (validSample) {
      if (this.calibrationStartMs === null) this.calibrationStartMs = nowMs;
      this.calEarSamples.push(obs.ear);
      this.calYawSamples.push(obs.yaw);
      this.calPitchSamples.push(obs.pitch);
    }

    const elapsed = this.calibrationStartMs === null ? 0 : nowMs - this.calibrationStartMs;
    const progress = Math.min(1, elapsed / CALIBRATION_DURATION_MS);

    if (elapsed >= CALIBRATION_DURATION_MS && this.calEarSamples.length >= CALIBRATION_MIN_SAMPLES) {
      this.baseline = {
        neutralEar: Number(median(this.calEarSamples).toFixed(3)),
        neutralYaw: Math.max(-12, Math.min(12, Number(median(this.calYawSamples).toFixed(1)))),
        neutralPitch: Math.max(-15, Math.min(15, Number(median(this.calPitchSamples).toFixed(1)))),
        calibratedAt: new Date(nowMs).toISOString(),
        sampleCount: this.calEarSamples.length,
      };
      this.snapshot = {
        ...this.snapshot,
        isCalibrating: false,
        calibrationProgress: 1,
        baseline: this.baseline,
        sensorStatus: 'active',
        sensorError: undefined,
        lastFrameAtMs: nowMs,
        safetyScore: 100,
        safetyState: 'normal',
        statusHeadline: 'Focused',
        statusDetail: 'Calibration complete. Monitoring active.',
        faceDetected: obs.faceDetected,
        faceConfidence: obs.faceConfidence,
        ear: Number(obs.ear.toFixed(3)),
      };
      this.emitSnapshot();
      return;
    }

    this.snapshot = {
      ...this.snapshot,
      isCalibrating: true,
      calibrationProgress: Number(progress.toFixed(2)),
      sensorStatus: 'calibrating',
      sensorError: undefined,
      lastFrameAtMs: nowMs,
      safetyScore: null,
      statusHeadline: obs.faceDetected ? 'Calibrating' : 'Center Your Face',
      statusDetail: obs.faceDetected
        ? 'Hold steady and look straight ahead.'
        : 'Position your face in view to calibrate.',
      faceDetected: obs.faceDetected,
      faceConfidence: obs.faceConfidence,
    };
    this.emitSnapshot();
  }

  private handleConnectionStatus(state: InferenceConnectionState, detail?: string): void {
    if (!this.snapshot.isRunning) return;
    if (state === 'open') {
      const calibrating = this.baseline === null;
      this.startedAtMs = Date.now();
      this.snapshot = {
        ...this.snapshot,
        sensorStatus: calibrating ? 'calibrating' : 'active',
        sensorError: undefined,
        statusHeadline: calibrating ? 'Calibrating' : 'Connected',
        statusDetail: detail ?? (calibrating ? 'Look straight ahead for 2 seconds.' : 'Live AI monitoring active.'),
      };
      this.emitSnapshot();
      return;
    }

    this.snapshot = {
      ...this.snapshot,
      sensorStatus: state,
      sensorError: state === 'reconnecting' ? detail : undefined,
      safetyScore: null,
      faceDetected: false,
      faceConfidence: 0,
      statusHeadline: state === 'reconnecting' ? 'Reconnecting to AI Server' : 'Connecting to AI Server',
      statusDetail: detail ?? 'Waiting for backend AI monitoring link...',
    };
    this.emitSnapshot();
  }

  private handleThermalChange(thermal: ThermalState): void {
    const throttled = thermal === 'serious' || thermal === 'critical';
    const nextFps = throttled ? THROTTLED_TARGET_FPS : DEFAULT_TARGET_FPS;
    if (this.snapshot.thermalThrottled === throttled && this.snapshot.targetFps === nextFps) return;
    this.source.setTargetFps?.(nextFps);
    this.snapshot = {
      ...this.snapshot,
      thermalThrottled: throttled,
      targetFps: nextFps,
    };
    this.emitSnapshot();
  }

  private handleSourceError(message: string): void {
    this.snapshot = {
      ...this.snapshot,
      sensorStatus: 'error',
      sensorError: message,
      safetyScore: null,
      safetyState: 'critical',
      faceDetected: false,
      faceConfidence: 0,
      ear: 0,
      yaw: 0,
      pitch: 0,
      yawnDetected: false,
      statusHeadline: 'Monitoring Unavailable',
      statusDetail: message,
    };
    this.emitSnapshot();
  }

  private clearDrowsinessTimer(): void {
    const wasFired = this.drowsyFired || this.microsleepFired;
    this.drowsyStartMs = null;
    this.drowsyFired = false;
    this.microsleepFired = false;
    if (wasFired) this.callbacks.onAlertCleared?.('drowsiness');
  }

  private clearDistractionTimer(): void {
    const wasFired = this.distractFired;
    this.distractStartMs = null;
    this.distractFired = false;
    if (wasFired) this.callbacks.onAlertCleared?.('distraction');
  }

  private resetTimers(): void {
    this.drowsyStartMs = null;
    this.drowsyFired = false;
    this.microsleepFired = false;
    this.distractStartMs = null;
    this.distractFired = false;
    this.absentStartMs = null;
    this.absentFired = false;
    this.yawnStartMs = null;
    if (this.phoneRemoteActive) this.callbacks.onAlertCleared?.('phone');
    if (this.weaponRemoteActive) this.callbacks.onAlertCleared?.('weapon');
    this.phoneRemoteActive = false;
    this.weaponRemoteActive = false;
  }

  private handleRemoteAlert(ev: {
    category: AlertCategory;
    severity: AlertSeverity;
    title: string;
    description: string;
    confidence: number;
    metadata?: SafetyAlertMetadata;
  }): void {
    if (ev.category === 'phone') {
      if (!this.modules.phoneDetectionEnabled) return;
      if (this.phoneRemoteActive) return;
      this.phoneRemoteActive = true;
    } else if (ev.category === 'weapon') {
      if (!this.modules.weaponDetectionEnabled) return;
      if (this.weaponRemoteActive) return;
      this.weaponRemoteActive = true;
    } else {
      return;
    }

    this.emitAlert({
      category: ev.category,
      severity: ev.severity,
      title: ev.title,
      description: ev.description,
      confidence: ev.confidence,
      metadata: {
        ...ev.metadata,
        requiresVerification: ev.category === 'weapon' ? true : ev.metadata?.requiresVerification,
      },
    });
  }

  private handleRemoteAlertCleared(category: AlertCategory): void {
    if (category === 'phone') {
      if (!this.phoneRemoteActive) return;
      this.phoneRemoteActive = false;
      this.callbacks.onAlertCleared?.('phone');
      return;
    }
    if (category === 'weapon') {
      if (!this.weaponRemoteActive) return;
      this.weaponRemoteActive = false;
      this.callbacks.onAlertCleared?.('weapon');
    }
  }

  private emitSnapshot(): void {
    this.callbacks.onSnapshot?.(this.snapshot);
  }

  private emitAlert(event: EmittedSafetyEvent): void {
    this.callbacks.onAlert?.(event);
  }
}

export function resolveConfiguredInferenceMode(raw?: string): InferenceMode {
  // Strip inline comments (e.g. "server # on_device | server") and whitespace
  const cleaned = (raw ?? '').split('#')[0]?.trim().toLowerCase() ?? '';
  if (cleaned === 'on_device') return 'on_device';
  if (cleaned === 'auto') return 'auto';
  return 'server';
}
