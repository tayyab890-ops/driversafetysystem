import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Device from 'expo-device';
import { File, Paths } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import * as Network from 'expo-network';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';
import * as Speech from 'expo-speech';
import { AppState, Linking, Platform } from 'react-native';

import type {
  AppLifecycleState,
  AudioSessionConfig,
  ChimePattern,
  DevicePlatform,
  HapticStyle,
  PermissionStatus,
  ThermalState,
} from './devicePlatform';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

const WAKE_LOCK_TAG = 'driveguard-drive-mode';

function buildToneWavBytes(frequencies: number[], pulseMs: number, gapMs: number): Uint8Array {
  const sampleRate = 16000;
  const pulseSamples = Math.floor((sampleRate * pulseMs) / 1000);
  const gapSamples = Math.floor((sampleRate * gapMs) / 1000);
  const totalSamples = frequencies.length * (pulseSamples + gapSamples);
  const dataSize = totalSamples * 2;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let sampleIdx = 0;
  for (const freq of frequencies) {
    for (let i = 0; i < pulseSamples; i += 1) {
      const env = Math.min(1, i / 120) * Math.min(1, (pulseSamples - i) / 160);
      const val = Math.sin((2 * Math.PI * freq * i) / sampleRate) * env * 0.72;
      view.setInt16(44 + sampleIdx * 2, Math.round(val * 32767), true);
      sampleIdx += 1;
    }
    for (let i = 0; i < gapSamples; i += 1) {
      view.setInt16(44 + sampleIdx * 2, 0, true);
      sampleIdx += 1;
    }
  }
  return new Uint8Array(buf);
}

const CHIME_SPECS: Record<ChimePattern, { freqs: number[]; pulseMs: number; gapMs: number }> = {
  wake_preamble: { freqs: [220], pulseMs: 65, gapMs: 30 },
  acknowledge: { freqs: [587, 880], pulseMs: 85, gapMs: 30 },
  caution: { freqs: [523, 659], pulseMs: 140, gapMs: 60 },
  distraction: { freqs: [880, 1046, 880], pulseMs: 120, gapMs: 55 },
  drowsiness: { freqs: [740, 932, 740, 932], pulseMs: 150, gapMs: 55 },
  critical: { freqs: [1046, 1318, 1046, 1318], pulseMs: 130, gapMs: 45 },
};

export class ExpoNativePlatformAdapter implements DevicePlatform {
  private activePlayer: AudioPlayer | null = null;
  private chimeCache = new Map<ChimePattern, string>();
  private memoryFallbackVault = new Map<string, string>();

