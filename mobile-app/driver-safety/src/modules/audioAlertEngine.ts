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
  low: 6000,
  medium: 4500,
  high: 3500,
  critical: 2500,
};

const VOICE_PROMPTS: Record<AlertCategory, Record<'standard' | 'critical', string>> = {
  drowsiness: {
    standard: 'Eyes closing. Stay alert.',
    critical: 'Wake up. Pull over safely.',
  },
  distraction: {
    standard: 'Look ahead on the road.',
    critical: 'Keep your eyes on the road.',
  },
  phone: {
    standard: 'Phone detected. Put it away.',
    critical: 'Stop using the phone while driving.',
  },
  weapon: {
    standard: 'Cabin threat candidate. Verify safety.',
    critical: 'Threat candidate detected. Verify immediately.',
  },
  face_absent: {
    standard: 'Face not visible. Adjust camera.',
    critical: 'Face not visible. Adjust camera.',
  },
};

export class AudioAlertEngine {
  private prefs: AudioAlertPreferences = {
    voicePromptsEnabled: true,
    chimeVolume: 0.85,
    hapticsEnabled: true,
  };
  private configured = false;
  private activeCategory: AlertCategory | null = null;
  private activePriority = -1;
  private repeatTimer: ReturnType<typeof setInterval> | null = null;
  private lastTriggeredByCategory = new Map<AlertCategory, number>();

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
    const now = input.nowMs ?? Date.now();
    const priority = SEVERITY_PRIORITY[input.severity];

    // Preempt lower-priority active alarm; ignore lower-priority interrupts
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

    this.activeCategory = input.category;
    this.activePriority = priority;
    this.lastTriggeredByCategory.set(input.category, now);

    await this.playInterventionOnce(input.category, input.severity);

    if (input.severity === 'high' || input.severity === 'critical') {
      const intervalMs = input.severity === 'critical' ? 2400 : 3500;
      this.repeatTimer = setInterval(() => {
        void this.playInterventionOnce(input.category, input.severity);
      }, intervalMs);
    }

    return true;
  }

  async clear(category: AlertCategory): Promise<void> {
    if (this.activeCategory !== category) return;
    await this.stopAll();
  }

  async stopAll(): Promise<void> {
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

  private async playInterventionOnce(category: AlertCategory, severity: AlertSeverity): Promise<void> {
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

    // Short Bluetooth audio wake-up preamble before primary chime/voice
    await this.platform.playChime('wake_preamble', Math.min(0.35, this.prefs.chimeVolume));
    await this.platform.playChime(chime, this.prefs.chimeVolume);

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
