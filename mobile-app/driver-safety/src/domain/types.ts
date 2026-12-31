export type AccountRole = 'driver' | 'admin';

export type OrgType = 'personal' | 'fleet';

export type AccountMode = 'personal' | 'fleet';

export type PlanTier = 'free' | 'pro';

export interface Account {
  id: string;
  name: string;
  email: string;
  role: AccountRole;
  organizationId?: string;
  organizationName?: string;
  orgType?: OrgType;
  isOrgOwner?: boolean;
  planTier?: PlanTier;
  maxDrivers?: number;
  mustChangePassword?: boolean;
  emailVerified?: boolean;
  pendingEmail?: string;
  vehicleId?: string;
  phone?: string;
  avatar?: string;
  isActive: boolean;
  memberSince?: string;
}

export interface RegisterPendingResponse {
  requiresEmailVerification: boolean;
  email: string;
  emailSent: boolean;
  emailMode: string;
  emailStatus: string;
  message: string;
}

export interface FleetVehicle {
  id: string;
  organizationId: string;
  label: string;
  plate?: string;
  makeModel?: string;
  isActive: boolean;
  assignedDriverId?: string | null;
  createdAt?: string;
}

export interface EnrolledDriverResult {
  driver: DriverSummary;
  temporaryPassword?: string;
  emailSent?: boolean;
  emailMode?: string;
  emailStatus?: string;
}

export interface DeviceSession {
  accessToken: string;
  refreshToken: string;
  deviceId: string;
  account: Account;
}

export interface ConsentRecord {
  policyVersion: string;
  consentType: 'biometric_camera' | 'terms_privacy' | 'gps_mileage';
  acceptedAt: string;
  accepted: boolean;
}

export type TripLifecycleState = 'active' | 'paused' | 'completed';

export type SafetyState = 'normal' | 'caution' | 'warning' | 'critical';

export type SyncStatus = 'synced' | 'pending';

export interface Trip {
  id: string;
  clientUuid: string;
  driverId: string;
  driverName: string;
  vehicle: string;
  startTime: string;
  endTime?: string;
  durationMinutes: number;
  lifecycleState: TripLifecycleState;
  safetyState: SafetyState;
  safetyScore: number;
  mileage: number;
  alertCount: number;
  criticalAlerts: number;
  syncStatus: SyncStatus;
}

export type AlertCategory = 'drowsiness' | 'distraction' | 'phone' | 'weapon' | 'face_absent';

export type AlertSeverity = 'low' | 'medium' | 'high' | 'critical';

export type AdminTriageStatus = 'pending' | 'cleared' | 'escalated';

export interface SafetyAlertMetadata {
  ear?: number;
  yaw?: number;
  pitch?: number;
  elapsedMs?: number;
  /** Weapon / phone YOLO class label when present */
  objectClass?: string;
  /** Weapon candidates always require human verification */
  requiresVerification?: boolean;
}

export interface SafetyAlert {
  id: string;
  clientUuid: string;
  tripId: string;
  driverId: string;
  driverName: string;
  vehicle: string;
  timestamp: string;
  category: AlertCategory;
  title: string;
  description: string;
  severity: AlertSeverity;
  confidence: number;
  driverAcknowledgedAt?: string;
  adminTriageStatus: AdminTriageStatus;
  triageNote?: string;
  syncStatus: SyncStatus;
  metadata?: SafetyAlertMetadata;
}

export type SensitivityPreset = 'strict' | 'balanced' | 'relaxed' | 'custom';

export interface DetectionThresholds {
  drowsyMs: number;
  microsleepMs: number;
  distractionMs: number;
  faceAbsentMs: number;
  earThreshold: number;
  yawDegrees: number;
  pitchDownDegrees: number;
}

