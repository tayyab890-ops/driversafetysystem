import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_DRIVER_PREFERENCES, DEFAULT_FLEET_POLICY_BOUNDS, RECOMMENDED_AI_ENGINE } from '../src/domain/defaults';
import type { AiEngineConfig, FrameObservation } from '../src/domain/types';
import {
  InferenceEngine,
  resolveConfiguredInferenceMode,
  type EmittedSafetyEvent,
} from '../src/modules/inferenceEngine';
import { FakePlatformAdapter } from '../src/seams/devicePlatform';
import { OnDeviceMediaPipeAdapter, SyntheticFrameAdapter } from '../src/seams/inferenceSource';

function obs(
  timestampMs: number,
  overrides: Partial<FrameObservation> = {},
): FrameObservation {
  return {
    timestampMs,
    faceDetected: true,
    faceConfidence: 0.98,
    ear: 0.28,
    mar: 0.18,
    yaw: 0,
    pitch: 0,
    roll: 0,
    ...overrides,
  };
}

function calibrate(source: SyntheticFrameAdapter, startMs = 0): number {
  // Calibration needs >= 1800ms of valid samples (CALIBRATION_DURATION_MS)
  source.pushFrame(obs(startMs));
  source.pushFrame(obs(startMs + 600));
  source.pushFrame(obs(startMs + 1200));
  source.pushFrame(obs(startMs + 1800));
  source.pushFrame(obs(startMs + 2000));
  return startMs + 2000;
}

test('InferenceEngine retains calibration across source reconnects and enforces millisecond drowsiness/microsleep escalation', async () => {
  const source = new SyntheticFrameAdapter('on_device', false);
  const platform = new FakePlatformAdapter();
  const engine = new InferenceEngine(source, platform);
  const events: EmittedSafetyEvent[] = [];

  await engine.start(DEFAULT_FLEET_POLICY_BOUNDS, DEFAULT_DRIVER_PREFERENCES, {
    onAlert: (ev) => events.push(ev),
  });

  // Before calibration finishes, safetyScore MUST be null (never fake green 100)
  assert.equal(engine.getSnapshot().safetyScore, null);

  const t0 = calibrate(source, 1000);
  assert.equal(engine.getSnapshot().isCalibrating, false);
  assert.ok(engine.getSnapshot().baseline);

  // Simulate tunnel reconnect — baseline must be preserved
  await engine.reconnectSource();
  assert.equal(engine.getSnapshot().isCalibrating, false);
  assert.ok(engine.getSnapshot().baseline);

  // Balanced preset: drowsyMs=1400, microsleepMs=2100 (timer starts on first closed frame)
  source.pushFrame(obs(t0 + 200, { ear: 0.12 }));
  source.pushFrame(obs(t0 + 800, { ear: 0.12 }));
  assert.equal(events.length, 0);

  source.pushFrame(obs(t0 + 1650, { ear: 0.12 })); // 1450ms closed -> high drowsiness
  assert.equal(events.length, 1);
  assert.equal(events[0].category, 'drowsiness');
  assert.equal(events[0].severity, 'high');

  source.pushFrame(obs(t0 + 2350, { ear: 0.11 })); // 2150ms closed -> critical microsleep
  assert.equal(events.length, 2);
  assert.equal(events[1].category, 'drowsiness');
  assert.equal(events[1].severity, 'critical');
});

test('InferenceEngine clamps driver preferences inside FleetPolicyBounds and steps down FPS under thermal stress', async () => {
  const source = new SyntheticFrameAdapter('on_device', false);
  const platform = new FakePlatformAdapter();
  const engine = new InferenceEngine(source, platform);

  await engine.start(DEFAULT_FLEET_POLICY_BOUNDS, {
    ...DEFAULT_DRIVER_PREFERENCES,
    preset: 'custom',
    thresholds: {
      ...DEFAULT_DRIVER_PREFERENCES.thresholds,
      drowsyMs: 100, // dangerously low -> clamped up to minDrowsyMs (700)
      earThreshold: 0.35, // too high -> clamped to maxEarThreshold (0.24)
    },
  });

  const resolved = engine.getResolvedThresholds();
  assert.equal(resolved.drowsyMs, DEFAULT_FLEET_POLICY_BOUNDS.minDrowsyMs);
  assert.equal(resolved.earThreshold, DEFAULT_FLEET_POLICY_BOUNDS.maxEarThreshold);

  platform.emitThermalState('serious');
  assert.equal(engine.getSnapshot().thermalThrottled, true);
  assert.equal(engine.getSnapshot().targetFps, 8);
  assert.ok(source.targetFpsHistory.includes(8));
});