  async vaultGet(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      return this.memoryFallbackVault.get(key) ?? null;
    }
    return SecureStore.getItemAsync(key);
  }

  async vaultSet(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      this.memoryFallbackVault.set(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  }

  async vaultDelete(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      this.memoryFallbackVault.delete(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  }

  async configureAudioSession(config: AudioSessionConfig): Promise<void> {
    if (Platform.OS === 'web') return;
    await setAudioModeAsync({
      playsInSilentMode: config.playsInSilentModeIOS,
      shouldPlayInBackground: false,
      allowsRecording: false,
      interruptionMode: config.duckOthers ? 'duckOthers' : 'mixWithOthers',
    });
  }

  private ensureChimeUri(pattern: ChimePattern): string {
    const existing = this.chimeCache.get(pattern);
    if (existing) return existing;
    const spec = CHIME_SPECS[pattern];
    const file = new File(Paths.cache, `dg_chime_${pattern}.wav`);
    file.write(buildToneWavBytes(spec.freqs, spec.pulseMs, spec.gapMs));
    this.chimeCache.set(pattern, file.uri);
    return file.uri;
  }

  async playChime(pattern: ChimePattern, volume: number): Promise<void> {
    if (Platform.OS === 'web') return;
    try {
      const uri = this.ensureChimeUri(pattern);
      this.activePlayer?.remove();
      const player = createAudioPlayer({ uri });
      player.volume = Math.max(0, Math.min(1, volume));
      player.play();
      this.activePlayer = player;
    } catch {
      // Fallback gracefully if audio hardware unavailable
    }
  }

  async stopAudio(): Promise<void> {
    try {
      this.activePlayer?.pause();
      this.activePlayer?.remove();
      this.activePlayer = null;
    } catch {
      this.activePlayer = null;
    }
  }

  async speak(text: string, volume: number): Promise<void> {
    if (Platform.OS === 'web') return;
    Speech.stop();
    Speech.speak(text, {
      volume: Math.max(0, Math.min(1, volume)),
      rate: 1.02,
      pitch: 1.0,
    });
  }

  async stopSpeech(): Promise<void> {
    if (Platform.OS === 'web') return;
    await Speech.stop();
  }

  async triggerHaptic(style: HapticStyle): Promise<void> {
    if (Platform.OS === 'web') return;
    if (style === 'error') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } else if (style === 'warning') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } else if (style === 'success') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (style === 'heavy') {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } else if (style === 'medium') {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  }

  async setWakeLock(enabled: boolean): Promise<void> {
    if (Platform.OS === 'web') return;
    if (enabled) {
      await activateKeepAwakeAsync(WAKE_LOCK_TAG);
    } else {
      await deactivateKeepAwake(WAKE_LOCK_TAG);
    }
  }

  getThermalState(): ThermalState {
    return 'nominal';
  }

  subscribeThermalState(): () => void {
    return () => {};
  }

  subscribeAppState(listener: (state: AppLifecycleState) => void): () => void {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active' || next === 'inactive' || next === 'background') {
        listener(next);
      }
    });
    return () => sub.remove();
  }

  private mapPermission(status: string): PermissionStatus {
    if (status === 'granted') return 'granted';
    if (status === 'denied') return 'denied';
    return 'undetermined';
  }

  async getCameraPermission(): Promise<PermissionStatus> {
    const { Camera } = await import('expo-camera');
    const res = await Camera.getCameraPermissionsAsync();
    return this.mapPermission(res.status);
  }

  async requestCameraPermission(): Promise<PermissionStatus> {
    const { Camera } = await import('expo-camera');
    const res = await Camera.requestCameraPermissionsAsync();
    return this.mapPermission(res.status);
  }

  async getNotificationPermission(): Promise<PermissionStatus> {
    const res = await Notifications.getPermissionsAsync();
    return this.mapPermission(res.status);
  }

  async requestNotificationPermission(): Promise<PermissionStatus> {
    const res = await Notifications.requestPermissionsAsync();
    return this.mapPermission(res.status);
  }

  async getLocationPermission(): Promise<PermissionStatus> {
    const res = await Location.getForegroundPermissionsAsync();
    return this.mapPermission(res.status);
  }

  async requestLocationPermission(): Promise<PermissionStatus> {
    const res = await Location.requestForegroundPermissionsAsync();
    return this.mapPermission(res.status);
  }

  async openAppSettings(): Promise<void> {
    await Linking.openSettings();
  }

  async sendLocalNotification(title: string, body: string, urgent = false): Promise<void> {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        priority: urgent
          ? Notifications.AndroidNotificationPriority.MAX
          : Notifications.AndroidNotificationPriority.DEFAULT,
      },
      trigger: null,
    });
  }

  async registerForPushToken(): Promise<string | null> {
    if (!Device.isDevice || Platform.OS === 'web') return null;
    const perm = await this.getNotificationPermission();
    if (perm !== 'granted') return null;
    try {
      const token = await Notifications.getDevicePushTokenAsync();
      return String(token.data);
    } catch {
      return null;
    }
  }

  subscribeLocationMileage(onMilesDelta: (deltaMiles: number) => void): () => void {
    let cancelled = false;
    let prevLat: number | null = null;
    let prevLon: number | null = null;
    let sub: Location.LocationSubscription | null = null;

    void Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 5000,
        distanceInterval: 30,
      },
      (loc) => {
        if (cancelled) return;
        const { latitude, longitude } = loc.coords;
        if (prevLat !== null && prevLon !== null) {
          const miles = haversineMiles(prevLat, prevLon, latitude, longitude);
          if (miles > 0.005 && miles < 5) {
            onMilesDelta(miles);
          }
        }
        prevLat = latitude;
        prevLon = longitude;
      },
    )
      .then((s) => {
        if (cancelled) s.remove();
        else sub = s;
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      sub?.remove();
    };
  }

  async shareTextFile(filename: string, content: string, mimeType: string): Promise<void> {
    const file = new File(Paths.cache, filename);
    file.write(content);
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: filename });
    }
  }

  async openDialer(phoneNumber: string): Promise<void> {
    const cleaned = phoneNumber.replace(/[^\d+]/g, '');
    await Linking.openURL(`tel:${cleaned}`);
  }

  async isOnline(): Promise<boolean> {
    if (Platform.OS === 'web') {
      return typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
    }
    try {
      const state = await Network.getNetworkStateAsync();
      return Boolean(state.isConnected) && state.isInternetReachable !== false;
    } catch {
      return false;
    }
  }

  subscribeNetworkState(listener: (online: boolean) => void): () => void {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') return () => {};
      const onOnline = () => listener(true);
      const onOffline = () => listener(false);
      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);
      return () => {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      };
    }
    const sub = Network.addNetworkStateListener((state) => {
      const reachable = Boolean(state.isConnected) && state.isInternetReachable !== false;
      listener(reachable);
    });
    return () => sub.remove();
  }
}

function haversineMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 3958.8;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
