export type PermissionStatus = 'granted' | 'denied' | 'undetermined';
export type ThermalState = 'nominal' | 'fair' | 'serious' | 'critical';
export type AppLifecycleState = 'active' | 'inactive' | 'background';
export type HapticStyle = 'light' | 'medium' | 'heavy' | 'warning' | 'error' | 'success';
export type ChimePattern = 'acknowledge' | 'caution' | 'drowsiness' | 'distraction' | 'critical' | 'wake_preamble';

export interface AudioSessionConfig {
  playsInSilentModeIOS: boolean;
  duckOthers: boolean;
}

export interface DevicePlatform {
  // Hardware-backed secure storage
  vaultGet(key: string): Promise<string | null>;
  vaultSet(key: string, value: string): Promise<void>;
  vaultDelete(key: string): Promise<void>;

  // Audio, Voice & Haptics
  configureAudioSession(config: AudioSessionConfig): Promise<void>;
  playChime(pattern: ChimePattern, volume: number): Promise<void>;
  stopAudio(): Promise<void>;
  speak(text: string, volume: number): Promise<void>;
  stopSpeech(): Promise<void>;
  triggerHaptic(style: HapticStyle): Promise<void>;

  // Screen Wake Lock & Thermal / Lifecycle
  setWakeLock(enabled: boolean): Promise<void>;
  getThermalState(): ThermalState;
  subscribeThermalState(listener: (state: ThermalState) => void): () => void;
  subscribeAppState(listener: (state: AppLifecycleState) => void): () => void;

  // Permissions & OS Links
  getCameraPermission(): Promise<PermissionStatus>;
  requestCameraPermission(): Promise<PermissionStatus>;
  getNotificationPermission(): Promise<PermissionStatus>;
  requestNotificationPermission(): Promise<PermissionStatus>;
  getLocationPermission(): Promise<PermissionStatus>;
  requestLocationPermission(): Promise<PermissionStatus>;
  openAppSettings(): Promise<void>;

  // Notifications & Push
  sendLocalNotification(title: string, body: string, urgent?: boolean): Promise<void>;
  registerForPushToken(): Promise<string | null>;

  // Optional Opt-in GPS Mileage
  subscribeLocationMileage(onMilesDelta: (deltaMiles: number) => void): () => void;

  // Export & Communications
  shareTextFile(filename: string, content: string, mimeType: string): Promise<void>;
  openDialer(phoneNumber: string): Promise<void>;

  // Network Reachability
  isOnline(): Promise<boolean>;
  subscribeNetworkState(listener: (online: boolean) => void): () => void;
}

export class FakePlatformAdapter implements DevicePlatform {
  public vault = new Map<string, string>();
  public audioConfigs: AudioSessionConfig[] = [];
  public chimesPlayed: { pattern: ChimePattern; volume: number }[] = [];
  public speeches: { text: string; volume: number }[] = [];
  public haptics: HapticStyle[] = [];
  public audioStoppedCount = 0;
  public speechStoppedCount = 0;
  public wakeLockEnabled = false;
  public thermalState: ThermalState = 'nominal';
  public cameraPermission: PermissionStatus = 'granted';
  public notificationPermission: PermissionStatus = 'granted';
  public locationPermission: PermissionStatus = 'undetermined';
  public notificationsSent: { title: string; body: string; urgent?: boolean }[] = [];
  public sharedFiles: { filename: string; content: string; mimeType: string }[] = [];
  public dialedNumbers: string[] = [];
  public online = true;
  public pushToken: string | null = 'fake-apns-token-001';

  private thermalListeners = new Set<(state: ThermalState) => void>();
  private appStateListeners = new Set<(state: AppLifecycleState) => void>();
  private mileageListeners = new Set<(deltaMiles: number) => void>();
  private networkListeners = new Set<(online: boolean) => void>();

  async vaultGet(key: string): Promise<string | null> {
    return this.vault.get(key) ?? null;
  }

  async vaultSet(key: string, value: string): Promise<void> {
    this.vault.set(key, value);
  }

  async vaultDelete(key: string): Promise<void> {
    this.vault.delete(key);
  }

  async configureAudioSession(config: AudioSessionConfig): Promise<void> {
    this.audioConfigs.push(config);
  }

  async playChime(pattern: ChimePattern, volume: number): Promise<void> {
    this.chimesPlayed.push({ pattern, volume });
  }

  async stopAudio(): Promise<void> {
    this.audioStoppedCount += 1;
  }

  async speak(text: string, volume: number): Promise<void> {
    this.speeches.push({ text, volume });
  }

  async stopSpeech(): Promise<void> {
    this.speechStoppedCount += 1;
  }

  async triggerHaptic(style: HapticStyle): Promise<void> {
    this.haptics.push(style);
  }

  async setWakeLock(enabled: boolean): Promise<void> {
    this.wakeLockEnabled = enabled;
  }

  getThermalState(): ThermalState {
    return this.thermalState;
  }

  emitThermalState(state: ThermalState): void {
    this.thermalState = state;
    this.thermalListeners.forEach((fn) => fn(state));
  }

  subscribeThermalState(listener: (state: ThermalState) => void): () => void {
    this.thermalListeners.add(listener);
    return () => this.thermalListeners.delete(listener);
  }

  emitAppState(state: AppLifecycleState): void {
    this.appStateListeners.forEach((fn) => fn(state));
  }

  subscribeAppState(listener: (state: AppLifecycleState) => void): () => void {
    this.appStateListeners.add(listener);
    return () => this.appStateListeners.delete(listener);
  }

  async getCameraPermission(): Promise<PermissionStatus> {
    return this.cameraPermission;
  }

  async requestCameraPermission(): Promise<PermissionStatus> {
    return this.cameraPermission;
  }

  async getNotificationPermission(): Promise<PermissionStatus> {
    return this.notificationPermission;
  }

  async requestNotificationPermission(): Promise<PermissionStatus> {
    return this.notificationPermission;
  }

  async getLocationPermission(): Promise<PermissionStatus> {
    return this.locationPermission;
  }

  async requestLocationPermission(): Promise<PermissionStatus> {
    return this.locationPermission;
  }

  async openAppSettings(): Promise<void> {
    // No-op in fake adapter
  }

  async sendLocalNotification(title: string, body: string, urgent = false): Promise<void> {
    this.notificationsSent.push({ title, body, urgent });
  }

  async registerForPushToken(): Promise<string | null> {
    return this.pushToken;
  }

  emitMileage(deltaMiles: number): void {
    this.mileageListeners.forEach((fn) => fn(deltaMiles));
  }

  subscribeLocationMileage(onMilesDelta: (deltaMiles: number) => void): () => void {
    this.mileageListeners.add(onMilesDelta);
    return () => this.mileageListeners.delete(onMilesDelta);
  }

  async shareTextFile(filename: string, content: string, mimeType: string): Promise<void> {
    this.sharedFiles.push({ filename, content, mimeType });
  }

  async openDialer(phoneNumber: string): Promise<void> {
    this.dialedNumbers.push(phoneNumber);
  }

  async isOnline(): Promise<boolean> {
    return this.online;
  }

  emitOnlineState(online: boolean): void {
    this.online = online;
    this.networkListeners.forEach((fn) => fn(online));
  }

  subscribeNetworkState(listener: (online: boolean) => void): () => void {
    this.networkListeners.add(listener);
    return () => this.networkListeners.delete(listener);
  }
}
