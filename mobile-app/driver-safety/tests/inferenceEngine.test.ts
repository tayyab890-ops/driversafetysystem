import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_DRIVER_PREFERENCES, DEFAULT_FLEET_POLICY_BOUNDS } from '../src/domain/defaults';
import type { FrameObservation } from '../src/domain/types';
import { InferenceEngine, type EmittedSafetyEvent } from '../src/modules/inferenceEngine';
import { FakePlatformAdapter } from '../src/seams/devicePlatform';
import { SyntheticFrameAdapter } from '../src/seams/inferenceSource';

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
  source.pushFrame(obs(startMs));
  source.pushFrame(obs(startMs + 600));
  source.pushFrame(obs(startMs + 1200));
  source.pushFrame(obs(startMs + 1600));
  return startMs + 1600;
}

test('InferenceEngine retains calibration across source reconnects and enforces millisecond drowsiness/microsleep escalation', async () => {
  const source = new SyntheticFrameAdapter('on_device', false);
  const platform = new FakePlatformAdapter();
  const engine = new InferenceEngine(source, platform);
  const events: EmittedSafetyEvent[] = [];

  await engine.start(DEFAULT_FLEET_POLICY_BOUNDS, DEFAULT_DRIVER_PREFERENCES, {
    onAlert: (ev) => events.push(ev),
  });

  const t0 = calibrate(source, 1000);
  assert.equal(engine.getSnapshot().isCalibrating, false);
  assert.ok(engine.getSnapshot().baseline);

  // Simulate tunnel reconnect — baseline must be preserved
  await engine.reconnectSource();
  assert.equal(engine.getSnapshot().isCalibrating, false);
  assert.ok(engine.getSnapshot().baseline);

  // Feed closed eyes at 5 FPS (200ms intervals): drowsy at 1100ms, microsleep escalation at 1800ms
  source.pushFrame(obs(t0 + 200, { ear: 0.12 }));
  source.pushFrame(obs(t0 + 800, { ear: 0.12 }));
  assert.equal(events.length, 0);

  source.pushFrame(obs(t0 + 1350, { ear: 0.12 })); // 1150ms elapsed -> high drowsiness
  assert.equal(events.length, 1);
  assert.equal(events[0].category, 'drowsiness');
  assert.equal(events[0].severity, 'high');

  source.pushFrame(obs(t0 + 2050, { ear: 0.11 })); // 1850ms elapsed -> critical microsleep escalation!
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

test('InferenceEngine reports honest sensor error on corrupt frames instead of fabricating healthy telemetry', async () => {
  const source = new SyntheticFrameAdapter('on_device', false);
  const platform = new FakePlatformAdapter();
  const engine = new InferenceEngine(source, platform);

  await engine.start();
  source.pushFrame(obs(0, { isCorrupt: true, errorReason: 'Camera frame decode failed' }));

  const snap = engine.getSnapshot();
  assert.equal(snap.sensorStatus, 'error');
  assert.equal(snap.sensorError, 'Camera frame decode failed');
  assert.equal(snap.faceDetected, false);
});
