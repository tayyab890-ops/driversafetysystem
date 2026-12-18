import type { AlertCategory, AlertSeverity } from '../domain/types';
import type { ChimePattern, DevicePlatform, HapticStyle } from '../seams/devicePlatform';

export interface AudioAlertPreferences {
  voicePromptsEnabled: boolean;
  chimeVolume: number;
  hapticsEnabled: boolean;
}

const SEVERITY_PRIORITY: Record<AlertSeverity, number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};

const COOLDOWN_BY_SEVERITY_MS: Record<AlertSeverity, number> = {
  low: 10000,
  medium: 8000,
  high: 4500,
  critical: 3000,
};

const VOICE_PROMPTS: Record<AlertCategory, Record<'standard' | 'critical', string>> = {
  drowsiness: {
    standard: 'Stay alert.',
    critical: 'Wake up.',
  },
  distraction: {
    standard: 'Look ahead.',
    critical: 'Eyes on road.',
  },
  phone: {
    standard: 'Phone away.',
    critical: 'No phone.',
  },
  weapon: {
    standard: 'Verify cabin.',
    critical: 'Threat — verify.',
  },
  face_absent: {
    standard: 'Face camera.',
    critical: 'Face camera.',
  },
};

export class AudioAlertEngine {
  private prefs: AudioAlertPreferences = {
    voicePromptsEnabled: true,
    chimeVolume: 0.85,
    hapticsEnabled: true,
  };
  private configured = false;
  private sessionActive = false;
  private activeCategory: AlertCategory | null = null;
  private activePriority = -1;
  private repeatTimer: ReturnType<typeof setInterval> | null = null;
  private lastTriggeredByCategory = new Map<AlertCategory, number>();
  private playGeneration = 0;

  private readonly platform: DevicePlatform;

  constructor(platform: DevicePlatform) {
    this.platform = platform;
  }

  configure(prefs: Partial<AudioAlertPreferences>): void {
    this.prefs = {
      ...this.prefs,
      ...prefs,
      chimeVolume:
        prefs.chimeVolume !== undefined
          ? Math.max(0, Math.min(1, prefs.chimeVolume))
          : this.prefs.chimeVolume,
    };
  }

  /** Enable alerts for an active drive. Call when Drive Mode starts. */
  beginSession(): void {
    this.sessionActive = true;
    this.lastTriggeredByCategory.clear();
  }

  /** Hard-mute and stop all audio. Call when Drive Mode ends or pauses. */
  async endSession(): Promise<void> {
    this.sessionActive = false;
    await this.stopAll();
  }

  getActiveCategory(): AlertCategory | null {
    return this.activeCategory;
  }

  private async ensureSessionConfigured(): Promise<void> {
    if (this.configured) return;
    await this.platform.configureAudioSession({
      playsInSilentModeIOS: true,
      duckOthers: true,
    });
    this.configured = true;
  }

  async testChime(): Promise<void> {
    await this.ensureSessionConfigured();
    await this.platform.playChime('caution', this.prefs.chimeVolume);
    if (this.prefs.hapticsEnabled) {
      await this.platform.triggerHaptic('medium');
    }
  }

  async trigger(input: {
    category: AlertCategory;
    severity: AlertSeverity;
    nowMs?: number;
  }): Promise<boolean> {
    if (!this.sessionActive) return false;

    const now = input.nowMs ?? Date.now();
    const priority = SEVERITY_PRIORITY[input.severity];

    if (this.activeCategory !== null && priority < this.activePriority) {
      return false;
    }

    const lastAt = this.lastTriggeredByCategory.get(input.category) ?? 0;
    const cooldown = COOLDOWN_BY_SEVERITY_MS[input.severity];
    if (this.activeCategory === input.category && priority <= this.activePriority && now - lastAt < cooldown) {
      return false;
    }

    await this.stopLoopOnly();
    await this.ensureSessionConfigured();

    if (!this.sessionActive) return false;

    this.activeCategory = input.category;
    this.activePriority = priority;
    this.lastTriggeredByCategory.set(input.category, now);

    const generation = this.playGeneration;
    await this.playInterventionOnce(input.category, input.severity, generation);
    if (!this.sessionActive || generation !== this.playGeneration) return false;

    if (input.severity === 'high' || input.severity === 'critical') {
      const intervalMs = input.severity === 'critical' ? 2800 : 4000;
      const cat = input.category;
      const sev = input.severity;
      this.repeatTimer = setInterval(() => {
        if (!this.sessionActive) {
          void this.stopAll();
          return;
        }
        void this.playInterventionOnce(cat, sev, this.playGeneration);
      }, intervalMs);
    }

    return true;
  }

  async clear(category: AlertCategory): Promise<void> {
    if (this.activeCategory !== category) return;
    await this.stopAll();
  }

  async stopAll(): Promise<void> {
    this.playGeneration += 1;
    await this.stopLoopOnly();
    this.activeCategory = null;
    this.activePriority = -1;
    await Promise.all([this.platform.stopAudio(), this.platform.stopSpeech()]);
  }

  private async stopLoopOnly(): Promise<void> {
    if (this.repeatTimer !== null) {
      clearInterval(this.repeatTimer);
      this.repeatTimer = null;
    }
  }

  private async playInterventionOnce(
    category: AlertCategory,
    severity: AlertSeverity,
    generation: number,
  ): Promise<void> {
    if (!this.sessionActive || generation !== this.playGeneration) return;

    const chime: ChimePattern =
      severity === 'critical'
        ? 'critical'
        : category === 'drowsiness'
          ? 'drowsiness'
          : category === 'distraction'
            ? 'distraction'
            : 'caution';

    const haptic: HapticStyle =
      severity === 'critical' ? 'error' : severity === 'high' ? 'warning' : 'medium';

    // Preamble only for critical — keeps info prompts snappy
    if (severity === 'critical') {
      await this.platform.playChime('wake_preamble', Math.min(0.3, this.prefs.chimeVolume));
      if (!this.sessionActive || generation !== this.playGeneration) return;
    }

    await this.platform.playChime(chime, this.prefs.chimeVolume);
    if (!this.sessionActive || generation !== this.playGeneration) return;

    if (this.prefs.hapticsEnabled) {
      await this.platform.triggerHaptic(haptic);
    }

    if (this.prefs.voicePromptsEnabled) {
      const prompt =
        severity === 'critical'
          ? VOICE_PROMPTS[category].critical
          : VOICE_PROMPTS[category].standard;
      await this.platform.speak(prompt, this.prefs.chimeVolume);
    }
  }
}