export interface FleetPolicyBounds {
  minDrowsyMs: number;
  maxDrowsyMs: number;
  minMicrosleepMs: number;
  maxMicrosleepMs: number;
  minDistractionMs: number;
  maxDistractionMs: number;
  minFaceAbsentMs: number;
  maxFaceAbsentMs: number;
  minEarThreshold: number;
  maxEarThreshold: number;
  minYawDegrees: number;
  maxYawDegrees: number;
  minPitchDownDegrees: number;
  maxPitchDownDegrees: number;
}

export interface DriverPreferences {
  preset: SensitivityPreset;
  thresholds: DetectionThresholds;
  voicePromptsEnabled: boolean;
  chimeVolume: number; // 0.0 to 1.0
  hapticsEnabled: boolean;
  autoNightMode: boolean;
  optInMileage: boolean;
}

export interface AiEngineModules {
  drowsinessEnabled: boolean;
  distractionEnabled: boolean;
  phoneDetectionEnabled: boolean;
  weaponDetectionEnabled: boolean;
  accidentDetectionEnabled: boolean;
}

export interface AiEngineThresholds {
  earDrowsinessThreshold: number;
  earConsecFrames: number;
  marYawnThreshold: number;
  headPitchDownwardThreshold: number;
  headYawOffroadThreshold: number;
  phoneConfidence: number;
  phoneMinVisibleMs: number;
  phoneCooldownSeconds: number;
  weaponConfidence: number;
  weaponMinFrames: number;
  accidentGForceThreshold: number;
  accidentSpeedDropKmh: number;
  accidentSpeedDropWindowS: number;
  accidentCooldownSeconds: number;
}

export interface AiEngineConfig {
  source: 'platform' | 'recommended';
  modules: AiEngineModules;
  thresholds: AiEngineThresholds;
  updatedAt?: string | null;
}

export interface PlanEntitlement {
  tier: PlanTier;
  accountMode?: AccountMode;
  orgType?: OrgType;
  planTier?: PlanTier;
  maxDrivers?: number;
  driversUsed?: number;
  freeTripsUsed: number;
  freeTripsLimit: number;
  statusLabel: string;
  isOrgOwner?: boolean;
  syncedAt: string;
}

export type InferenceMode = 'on_device' | 'server' | 'auto';

export interface CalibrationBaseline {
  neutralEar: number;
  neutralYaw: number;
  neutralPitch: number;
  calibratedAt: string;
  sampleCount: number;
}

export interface FrameObservation {
  timestampMs: number;
  faceDetected: boolean;
  faceConfidence: number;
  ear: number;
  mar: number;
  yaw: number;
  pitch: number;
  roll: number;
  isCorrupt?: boolean;
  errorReason?: string;
}

export type EyeStatus = 'open' | 'sluggish' | 'closed';
export type HeadPoseLabel = 'forward' | 'left' | 'right' | 'up' | 'down';

export type SensorStatus =
  | 'ready'
  | 'connecting'
  | 'calibrating'
  | 'active'
  | 'paused'
  | 'reconnecting'
  | 'error';

export interface InferenceSnapshot {
  isRunning: boolean;
  isPaused: boolean;
  isCalibrating: boolean;
  calibrationProgress: number; // 0..1
  baseline: CalibrationBaseline | null;
  mode: InferenceMode;
  targetFps: number;
  thermalThrottled: boolean;
  sensorStatus: SensorStatus;
  sensorError?: string;
  lastFrameAtMs: number | null;
  safetyScore: number | null;
  safetyState: SafetyState;
  statusHeadline: string;
  statusDetail: string;
  eyeStatus: EyeStatus;
  headPose: HeadPoseLabel;
  ear: number;
  yaw: number;
  pitch: number;
  faceDetected: boolean;
  faceConfidence: number;
  yawnDetected: boolean;
}

export interface TelemetryPoint {
  tripClientUuid: string;
  timestamp: string;
  safetyScore: number;
  ear: number;
  yaw: number;
  pitch: number;
  faceDetected: boolean;
  mileageDelta: number;
}

