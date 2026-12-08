import test from 'node:test';
import assert from 'node:assert/strict';

import { AudioAlertEngine } from '../src/modules/audioAlertEngine';
import { FakePlatformAdapter } from '../src/seams/devicePlatform';

test('AudioAlertEngine enforces silent-switch override, priority preemption, Bluetooth wake preamble, voice toggle, and clean stop', async () => {
  const platform = new FakePlatformAdapter();
  const audio = new AudioAlertEngine(platform);

  // Medium distraction triggers chime + preamble + voice + haptic
  const firedMedium = await audio.trigger({ category: 'distraction', severity: 'medium', nowMs: 1000 });
  assert.equal(firedMedium, true);
  assert.deepEqual(platform.audioConfigs[0], { playsInSilentModeIOS: true, duckOthers: true });
  assert.equal(platform.chimesPlayed[0].pattern, 'wake_preamble');
  assert.equal(platform.chimesPlayed[1].pattern, 'distraction');
  assert.equal(platform.speeches[0].text, 'Look ahead on the road.');
  assert.equal(platform.haptics[0], 'medium');

  // Lower-priority low alert must NOT interrupt active medium alert
  const firedLow = await audio.trigger({ category: 'face_absent', severity: 'low', nowMs: 1200 });
  assert.equal(firedLow, false);

  // Critical microsleep preempts medium alert immediately
  const firedCritical = await audio.trigger({ category: 'drowsiness', severity: 'critical', nowMs: 1500 });
  assert.equal(firedCritical, true);
  assert.equal(audio.getActiveCategory(), 'drowsiness');
  assert.equal(platform.speeches.at(-1)?.text, 'Wake up. Pull over safely.');

  // Clean stop clears active category & halts timers/audio/speech
  await audio.stopAll();
  assert.equal(audio.getActiveCategory(), null);
  assert.ok(platform.audioStoppedCount >= 1);
  assert.ok(platform.speechStoppedCount >= 1);

  // Disabling voice prompts suppresses speech while retaining chime & haptics
  audio.configure({ voicePromptsEnabled: false, hapticsEnabled: true });
  const speechesBefore = platform.speeches.length;
  await audio.trigger({ category: 'distraction', severity: 'high', nowMs: 8000 });
  assert.equal(platform.speeches.length, speechesBefore);
  await audio.stopAll();
});