test('InferenceEngine applies platform AI config ahead of driver presets', async () => {
  const source = new SyntheticFrameAdapter('on_device', false);
  const platform = new FakePlatformAdapter();
  const engine = new InferenceEngine(source, platform);
  const events: EmittedSafetyEvent[] = [];
  const live: AiEngineConfig = {
    ...RECOMMENDED_AI_ENGINE,
    source: 'platform',
    modules: { ...RECOMMENDED_AI_ENGINE.modules, drowsinessEnabled: false },
    thresholds: { ...RECOMMENDED_AI_ENGINE.thresholds, earDrowsinessThreshold: 0.3 },
  };

  await engine.start(
    DEFAULT_FLEET_POLICY_BOUNDS,
    {
      ...DEFAULT_DRIVER_PREFERENCES,
      thresholds: { ...DEFAULT_DRIVER_PREFERENCES.thresholds, earThreshold: 0.16 },
    },
    { onAlert: (ev) => events.push(ev) },
    undefined,
    live,
  );

  assert.equal(engine.getResolvedThresholds().earThreshold, 0.3);
  assert.equal(engine.getLiveEngineConfig()?.source, 'platform');

  const t0 = calibrate(source, 1000);
  source.pushFrame(obs(t0 + 2000, { ear: 0.05 }));
  assert.equal(events.length, 0);

  engine.applyPlatformConfig({
    ...live,
    modules: { ...live.modules, drowsinessEnabled: true },
  });
  source.pushFrame(obs(t0 + 2100, { ear: 0.22 }));
  source.pushFrame(obs(t0 + 3600, { ear: 0.22 }));
  assert.equal(events.some((ev) => ev.category === 'drowsiness'), true);
});

test('InferenceEngine reports honest sensor error with null safetyScore on corrupt frames, stale streams, and unbundled on_device mode', async () => {
  const source = new SyntheticFrameAdapter('server', true);
  const platform = new FakePlatformAdapter();
  const engine = new InferenceEngine(source, platform);

  await engine.start();
  source.pushFrame(obs(1000, { isCorrupt: true, errorReason: 'Camera frame decode failed' }));

  const snap = engine.getSnapshot();
  assert.equal(snap.sensorStatus, 'error');
  assert.equal(snap.sensorError, 'Camera frame decode failed');
  assert.equal(snap.safetyScore, null);
  assert.equal(snap.faceDetected, false);

  // Stale-frame watchdog clears stale green scores after 6s silence
  const t0 = calibrate(source, 5000);
  source.pushFrame(obs(t0 + 100));
  assert.equal(engine.getSnapshot().sensorStatus, 'active');
  assert.equal(engine.checkStaleFrame(t0 + 2000, 6000), false);
  assert.equal(engine.checkStaleFrame(t0 + 7500, 6000), true);
  assert.equal(engine.getSnapshot().sensorStatus, 'error');
  assert.equal(engine.getSnapshot().safetyScore, null);

  // Unbundled on_device mode immediately reports honest error instead of green 100
  const onDeviceEngine = new InferenceEngine(new OnDeviceMediaPipeAdapter(), platform);
  await onDeviceEngine.start();
  assert.equal(onDeviceEngine.getSnapshot().sensorStatus, 'error');
  assert.equal(onDeviceEngine.getSnapshot().safetyScore, null);
  assert.match(onDeviceEngine.getSnapshot().sensorError ?? '', /EXPO_PUBLIC_INFERENCE_MODE=server/);

  // Env comment stripping
  assert.equal(resolveConfiguredInferenceMode('server # on_device | server'), 'server');
  assert.equal(resolveConfiguredInferenceMode('on_device # local'), 'on_device');
  assert.equal(resolveConfiguredInferenceMode(undefined), 'server');
});
