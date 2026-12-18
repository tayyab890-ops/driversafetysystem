import type {
  AiEngineConfig,
  DetectionThresholds,
  DriverPreferences,
  FleetPolicyBounds,
  SafetyState,
  SensitivityPreset,
} from './types';

export const DEFAULT_FLEET_POLICY_BOUNDS: FleetPolicyBounds = {
  minDrowsyMs: 1000,
  maxDrowsyMs: 2200,
  minMicrosleepMs: 1600,
  maxMicrosleepMs: 3200,
  minDistractionMs: 900,
  maxDistractionMs: 2000,
  minFaceAbsentMs: 2000,
  maxFaceAbsentMs: 6000,
  minEarThreshold: 0.15,
  maxEarThreshold: 0.24,
  minYawDegrees: 15,
  maxYawDegrees: 32,
  minPitchDownDegrees: -26,
  maxPitchDownDegrees: -12,
};

export const SENSITIVITY_PRESETS: Record<Exclude<SensitivityPreset, 'custom'>, DetectionThresholds> = {
  strict: {
    drowsyMs: 1100,
    microsleepMs: 1700,
    distractionMs: 1000,
    faceAbsentMs: 2200,
    earThreshold: 0.21,
    yawDegrees: 18,
    pitchDownDegrees: -15,
  },
  balanced: {
    drowsyMs: 1400,
    microsleepMs: 2100,
    distractionMs: 1300,
    faceAbsentMs: 3000,
    earThreshold: 0.18,
    yawDegrees: 22,
    pitchDownDegrees: -18,
  },
  relaxed: {
    drowsyMs: 1800,
    microsleepMs: 2600,
    distractionMs: 1600,
    faceAbsentMs: 4000,
    earThreshold: 0.16,
    yawDegrees: 26,
    pitchDownDegrees: -22,
  },
};

/** Matches backend/app/ai/engine_config.py RECOMMENDED_* values. */
export const RECOMMENDED_AI_ENGINE: AiEngineConfig = {
  source: 'recommended',
  updatedAt: null,
  modules: {
    drowsinessEnabled: true,
    distractionEnabled: true,
    phoneDetectionEnabled: true,
    weaponDetectionEnabled: true,
    accidentDetectionEnabled: true,
  },
  thresholds: {
    earDrowsinessThreshold: 0.18,
    earConsecFrames: 15,
    marYawnThreshold: 0.55,
    headPitchDownwardThreshold: -20,
    headYawOffroadThreshold: 25,
    phoneConfidence: 0.45,
    phoneMinVisibleMs: 1000,
    phoneCooldownSeconds: 6,
    weaponConfidence: 0.6,
    weaponMinFrames: 8,
    accidentGForceThreshold: 3,
    accidentSpeedDropKmh: 25,
    accidentSpeedDropWindowS: 3,
    accidentCooldownSeconds: 30,
  },
};

export const DEFAULT_DRIVER_PREFERENCES: DriverPreferences = {
  preset: 'balanced',
  thresholds: { ...SENSITIVITY_PRESETS.balanced },
  voicePromptsEnabled: true,
  chimeVolume: 0.85,
  hapticsEnabled: true,
  autoNightMode: true,
  optInMileage: false,
};

export const CURRENT_BIOMETRIC_POLICY_VERSION = '2026-12-01';

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function clampThresholdsToPolicy(
  input: DetectionThresholds,
  bounds: FleetPolicyBounds = DEFAULT_FLEET_POLICY_BOUNDS,
): DetectionThresholds {
  const drowsyMs = clamp(input.drowsyMs, bounds.minDrowsyMs, bounds.maxDrowsyMs);
  const microsleepFloor = Math.max(bounds.minMicrosleepMs, drowsyMs + 300);
  const microsleepMs = clamp(
    input.microsleepMs,
    microsleepFloor,
    Math.max(microsleepFloor, bounds.maxMicrosleepMs),
  );
  return {
    drowsyMs,
    microsleepMs,
    distractionMs: clamp(input.distractionMs, bounds.minDistractionMs, bounds.maxDistractionMs),
    faceAbsentMs: clamp(input.faceAbsentMs, bounds.minFaceAbsentMs, bounds.maxFaceAbsentMs),
    earThreshold: Number(clamp(input.earThreshold, bounds.minEarThreshold, bounds.maxEarThreshold).toFixed(3)),
    yawDegrees: Math.round(clamp(input.yawDegrees, bounds.minYawDegrees, bounds.maxYawDegrees)),
    pitchDownDegrees: Math.round(
      clamp(input.pitchDownDegrees, bounds.minPitchDownDegrees, bounds.maxPitchDownDegrees),
    ),
  };
}

export function safetyStateFromScore(score: number): SafetyState {
  if (score >= 85) return 'normal';
  if (score >= 70) return 'caution';
  if (score >= 55) return 'warning';
  return 'critical';
}
