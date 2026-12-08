import type {
  DetectionThresholds,
  DriverPreferences,
  FleetPolicyBounds,
  SafetyState,
  SensitivityPreset,
} from './types';

export const DEFAULT_FLEET_POLICY_BOUNDS: FleetPolicyBounds = {
  minDrowsyMs: 700,
  maxDrowsyMs: 1800,
  minMicrosleepMs: 1300,
  maxMicrosleepMs: 2600,
  minDistractionMs: 500,
  maxDistractionMs: 1500,
  minFaceAbsentMs: 1500,
  maxFaceAbsentMs: 5000,
  minEarThreshold: 0.15,
  maxEarThreshold: 0.24,
  minYawDegrees: 15,
  maxYawDegrees: 32,
  minPitchDownDegrees: -26,
  maxPitchDownDegrees: -12,
};

export const SENSITIVITY_PRESETS: Record<Exclude<SensitivityPreset, 'custom'>, DetectionThresholds> = {
  strict: {
    drowsyMs: 850,
    microsleepMs: 1450,
    distractionMs: 650,
    faceAbsentMs: 2000,
    earThreshold: 0.21,
    yawDegrees: 18,
    pitchDownDegrees: -15,
  },
  balanced: {
    drowsyMs: 1100,
    microsleepMs: 1800,
    distractionMs: 800,
    faceAbsentMs: 2500,
    earThreshold: 0.18,
    yawDegrees: 22,
    pitchDownDegrees: -18,
  },
  relaxed: {
    drowsyMs: 1450,
    microsleepMs: 2200,
    distractionMs: 1100,
    faceAbsentMs: 3500,
    earThreshold: 0.16,
    yawDegrees: 26,
    pitchDownDegrees: -22,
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