export interface DriverSummary {
  id: string;
  name: string;
  email: string;
  phone?: string;
  vehicle: string;
  vehicleId?: string;
  isActive: boolean;
  safetyScore: number;
  totalTrips: number;
  totalHours: number;
  totalAlerts: number;
  memberSince: string;
}

export interface DriverDetail extends DriverSummary {
  recentTrips: Trip[];
  recentAlerts: SafetyAlert[];
}

export interface DailyScorePoint {
  label: string;
  date: string;
  score: number;
  trips: number;
  alerts: number;
}

export interface HourlyBucketPoint {
  label: string;
  count: number;
}

export interface DriverDashboardData {
  safetyScore: number;
  hasTrips: boolean;
  totalTripsToday: number;
  driveMinutesToday: number;
  milesToday: number;
  alertsToday: number;
  lastTrip: Trip | null;
  recentAlerts: SafetyAlert[];
  weeklyScoreTrend: DailyScorePoint[];
}

export interface DriverWeeklyReport {
  hasData: boolean;
  totalTrips: number;
  totalHoursMonitored: number;
  totalMiles: number;
  weeklySafetyAverage: number;
  fatigueIncidentRatio: number;
  avgEar: number;
  forwardFocusPct: number;
  drowsinessCount: number;
  distractionCount: number;
  faceAbsentCount: number;
  dailyScores: DailyScorePoint[];
  hourlyAlerts: HourlyBucketPoint[];
}

export interface AdminDashboardData {
  enrolledDrivers: number;
  activeTripsCount: number;
  alertsToday: number;
  resolvedAlertsToday: number;
  drowsinessEvents: number;
  distractionEvents: number;
  faceAbsentEvents: number;
  fleetSafetyScore: number;
  activeTrips: Trip[];
  priorityAlerts: SafetyAlert[];
  fleetTrend: DailyScorePoint[];
}

export type AnalyticsRange = '7d' | '30d' | '90d';

export interface FleetAnalyticsData {
  range: AnalyticsRange;
  fleetSafetyScore: number;
  totalHoursMonitored: number;
  criticalSeverityRatio: number;
  totalAlerts: number;
  totalTrips: number;
  scoreTrend: DailyScorePoint[];
  categoryBreakdown: { label: string; count: number }[];
  hourlyCurve: HourlyBucketPoint[];
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pages: number;
}

export type DvrStreamType = 'main' | 'sub';

export type DvrConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'streaming'
  | 'error';

export interface DvrDevice {
  id: string;
  name: string;
  host: string;
  httpPort: number;
  rtspPort: number;
  username: string;
  hasPassword: boolean;
  channels: number;
  defaultStream: DvrStreamType;
  isConnected: boolean;
  status: DvrConnectionState;
  isStreaming: boolean;
  activeChannel?: number | null;
  activeStream?: DvrStreamType | null;
  error?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface DvrDevicePayload {
  name: string;
  host: string;
  httpPort: number;
  rtspPort: number;
  username: string;
  password?: string;
  channels: number;
  defaultStream: DvrStreamType;
}

export interface DvrConnectResult {
  deviceId: string;
  connected: boolean;
  status: DvrConnectionState;
  message: string;
  rtspReachable: boolean;
  httpReachable: boolean;
  ffmpegAvailable: boolean;
  error?: string | null;
}

export interface DvrRuntimeStatus {
  deviceId: string;
  status: DvrConnectionState;
  isConnected: boolean;
  isStreaming: boolean;
  activeChannel?: number | null;
  activeStream?: DvrStreamType | null;
  error?: string | null;
  startedAt?: string | null;
  framesSent: number;
  ffmpegAvailable: boolean;
}

export interface DvrHealth {
  ffmpegAvailable: boolean;
  ffmpegSource?: string | null;
  activeStreams: number;
  supportedStreams: DvrStreamType[];
}
