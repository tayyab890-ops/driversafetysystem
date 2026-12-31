import type {
  Account,
  AccountRole,
  AdminDashboardData,
  AdminTriageStatus,
  AlertCategory,
  AlertSeverity,
  AnalyticsRange,
  ConsentRecord,
  DailyScorePoint,
  DriverDashboardData,
  DriverDetail,
  DriverPreferences,
  DriverSummary,
  DriverWeeklyReport,
  DvrConnectResult,
  DvrDevice,
  DvrDevicePayload,
  DvrHealth,
  DvrRuntimeStatus,
  DvrStreamType,
  EnrolledDriverResult,
  FleetAnalyticsData,
  AiEngineConfig,
  FleetPolicyBounds,
  FleetVehicle,
  PaginatedResult,
  PlanEntitlement,
  RegisterPendingResponse,
  SafetyAlert,
  SafetyState,
  TelemetryPoint,
  Trip,
  TripLifecycleState,
} from '../domain/types';
import {
  DEFAULT_DRIVER_PREFERENCES,
  DEFAULT_FLEET_POLICY_BOUNDS,
  RECOMMENDED_AI_ENGINE,
} from '../domain/defaults';

function finiteNumber(value: unknown, fallback: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function mapAiEngineConfig(raw: unknown): AiEngineConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as {
    source?: unknown;
    updatedAt?: unknown;
    modules?: Record<string, unknown>;
    thresholds?: Record<string, unknown>;
  };
  if (body.source !== 'platform') return null;
  const recommended = RECOMMENDED_AI_ENGINE;
  const modules = body.modules ?? {};
  const thresholds = body.thresholds ?? {};
  const flag = (key: keyof AiEngineConfig['modules']): boolean =>
    typeof modules[key] === 'boolean' ? Boolean(modules[key]) : recommended.modules[key];
  const num = (key: keyof AiEngineConfig['thresholds']): number =>
    finiteNumber(thresholds[key], recommended.thresholds[key]);
  return {
    source: 'platform',
    updatedAt: typeof body.updatedAt === 'string' ? body.updatedAt : null,
    modules: {
      drowsinessEnabled: flag('drowsinessEnabled'),
      distractionEnabled: flag('distractionEnabled'),
      phoneDetectionEnabled: flag('phoneDetectionEnabled'),
      weaponDetectionEnabled: flag('weaponDetectionEnabled'),
      accidentDetectionEnabled: flag('accidentDetectionEnabled'),
    },
    thresholds: {
      earDrowsinessThreshold: num('earDrowsinessThreshold'),
      earConsecFrames: num('earConsecFrames'),
      marYawnThreshold: num('marYawnThreshold'),
      headPitchDownwardThreshold: num('headPitchDownwardThreshold'),
      headYawOffroadThreshold: num('headYawOffroadThreshold'),
      phoneConfidence: num('phoneConfidence'),
      phoneMinVisibleMs: num('phoneMinVisibleMs'),
      phoneCooldownSeconds: num('phoneCooldownSeconds'),
      weaponConfidence: num('weaponConfidence'),
      weaponMinFrames: num('weaponMinFrames'),
      accidentGForceThreshold: num('accidentGForceThreshold'),
      accidentSpeedDropKmh: num('accidentSpeedDropKmh'),
      accidentSpeedDropWindowS: num('accidentSpeedDropWindowS'),
      accidentCooldownSeconds: num('accidentCooldownSeconds'),
    },
  };
}

export class TransportHttpError extends Error {
  public readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = 'TransportHttpError';
  }
}

export interface AuthResponsePayload {
  accessToken: string;
  refreshToken: string;
  account: Account;
}

export interface TripSyncBatchPayload {
  trip: Trip;
  telemetry: TelemetryPoint[];
  alerts: SafetyAlert[];
}

export interface BackendTransport {
  // Authentication & Compliance
  loginWithPassword(email: string, password: string, deviceId: string): Promise<AuthResponsePayload>;
  loginWithOAuth(
    provider: 'google' | 'apple',
    idToken: string,
    deviceId: string,
    profileHint?: { email?: string; name?: string },
  ): Promise<AuthResponsePayload>;
  registerFleetAdmin(input: {
    name: string;
    organizationName: string;
    email: string;
    password: string;
    phone?: string;
    deviceId: string;
  }): Promise<RegisterPendingResponse>;
  registerPersonalDriver(input: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    vehicleId?: string;
    deviceId: string;
  }): Promise<RegisterPendingResponse>;
  verifyEmail(email: string, code: string, deviceId: string): Promise<AuthResponsePayload>;
  resendOtp(email: string, purpose?: string): Promise<{ message: string; emailSent?: boolean }>;
  refreshSession(refreshToken: string, deviceId: string): Promise<AuthResponsePayload>;
  logoutSession(refreshToken: string, accessToken: string): Promise<void>;
  getMe(accessToken: string): Promise<Account>;
  requestPasswordReset(email: string): Promise<{
    message: string;
    emailSent?: boolean;
    emailMode?: string;
    emailStatus?: string;
  }>;
  completePasswordReset(email: string, code: string, newPassword: string): Promise<void>;
  changePassword(accessToken: string, currentPassword: string, newPassword: string): Promise<void>;
  requestEmailChange(accessToken: string, newEmail: string): Promise<{
    message: string;
    pendingEmail?: string;
    emailSent?: boolean;
  }>;
  confirmEmailChange(accessToken: string, code: string): Promise<Account>;
  updateAuthProfile(
    accessToken: string,
    patch: { name?: string; phone?: string; vehicleId?: string },
  ): Promise<Account>;
  recordConsent(accessToken: string, consent: ConsentRecord): Promise<void>;
  deleteAccount(accessToken: string, passwordOrToken?: string): Promise<void>;
  listVehicles(accessToken: string, activeOnly?: boolean): Promise<FleetVehicle[]>;
  createVehicle(
    accessToken: string,
    input: { label: string; plate?: string; makeModel?: string },
  ): Promise<FleetVehicle>;
  updateVehicle(
    accessToken: string,
    vehicleId: string,
    patch: { label?: string; plate?: string; makeModel?: string; isActive?: boolean },
  ): Promise<FleetVehicle>;
  deleteVehicle(accessToken: string, vehicleId: string): Promise<void>;
  assignVehicle(
    accessToken: string,
    driverId: string,
    vehicleId: string | null,
  ): Promise<{ id: string; vehicleId?: string | null }>;

  // Driver Domain & Read-Only Plan Entitlement
  getPlanEntitlement(accessToken: string): Promise<PlanEntitlement>;
  getFleetPolicyBounds(accessToken: string): Promise<FleetPolicyBounds>;
  getAiEngineConfig(accessToken: string): Promise<AiEngineConfig | null>;
  getDriverPreferences(accessToken: string): Promise<DriverPreferences>;
  saveDriverPreferences(accessToken: string, prefs: DriverPreferences): Promise<DriverPreferences>;
  updateDriverProfile(
    accessToken: string,
    patch: { name?: string; vehicleId?: string; phone?: string },
  ): Promise<Account>;
  getDriverDashboard(accessToken: string): Promise<DriverDashboardData>;
  getDriverTrips(accessToken: string, page: number, limit: number): Promise<PaginatedResult<Trip>>;
  getDriverAlerts(
    accessToken: string,
    params: { page: number; limit: number; category?: string; severity?: string },
  ): Promise<PaginatedResult<SafetyAlert>>;
  getDriverWeeklyReport(accessToken: string): Promise<DriverWeeklyReport>;
  acknowledgeAlert(accessToken: string, alertId: string): Promise<SafetyAlert>;
  syncTripBatch(accessToken: string, payload: TripSyncBatchPayload): Promise<Trip>;
  startRemoteSession?(accessToken: string, vehicle?: string): Promise<{ sessionId: string }>;

  // Fleet Admin Domain
  getAdminDashboard(accessToken: string): Promise<AdminDashboardData>;
  getAdminTrips(
    accessToken: string,
    params: { page: number; limit: number; lifecycleState?: string; search?: string },
  ): Promise<PaginatedResult<Trip>>;
  getAdminTripById(accessToken: string, tripId: string): Promise<Trip>;
  getAdminAlertById(accessToken: string, alertId: string): Promise<SafetyAlert>;
  stopTrip(accessToken: string, tripId: string): Promise<Trip>;
  getAdminDrivers(
    accessToken: string,
    params: { page: number; limit: number; search?: string },
  ): Promise<PaginatedResult<DriverSummary>>;
  getAdminDriverDetail(accessToken: string, driverId: string): Promise<DriverDetail>;
  enrollDriver(
    accessToken: string,
    input: {
      name: string;
      email: string;
      password?: string;
      phone?: string;
      vehicle?: string;
      sendEmail?: boolean;
    },
  ): Promise<EnrolledDriverResult>;
  toggleDriverStatus(accessToken: string, driverId: string): Promise<{ id: string; isActive: boolean }>;
  getAdminAlerts(
    accessToken: string,
    params: {
      page: number;
      limit: number;
      category?: string;
      severity?: string;
      triageStatus?: string;
    },
  ): Promise<PaginatedResult<SafetyAlert>>;
  triageAlert(
    accessToken: string,
    alertId: string,
    status: Exclude<AdminTriageStatus, 'pending'>,
    note?: string,
  ): Promise<SafetyAlert>;
  getAdminAnalytics(accessToken: string, range: AnalyticsRange): Promise<FleetAnalyticsData>;
  registerPushToken(accessToken: string, token: string, platform: string): Promise<void>;
  subscribeAdminFleet(
    accessToken: string,
    onEvent: (event: { type: 'alert_created' | 'trip_updated'; alert?: SafetyAlert; trip?: Trip }) => void,
  ): () => void;

  // DVR Monitoring Domain
  getDvrHealth(accessToken: string): Promise<DvrHealth>;
  listDvrDevices(accessToken: string): Promise<DvrDevice[]>;
  getDvrDevice(accessToken: string, deviceId: string): Promise<DvrDevice>;
  createDvrDevice(accessToken: string, payload: DvrDevicePayload): Promise<DvrDevice>;
  updateDvrDevice(
    accessToken: string,
    deviceId: string,
    payload: Partial<DvrDevicePayload>,
  ): Promise<DvrDevice>;
  deleteDvrDevice(accessToken: string, deviceId: string): Promise<void>;
  connectDvrDevice(accessToken: string, deviceId: string): Promise<DvrConnectResult>;
  disconnectDvrDevice(accessToken: string, deviceId: string): Promise<DvrRuntimeStatus>;
  getDvrDeviceStatus(accessToken: string, deviceId: string): Promise<DvrRuntimeStatus>;
  stopDvrStream(accessToken: string, deviceId: string): Promise<DvrRuntimeStatus>;
  getDvrStreamUrl(
    accessToken: string,
    deviceId: string,
    channel: number,
    stream: DvrStreamType,
  ): string;
}

export class FastApiTransportAdapter implements BackendTransport {
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  private async request<T>(
    path: string,
    options: {
      method?: string;
      token?: string;
      body?: unknown;
      timeoutMs?: number;
    } = {},
  ): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (options.token) {
      headers.Authorization = `Bearer ${options.token}`;
    }

    const timeoutMs = options.timeoutMs ?? 12_000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        method: options.method ?? 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new TransportHttpError(
          0,
          'Request timed out. Verify the backend server is running and reachable on your network.',
        );
      }
      throw new TransportHttpError(
        0,
        'Cannot reach the DriveGuard server. Check your internet/Wi-Fi connection and backend URL.',
      );
    } finally {
      clearTimeout(timer);
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail =
        typeof data?.detail === 'string'
          ? data.detail
          : Array.isArray(data?.detail)
            ? data.detail.map((d: { msg?: string }) => d.msg ?? 'Validation error').join(', ')
            : `Request failed (${res.status})`;
      throw new TransportHttpError(res.status, detail);
    }
    return data as T;
  }

  private mapAccount(raw: Record<string, unknown>): Account {
    const orgTypeRaw = raw.org_type ?? raw.orgType;
    const planTierRaw = raw.plan_tier ?? raw.planTier;
    const maxDriversRaw = raw.max_drivers ?? raw.maxDrivers;
    return {
      id: String(raw.id),
      name: String(raw.name),
      email: String(raw.email),
      role: (raw.role === 'admin' ? 'admin' : 'driver') as AccountRole,
      organizationId: raw.organization_id ? String(raw.organization_id) : undefined,
      organizationName: raw.organization_name ? String(raw.organization_name) : undefined,
      orgType: orgTypeRaw === 'personal' || orgTypeRaw === 'fleet' ? orgTypeRaw : undefined,
      isOrgOwner: Boolean(raw.is_org_owner ?? raw.isOrgOwner),
      planTier: planTierRaw === 'pro' || planTierRaw === 'free' ? planTierRaw : undefined,
      maxDrivers:
        typeof maxDriversRaw === 'number'
          ? maxDriversRaw
          : maxDriversRaw != null
            ? Number(maxDriversRaw)
            : undefined,
      mustChangePassword: Boolean(raw.must_change_password ?? raw.mustChangePassword),
      emailVerified: raw.email_verified !== false && raw.emailVerified !== false,
      pendingEmail: raw.pending_email
        ? String(raw.pending_email)
        : raw.pendingEmail
          ? String(raw.pendingEmail)
          : undefined,
      vehicleId: raw.vehicle_id ? String(raw.vehicle_id) : raw.vehicleId ? String(raw.vehicleId) : undefined,
      phone: raw.phone ? String(raw.phone) : undefined,
      avatar: raw.avatar ? String(raw.avatar) : undefined,
      isActive: raw.is_active !== false && raw.isActive !== false,
    };
  }

  private mapVehicle(raw: Record<string, unknown>): FleetVehicle {
    return {
      id: String(raw.id),
      organizationId: String(raw.organizationId ?? raw.organization_id ?? ''),
      label: String(raw.label ?? ''),
      plate: raw.plate ? String(raw.plate) : undefined,
      makeModel: raw.makeModel ? String(raw.makeModel) : raw.make_model ? String(raw.make_model) : undefined,
      isActive: raw.isActive !== false && raw.is_active !== false,
      assignedDriverId: raw.assignedDriverId
        ? String(raw.assignedDriverId)
        : raw.assigned_driver_id
          ? String(raw.assigned_driver_id)
          : null,
      createdAt: raw.createdAt ? String(raw.createdAt) : raw.created_at ? String(raw.created_at) : undefined,
    };
  }

  private mapPlanEntitlement(raw: Record<string, unknown>): PlanEntitlement {
    const accountMode = raw.accountMode === 'personal' || raw.accountMode === 'fleet'
      ? raw.accountMode
      : raw.orgType === 'personal'
        ? 'personal'
        : 'fleet';
    const orgType = raw.orgType === 'personal' || raw.orgType === 'fleet' ? raw.orgType : undefined;
    const tier = raw.tier === 'pro' || raw.planTier === 'pro' ? 'pro' : 'free';
    return {
      tier,
      accountMode,
      orgType,
      planTier: raw.planTier === 'pro' || raw.planTier === 'free' ? raw.planTier : tier,
      maxDrivers: typeof raw.maxDrivers === 'number' ? raw.maxDrivers : undefined,
      driversUsed: typeof raw.driversUsed === 'number' ? raw.driversUsed : undefined,
      freeTripsUsed: Number(raw.freeTripsUsed ?? 0),
      freeTripsLimit: Number(raw.freeTripsLimit ?? 10),
      statusLabel: String(raw.statusLabel ?? 'Plan status unavailable'),
      isOrgOwner: Boolean(raw.isOrgOwner),
      syncedAt: String(raw.syncedAt ?? new Date().toISOString()),
    };
  }

  private mapTrip(raw: Record<string, unknown>): Trip {
    const legacyStatus = String(raw.status ?? 'active');
    let lifecycleState: TripLifecycleState;
    if (raw.lifecycleState === 'active' || raw.lifecycleState === 'paused' || raw.lifecycleState === 'completed') {
      lifecycleState = raw.lifecycleState;
    } else if (legacyStatus === 'completed') {
      lifecycleState = 'completed';
    } else if (legacyStatus === 'paused') {
      lifecycleState = 'paused';
    } else {
      lifecycleState = 'active';
    }

    const rawSafety = raw.safetyState;
    const safetyState: SafetyState =
      rawSafety === 'caution' || rawSafety === 'warning' || rawSafety === 'critical'
        ? rawSafety
        : legacyStatus === 'warning' || legacyStatus === 'critical'
          ? legacyStatus
          : 'normal';

    return {
      id: String(raw.id ?? ''),
      clientUuid: String(raw.clientUuid ?? raw.id ?? ''),
      driverId: String(raw.driverId ?? ''),
      driverName: String(raw.driverName ?? 'Driver'),
      vehicle: String(raw.vehicle ?? 'Primary Vehicle'),
      startTime: String(raw.startTimeIso || raw.startTime || ''),
      endTime: raw.endTimeIso
        ? String(raw.endTimeIso)
        : raw.endTime
          ? String(raw.endTime)
          : undefined,
      durationMinutes: Number(raw.durationMinutes ?? 0),
      lifecycleState,
      safetyState,
      safetyScore: Number(raw.safetyScore ?? 100),
      mileage: Number(raw.mileage ?? raw.milesMonitored ?? 0),
      alertCount: Number(raw.alertCount ?? 0),
      criticalAlerts: Number(raw.criticalAlerts ?? 0),
      syncStatus: 'synced',
    };
  }

  private mapAlert(raw: Record<string, unknown>): SafetyAlert {
    const rawCat = String(raw.category ?? 'drowsiness');
    const category: AlertCategory =
      rawCat === 'distraction' ||
      rawCat === 'face_absent' ||
      rawCat === 'phone' ||
      rawCat === 'weapon'
        ? rawCat
        : 'drowsiness';
    const rawSev = String(raw.severity ?? 'medium');
    const severity: AlertSeverity =
      rawSev === 'low' || rawSev === 'high' || rawSev === 'critical' ? rawSev : 'medium';
    const rawTriage = raw.adminTriageStatus;
    const adminTriageStatus: AdminTriageStatus =
      rawTriage === 'cleared' || rawTriage === 'escalated'
        ? rawTriage
        : raw.acknowledged
          ? 'cleared'
          : 'pending';

    const objectClass =
      raw.objectClass != null
        ? String(raw.objectClass)
        : raw.object_class != null
          ? String(raw.object_class)
          : undefined;
    const baseMeta = (raw.metadata as SafetyAlert['metadata']) ?? undefined;
    const metadata =
      objectClass || category === 'weapon' || category === 'phone'
        ? {
            ...baseMeta,
            objectClass: objectClass ?? baseMeta?.objectClass,
            requiresVerification:
              category === 'weapon' ? true : baseMeta?.requiresVerification,
          }
        : baseMeta;

    return {
      id: String(raw.id ?? ''),
      clientUuid: String(raw.clientUuid ?? raw.id ?? ''),
      tripId: String(raw.tripId ?? raw.sessionId ?? ''),
      driverId: String(raw.driverId ?? ''),
      driverName: String(raw.driverName ?? 'Driver'),
      vehicle: String(raw.vehicle ?? 'Vehicle'),
      timestamp: String(raw.timestampIso || raw.timestamp || ''),
      category,
      title: String(raw.title ?? 'Safety Alert'),
      description: String(raw.description ?? raw.detail ?? ''),
      severity,
      confidence: Number(raw.confidence ?? 0.9),
      driverAcknowledgedAt: raw.driverAcknowledgedAt ? String(raw.driverAcknowledgedAt) : undefined,
      adminTriageStatus,
      triageNote: raw.triageNote ? String(raw.triageNote) : undefined,
      syncStatus: 'synced',
      metadata,
    };
  }

  private mapDailyPoint(raw: Record<string, unknown>): DailyScorePoint {
    const alertsSum =
      raw.alerts !== undefined
        ? Number(raw.alerts)
        : Number(raw.drowsiness ?? 0) + Number(raw.distraction ?? 0) + Number(raw.other ?? 0);
    return {
      label: String(raw.label ?? raw.day ?? ''),
      date: String(raw.date ?? ''),
      score: Number(raw.score ?? raw.value ?? 100),
      trips: Number(raw.trips ?? raw.sessions ?? 0),
      alerts: alertsSum,
    };
  }

  async loginWithPassword(email: string, password: string, deviceId: string): Promise<AuthResponsePayload> {
    const res = await this.request<Record<string, unknown>>('/api/auth/login', {
      method: 'POST',
      body: {
        email: email.trim().toLowerCase(),
        password,
        device_id: deviceId,
        platform: 'mobile',
      },
    });
    return {
      accessToken: String(res.access_token),
      refreshToken: String(res.refresh_token),
      account: this.mapAccount(res.user as Record<string, unknown>),
    };
  }

  async loginWithOAuth(
    provider: 'google' | 'apple',
    idToken: string,
    deviceId: string,
    profileHint?: { email?: string; name?: string },
  ): Promise<AuthResponsePayload> {
    const res = await this.request<Record<string, unknown>>(`/api/auth/oauth/${provider}`, {
      method: 'POST',
      body: { id_token: idToken, device_id: deviceId, ...profileHint },
    });
    return {
      accessToken: String(res.access_token),
      refreshToken: String(res.refresh_token),
      account: this.mapAccount(res.user as Record<string, unknown>),
    };
  }

  async registerFleetAdmin(input: {
    name: string;
    organizationName: string;
    email: string;
    password: string;
    phone?: string;
    deviceId: string;
  }): Promise<RegisterPendingResponse> {
    const res = await this.request<Record<string, unknown>>('/api/auth/register-fleet', {
      method: 'POST',
      body: {
        name: input.name.trim(),
        organization_name: input.organizationName.trim(),
        email: input.email.trim().toLowerCase(),
        password: input.password,
        phone: input.phone?.trim() || undefined,
        role: 'admin',
        device_id: input.deviceId,
        platform: 'mobile',
      },
    });
    return {
      requiresEmailVerification: true,
      email: String(res.email ?? input.email.trim().toLowerCase()),
      emailSent: Boolean(res.emailSent ?? res.email_sent),
      emailMode: String(res.emailMode ?? res.email_mode ?? ''),
      emailStatus: String(res.emailStatus ?? res.email_status ?? ''),
      message: String(res.message ?? 'Enter the 6-digit code sent to your email.'),
    };
  }

  async registerPersonalDriver(input: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    vehicleId?: string;
    deviceId: string;
  }): Promise<RegisterPendingResponse> {
    const res = await this.request<Record<string, unknown>>('/api/auth/register-personal', {
      method: 'POST',
      body: {
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        password: input.password,
        phone: input.phone?.trim() || undefined,
        vehicle_id: input.vehicleId?.trim() || undefined,
        device_id: input.deviceId,
        platform: 'mobile',
      },
    });
    return {
      requiresEmailVerification: true,
      email: String(res.email ?? input.email.trim().toLowerCase()),
      emailSent: Boolean(res.emailSent ?? res.email_sent),
      emailMode: String(res.emailMode ?? res.email_mode ?? ''),
      emailStatus: String(res.emailStatus ?? res.email_status ?? ''),
      message: String(res.message ?? 'Enter the 6-digit code sent to your email.'),
    };
  }

  async verifyEmail(email: string, code: string, deviceId: string): Promise<AuthResponsePayload> {
    const res = await this.request<Record<string, unknown>>('/api/auth/verify-email', {
      method: 'POST',
      body: {
        email: email.trim().toLowerCase(),
        code: code.trim(),
        device_id: deviceId,
        platform: 'mobile',
      },
    });
    return {
      accessToken: String(res.access_token),
      refreshToken: String(res.refresh_token),
      account: this.mapAccount(res.user as Record<string, unknown>),
    };
  }

  async resendOtp(email: string, purpose = 'signup_verify'): Promise<{ message: string; emailSent?: boolean }> {
    return this.request('/api/auth/resend-otp', {
      method: 'POST',
      body: { email: email.trim().toLowerCase(), purpose },
    });
  }

  async refreshSession(refreshToken: string, deviceId: string): Promise<AuthResponsePayload> {
    const res = await this.request<Record<string, unknown>>('/api/auth/refresh', {
      method: 'POST',
      body: { refresh_token: refreshToken, device_id: deviceId },
    });
    return {
      accessToken: String(res.access_token),
      refreshToken: String(res.refresh_token),
      account: this.mapAccount(res.user as Record<string, unknown>),
    };
  }

  async logoutSession(refreshToken: string, accessToken: string): Promise<void> {
    await this.request('/api/auth/logout', {
      method: 'POST',
      token: accessToken,
      body: { refresh_token: refreshToken },
    });
  }

  async getMe(accessToken: string): Promise<Account> {
    const raw = await this.request<Record<string, unknown>>('/api/auth/me', { token: accessToken });
    return this.mapAccount(raw);
  }

  async requestPasswordReset(email: string): Promise<{ message: string }> {
    return this.request('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: email.trim().toLowerCase() },
    });
  }

  async completePasswordReset(email: string, code: string, newPassword: string): Promise<void> {
    await this.request('/api/auth/reset-password', {
      method: 'POST',
      body: { email: email.trim().toLowerCase(), code, new_password: newPassword },
    });
  }

  async changePassword(accessToken: string, currentPassword: string, newPassword: string): Promise<void> {
    await this.request('/api/auth/change-password', {
      method: 'POST',
      token: accessToken,
      body: { current_password: currentPassword, new_password: newPassword },
    });
  }

  async requestEmailChange(
    accessToken: string,
    newEmail: string,
  ): Promise<{ message: string; pendingEmail?: string; emailSent?: boolean }> {
    const res = await this.request<Record<string, unknown>>('/api/auth/request-email-change', {
      method: 'POST',
      token: accessToken,
      body: { new_email: newEmail.trim().toLowerCase() },
    });
    return {
      message: String(res.message ?? ''),
      pendingEmail: res.pendingEmail ? String(res.pendingEmail) : undefined,
      emailSent: Boolean(res.emailSent),
    };
  }

  async confirmEmailChange(accessToken: string, code: string): Promise<Account> {
    const raw = await this.request<Record<string, unknown>>('/api/auth/confirm-email-change', {
      method: 'POST',
      token: accessToken,
      body: { code: code.trim() },
    });
    return this.mapAccount(raw);
  }

  async updateAuthProfile(
    accessToken: string,
    patch: { name?: string; phone?: string; vehicleId?: string },
  ): Promise<Account> {
    const raw = await this.request<Record<string, unknown>>('/api/auth/me', {
      method: 'PATCH',
      token: accessToken,
      body: { name: patch.name, phone: patch.phone, vehicle_id: patch.vehicleId },
    });
    return this.mapAccount(raw);
  }

  async listVehicles(accessToken: string, activeOnly = true): Promise<FleetVehicle[]> {
    const qs = `?active_only=${activeOnly ? 'true' : 'false'}`;
    const res = await this.request<{ items?: Record<string, unknown>[] }>(`/api/admin/vehicles${qs}`, {
      token: accessToken,
    });
    return (res.items ?? []).map((v) => this.mapVehicle(v));
  }

  async createVehicle(
    accessToken: string,
    input: { label: string; plate?: string; makeModel?: string },
  ): Promise<FleetVehicle> {
    const raw = await this.request<Record<string, unknown>>('/api/admin/vehicles', {
      method: 'POST',
      token: accessToken,
      body: {
        label: input.label.trim(),
        plate: input.plate?.trim() || undefined,
        make_model: input.makeModel?.trim() || undefined,
      },
    });
    return this.mapVehicle(raw);
  }

  async updateVehicle(
    accessToken: string,
    vehicleId: string,
    patch: { label?: string; plate?: string; makeModel?: string; isActive?: boolean },
  ): Promise<FleetVehicle> {
    const raw = await this.request<Record<string, unknown>>(`/api/admin/vehicles/${vehicleId}`, {
      method: 'PATCH',
      token: accessToken,
      body: {
        label: patch.label,
        plate: patch.plate,
        make_model: patch.makeModel,
        is_active: patch.isActive,
      },
    });
    return this.mapVehicle(raw);
  }

  async deleteVehicle(accessToken: string, vehicleId: string): Promise<void> {
    await this.request(`/api/admin/vehicles/${vehicleId}`, {
      method: 'DELETE',
      token: accessToken,
    });
  }

  async assignVehicle(
    accessToken: string,
    driverId: string,
    vehicleId: string | null,
  ): Promise<{ id: string; vehicleId?: string | null }> {
    const raw = await this.request<Record<string, unknown>>(
      `/api/admin/drivers/${driverId}/assign-vehicle`,
      {
        method: 'POST',
        token: accessToken,
        body: { vehicle_id: vehicleId },
      },
    );
    return {
      id: String(raw.id),
      vehicleId: raw.vehicleId != null ? String(raw.vehicleId) : raw.vehicle_id != null ? String(raw.vehicle_id) : null,
    };
  }

  async recordConsent(accessToken: string, consent: ConsentRecord): Promise<void> {
    await this.request('/api/auth/consent', {
      method: 'POST',
      token: accessToken,
      body: consent,
    });
  }

  async deleteAccount(accessToken: string, passwordOrToken?: string): Promise<void> {
    await this.request('/api/auth/account', {
      method: 'DELETE',
      token: accessToken,
      body: { verification: passwordOrToken },
    });
  }

  async getPlanEntitlement(accessToken: string): Promise<PlanEntitlement> {
    const raw = await this.request<Record<string, unknown>>('/api/billing/status', {
      token: accessToken,
    });
    return this.mapPlanEntitlement(raw);
  }

  async getFleetPolicyBounds(): Promise<FleetPolicyBounds> {
    try {
      const cfg = await this.request<{ fleetPolicyBounds?: FleetPolicyBounds }>('/api/config/mobile');
      return cfg.fleetPolicyBounds ?? DEFAULT_FLEET_POLICY_BOUNDS;
    } catch {
      return DEFAULT_FLEET_POLICY_BOUNDS;
    }
  }

  async getAiEngineConfig(): Promise<AiEngineConfig | null> {
    try {
      const cfg = await this.request<{ aiEngine?: unknown }>('/api/config/mobile');
      return mapAiEngineConfig(cfg.aiEngine);
    } catch {
      return null;
    }
  }

  async getDriverPreferences(accessToken: string): Promise<DriverPreferences> {
    return this.request('/api/driver/preferences', { token: accessToken });
  }

  async saveDriverPreferences(accessToken: string, prefs: DriverPreferences): Promise<DriverPreferences> {
    return this.request('/api/driver/preferences', {
      method: 'PUT',
      token: accessToken,
      body: prefs,
    });
  }

  async updateDriverProfile(
    accessToken: string,
    patch: { name?: string; vehicleId?: string; phone?: string },
  ): Promise<Account> {
    const raw = await this.request<Record<string, unknown>>('/api/driver/profile', {
      method: 'PATCH',
      token: accessToken,
      body: { name: patch.name, vehicle_id: patch.vehicleId, phone: patch.phone },
    });
    return this.mapAccount(raw);
  }

  async getDriverDashboard(accessToken: string): Promise<DriverDashboardData> {
    const raw = await this.request<Record<string, unknown>>('/api/driver/dashboard', { token: accessToken });
    const rawLast = (raw.lastTrip as Record<string, unknown> | null) ??
      ((raw.recentSessions as Record<string, unknown>[] | undefined)?.[0] ?? null);
    const rawAlerts = (raw.recentAlerts ?? raw.recentEvents ?? []) as Record<string, unknown>[];
    const rawTrend = (raw.weeklyScoreTrend ?? []) as Record<string, unknown>[];

    return {
      safetyScore: Number(raw.safetyScore ?? 100),
      hasTrips: Boolean(raw.hasTrips ?? raw.hasSessions),
      totalTripsToday: Number(raw.totalTripsToday ?? raw.sessionsToday ?? 0),
      driveMinutesToday: Number(raw.driveMinutesToday ?? raw.totalSessionTime ?? 0),
      milesToday: Number(raw.milesToday ?? 0),
      alertsToday: Number(raw.alertsToday ?? raw.safetyFlags ?? 0),
      lastTrip: rawLast ? this.mapTrip(rawLast) : null,
      recentAlerts: rawAlerts.map((a) => this.mapAlert(a)),
      weeklyScoreTrend: rawTrend.map((p) => this.mapDailyPoint(p)),
    };
  }

  async getDriverTrips(accessToken: string, page: number, limit: number): Promise<PaginatedResult<Trip>> {
    const raw = await this.request<{ sessions: Record<string, unknown>[]; total: number; page: number; pages: number }>(
      `/api/driver/sessions?page=${page}&limit=${limit}`,
      { token: accessToken },
    );
    return {
      items: (raw.sessions ?? []).map((t) => this.mapTrip(t)),
      total: raw.total ?? 0,
      page: raw.page ?? page,
      pages: raw.pages ?? 1,
    };
  }

  async getDriverAlerts(
    accessToken: string,
    params: { page: number; limit: number; category?: string; severity?: string },
  ): Promise<PaginatedResult<SafetyAlert>> {
    const q = new URLSearchParams({ page: String(params.page), limit: String(params.limit) });
    if (params.category && params.category !== 'all') q.set('category', params.category);
    if (params.severity && params.severity !== 'all') q.set('severity', params.severity);
    const raw = await this.request<{ events: Record<string, unknown>[]; total: number; page: number; pages: number }>(
      `/api/driver/events?${q.toString()}`,
      { token: accessToken },
    );
    return {
      items: (raw.events ?? []).map((a) => this.mapAlert(a)),
      total: raw.total ?? 0,
      page: raw.page ?? params.page,
      pages: raw.pages ?? 1,
    };
  }

  async getDriverWeeklyReport(accessToken: string): Promise<DriverWeeklyReport> {
    const raw = await this.request<Record<string, unknown>>('/api/driver/reports', { token: accessToken });
    return {
      hasData: Boolean(raw.hasData),
      totalTrips: Number(raw.totalTrips ?? raw.totalSessions ?? 0),
      totalHoursMonitored: Number(raw.totalHoursMonitored ?? 0),
      totalMiles: Number(raw.totalMiles ?? 0),
      weeklySafetyAverage: Number(raw.weeklySafetyAverage ?? 100),
      fatigueIncidentRatio: Number(raw.fatigueIncidentRatio ?? 0),
      avgEar: Number(raw.avgEar ?? 0.28),
      forwardFocusPct: Number(raw.forwardFocusPct ?? 100),
      drowsinessCount: Number(raw.drowsinessCount ?? 0),
      distractionCount: Number(raw.distractionCount ?? 0),
      faceAbsentCount: Number(raw.faceAbsentCount ?? 0),
      dailyScores: ((raw.dailyScores ?? []) as Record<string, unknown>[]).map((p) => this.mapDailyPoint(p)),
      hourlyAlerts: ((raw.hourlyAlerts ?? []) as Record<string, unknown>[]).map((h) => ({
        label: String(h.label ?? ''),
        count: Number(h.count ?? h.value ?? 0),
      })),
    };
  }

  async acknowledgeAlert(accessToken: string, alertId: string): Promise<SafetyAlert> {
    const raw = await this.request<Record<string, unknown>>(`/api/alerts/${alertId}/acknowledge`, {
      method: 'PATCH',
      token: accessToken,
      body: {},
    });
    return this.mapAlert(raw);
  }

  async startRemoteSession(accessToken: string, vehicle?: string): Promise<{ sessionId: string }> {
    const raw = await this.request<{ sessionId?: string; id?: string }>('/api/sessions/start', {
      method: 'POST',
      token: accessToken,
      body: { vehicle: vehicle || 'Mobile Cockpit Unit' },
    });
    return { sessionId: String(raw.sessionId ?? raw.id ?? '') };
  }

  async syncTripBatch(accessToken: string, payload: TripSyncBatchPayload): Promise<Trip> {
    const raw = await this.request<Record<string, unknown>>(`/api/sessions/${payload.trip.id}/events/batch`, {
      method: 'POST',
      token: accessToken,
      body: payload,
    });
    return this.mapTrip(raw);
  }

  async getAdminDashboard(accessToken: string): Promise<AdminDashboardData> {
    const raw = await this.request<Record<string, unknown>>('/api/admin/dashboard', { token: accessToken });
    const rawTrips = (raw.activeTrips ?? raw.activeSessions ?? []) as Record<string, unknown>[];
    const rawAlerts = (raw.priorityAlerts ?? []) as Record<string, unknown>[];
    const rawTrend = (raw.fleetTrend ?? []) as Record<string, unknown>[];
    return {
      enrolledDrivers: Number(raw.enrolledDrivers ?? 0),
      activeTripsCount: Number(raw.activeTripsCount ?? raw.activeFeeds ?? 0),
      alertsToday: Number(raw.alertsToday ?? 0),
      resolvedAlertsToday: Number(raw.resolvedAlertsToday ?? 0),
      drowsinessEvents: Number(raw.drowsinessEvents ?? 0),
      distractionEvents: Number(raw.distractionEvents ?? 0),
      faceAbsentEvents: Number(raw.faceAbsentEvents ?? 0),
      fleetSafetyScore: Number(raw.fleetSafetyScore ?? 100),
      activeTrips: rawTrips.map((t) => this.mapTrip(t)),
      priorityAlerts: rawAlerts.map((a) => this.mapAlert(a)),
      fleetTrend: rawTrend.map((p) => this.mapDailyPoint(p)),
    };
  }

  async getAdminTrips(
    accessToken: string,
    params: { page: number; limit: number; lifecycleState?: string; search?: string },
  ): Promise<PaginatedResult<Trip>> {
    const q = new URLSearchParams({ page: String(params.page), limit: String(params.limit) });
    if (params.lifecycleState && params.lifecycleState !== 'all') q.set('status', params.lifecycleState);
    if (params.search) q.set('search', params.search);
    const raw = await this.request<{ sessions: Record<string, unknown>[]; total: number; page: number; pages: number }>(
      `/api/admin/sessions?${q.toString()}`,
      { token: accessToken },
    );
    return {
      items: (raw.sessions ?? []).map((t) => this.mapTrip(t)),
      total: raw.total ?? 0,
      page: raw.page ?? params.page,
      pages: raw.pages ?? 1,
    };
  }

  async getAdminTripById(accessToken: string, tripId: string): Promise<Trip> {
    const raw = await this.request<Record<string, unknown>>(
      `/api/sessions/${encodeURIComponent(tripId)}`,
      { token: accessToken },
    );
    return this.mapTrip(raw);
  }

  async getAdminAlertById(accessToken: string, alertId: string): Promise<SafetyAlert> {
    const raw = await this.request<Record<string, unknown>>(
      `/api/alerts/${encodeURIComponent(alertId)}`,
      { token: accessToken },
    );
    return this.mapAlert(raw);
  }

  async stopTrip(accessToken: string, tripId: string): Promise<Trip> {
    const raw = await this.request<Record<string, unknown>>(`/api/sessions/${tripId}/stop`, {
      method: 'POST',
      token: accessToken,
    });
    return this.mapTrip(raw);
  }

  async getAdminDrivers(
    accessToken: string,
    params: { page: number; limit: number; search?: string },
  ): Promise<PaginatedResult<DriverSummary>> {
    const q = new URLSearchParams({ page: String(params.page), limit: String(params.limit) });
    if (params.search) q.set('search', params.search);
    const raw = await this.request<{ drivers: DriverSummary[]; total: number; page: number; pages: number }>(
      `/api/admin/drivers?${q.toString()}`,
      { token: accessToken },
    );
    return { items: raw.drivers ?? [], total: raw.total ?? 0, page: raw.page ?? params.page, pages: raw.pages ?? 1 };
  }

  async getAdminDriverDetail(accessToken: string, driverId: string): Promise<DriverDetail> {
    const raw = await this.request<Record<string, unknown>>(`/api/admin/drivers/${driverId}`, { token: accessToken });
    const rawTrips = (raw.recentTrips ?? raw.recentSessions ?? []) as Record<string, unknown>[];
    const rawAlerts = (raw.recentAlerts ?? []) as Record<string, unknown>[];
    return {
      id: String(raw.id ?? ''),
      name: String(raw.name ?? ''),
      email: String(raw.email ?? ''),
      phone: raw.phone ? String(raw.phone) : undefined,
      vehicle: String(raw.vehicle ?? 'Unassigned'),
      vehicleId: raw.vehicleId ? String(raw.vehicleId) : raw.vehicle_id ? String(raw.vehicle_id) : undefined,
      isActive: raw.isActive !== false,
      safetyScore: Number(raw.safetyScore ?? raw.avgSafetyScore ?? 100),
      totalTrips: Number(raw.totalTrips ?? raw.totalSessions ?? 0),
      totalHours: Number(raw.totalHours ?? 0),
      totalAlerts: Number(raw.totalAlerts ?? 0),
      memberSince: String(raw.memberSince ?? ''),
      recentTrips: rawTrips.map((t) => this.mapTrip(t)),
      recentAlerts: rawAlerts.map((a) => this.mapAlert(a)),
    };
  }

  async enrollDriver(
    accessToken: string,
    input: {
      name: string;
      email: string;
      password?: string;
      phone?: string;
      vehicle?: string;
      sendEmail?: boolean;
    },
  ): Promise<EnrolledDriverResult> {
    const raw = await this.request<{
      driver: DriverSummary;
      temporaryPassword?: string;
      emailSent?: boolean;
      emailMode?: string;
      emailStatus?: string;
    }>('/api/admin/drivers', {
      method: 'POST',
      token: accessToken,
      body: {
        name: input.name,
        email: input.email,
        password: input.password || undefined,
        phone: input.phone || undefined,
        vehicle: input.vehicle || undefined,
        send_email: input.sendEmail !== false,
      },
    });
    return {
      driver: raw.driver,
      temporaryPassword: raw.temporaryPassword,
      emailSent: raw.emailSent,
      emailMode: raw.emailMode,
      emailStatus: raw.emailStatus,
    };
  }

  async toggleDriverStatus(accessToken: string, driverId: string): Promise<{ id: string; isActive: boolean }> {
    return this.request(`/api/admin/drivers/${driverId}/status`, {
      method: 'PATCH',
      token: accessToken,
    });
  }

  async getAdminAlerts(
    accessToken: string,
    params: { page: number; limit: number; category?: string; severity?: string; triageStatus?: string },
  ): Promise<PaginatedResult<SafetyAlert>> {
    const q = new URLSearchParams({ page: String(params.page), limit: String(params.limit) });
    if (params.category && params.category !== 'all') q.set('category', params.category);
    if (params.severity && params.severity !== 'all') q.set('severity', params.severity);
    if (params.triageStatus && params.triageStatus !== 'all') q.set('triage_status', params.triageStatus);
    const raw = await this.request<{ alerts: Record<string, unknown>[]; total: number; page: number; pages: number }>(
      `/api/admin/alerts?${q.toString()}`,
      { token: accessToken },
    );
    return {
      items: (raw.alerts ?? []).map((a) => this.mapAlert(a)),
      total: raw.total ?? 0,
      page: raw.page ?? params.page,
      pages: raw.pages ?? 1,
    };
  }

  async triageAlert(
    accessToken: string,
    alertId: string,
    status: Exclude<AdminTriageStatus, 'pending'>,
    note?: string,
  ): Promise<SafetyAlert> {
    const endpoint = status === 'escalated' ? `/api/alerts/${alertId}/escalate` : `/api/alerts/${alertId}/acknowledge`;
    const raw = await this.request<Record<string, unknown>>(endpoint, {
      method: 'PATCH',
      token: accessToken,
      body: { note, triage_status: status },
    });
    return this.mapAlert(raw);
  }

  async getAdminAnalytics(accessToken: string, range: AnalyticsRange): Promise<FleetAnalyticsData> {
    const raw = await this.request<Record<string, unknown>>(`/api/admin/analytics?time_range=${range}`, { token: accessToken });
    const rawTrend = (raw.fleetScoreTrend ?? raw.scoreTrend ?? []) as Record<string, unknown>[];
    const rawCats = (raw.categoryDistribution ?? raw.categoryBreakdown ?? []) as Record<string, unknown>[];
    const rawHourly = (raw.hourlyViolationCurve ?? raw.hourlyCurve ?? []) as Record<string, unknown>[];
    return {
      range,
      fleetSafetyScore: Number(raw.fleetSafetyScore ?? raw.fleetAttentionIndex ?? 100),
      totalHoursMonitored: Number(raw.totalHoursMonitored ?? 0),
      criticalSeverityRatio: Number(
        raw.criticalSeverityRatioNum ?? (parseFloat(String(raw.criticalSeverityRatio ?? '0')) || 0),
      ),
      totalAlerts: Number(raw.totalAlerts ?? 0),
      totalTrips: Number(raw.totalTrips ?? raw.totalSessions ?? 0),
      scoreTrend: rawTrend.map((p) => this.mapDailyPoint(p)),
      categoryBreakdown: rawCats.map((c) => ({
        label: String(c.label ?? ''),
        count: Number(c.count ?? c.value ?? 0),
      })),
      hourlyCurve: rawHourly.map((h) => ({
        label: String(h.label ?? ''),
        count: Number(h.count ?? h.value ?? 0),
      })),
    };
  }

  async registerPushToken(accessToken: string, token: string, platform: string): Promise<void> {
    await this.request('/api/devices/push-token', {
      method: 'POST',
      token: accessToken,
      body: { token, platform },
    });
  }

  subscribeAdminFleet(
    accessToken: string,
    onEvent: (event: { type: 'alert_created' | 'trip_updated'; alert?: SafetyAlert; trip?: Trip }) => void,
  ): () => void {
    const wsBase = this.baseUrl.replace(/^http/, 'ws');
    let closed = false;
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`${wsBase}/ws/dashboard/admin?token=${encodeURIComponent(accessToken)}`);
      ws.onmessage = (msg) => {
        if (closed) return;
        try {
          const parsed = JSON.parse(String(msg.data)) as {
            type?: string;
            alert?: Record<string, unknown>;
            trip?: Record<string, unknown>;
          };
          if (parsed?.type === 'alert_created' && parsed.alert) {
            onEvent({ type: 'alert_created', alert: this.mapAlert(parsed.alert) });
          } else if (parsed?.type === 'trip_updated' && parsed.trip) {
            onEvent({ type: 'trip_updated', trip: this.mapTrip(parsed.trip) });
          }
        } catch {
          // ignore malformed messages
        }
      };
    } catch {
      // ignore WS failure on offline
    }
    return () => {
      closed = true;
      ws?.close();
    };
  }

  private mapDvrDevice(raw: Record<string, unknown>): DvrDevice {
    return {
      id: String(raw.id ?? ''),
      name: String(raw.name ?? 'DVR Unit'),
      host: String(raw.host ?? ''),
      httpPort: Number(raw.http_port ?? 80),
      rtspPort: Number(raw.rtsp_port ?? 554),
      username: String(raw.username ?? ''),
      hasPassword: Boolean(raw.has_password ?? true),
      channels: Number(raw.channels ?? 4),
      defaultStream: raw.default_stream === 'main' ? 'main' : 'sub',
      isConnected: Boolean(raw.is_connected),
      status: (raw.status as DvrDevice['status']) ?? 'disconnected',
      isStreaming: Boolean(raw.is_streaming),
      activeChannel: raw.active_channel != null ? Number(raw.active_channel) : null,
      activeStream:
        raw.active_stream === 'main' || raw.active_stream === 'sub' ? raw.active_stream : null,
      error: raw.error != null ? String(raw.error) : null,
      createdAt: raw.created_at != null ? String(raw.created_at) : null,
      updatedAt: raw.updated_at != null ? String(raw.updated_at) : null,
    };
  }

  private mapDvrRuntimeStatus(raw: Record<string, unknown>): DvrRuntimeStatus {
    return {
      deviceId: String(raw.device_id ?? ''),
      status: (raw.status as DvrRuntimeStatus['status']) ?? 'disconnected',
      isConnected: Boolean(raw.is_connected),
      isStreaming: Boolean(raw.is_streaming),
      activeChannel: raw.active_channel != null ? Number(raw.active_channel) : null,
      activeStream:
        raw.active_stream === 'main' || raw.active_stream === 'sub' ? raw.active_stream : null,
      error: raw.error != null ? String(raw.error) : null,
      startedAt: raw.started_at != null ? String(raw.started_at) : null,
      framesSent: Number(raw.frames_sent ?? 0),
      ffmpegAvailable: Boolean(raw.ffmpeg_available),
    };
  }

  async getDvrHealth(accessToken: string): Promise<DvrHealth> {
    const raw = await this.request<Record<string, unknown>>('/api/dvr/health', {
      token: accessToken,
    });
    return {
      ffmpegAvailable: Boolean(raw.ffmpeg_available),
      ffmpegSource: raw.ffmpeg_source != null ? String(raw.ffmpeg_source) : null,
      activeStreams: Number(raw.active_streams ?? 0),
      supportedStreams: Array.isArray(raw.supported_streams)
        ? (raw.supported_streams as DvrStreamType[])
        : ['main', 'sub'],
    };
  }

  async listDvrDevices(accessToken: string): Promise<DvrDevice[]> {
    const raw = await this.request<Record<string, unknown>[]>('/api/dvr/devices', {
      token: accessToken,
    });
    return Array.isArray(raw) ? raw.map((d) => this.mapDvrDevice(d)) : [];
  }

  async getDvrDevice(accessToken: string, deviceId: string): Promise<DvrDevice> {
    const raw = await this.request<Record<string, unknown>>(
      `/api/dvr/devices/${encodeURIComponent(deviceId)}`,
      { token: accessToken },
    );
    return this.mapDvrDevice(raw);
  }

  async createDvrDevice(accessToken: string, payload: DvrDevicePayload): Promise<DvrDevice> {
    const raw = await this.request<Record<string, unknown>>('/api/dvr/devices', {
      method: 'POST',
      token: accessToken,
      body: {
        name: payload.name,
        host: payload.host,
        http_port: payload.httpPort,
        rtsp_port: payload.rtspPort,
        username: payload.username,
        password: payload.password ?? '',
        channels: payload.channels,
        default_stream: payload.defaultStream,
      },
    });
    return this.mapDvrDevice(raw);
  }

  async updateDvrDevice(
    accessToken: string,
    deviceId: string,
    payload: Partial<DvrDevicePayload>,
  ): Promise<DvrDevice> {
    const body: Record<string, unknown> = {};
    if (payload.name !== undefined) body.name = payload.name;
    if (payload.host !== undefined) body.host = payload.host;
    if (payload.httpPort !== undefined) body.http_port = payload.httpPort;
    if (payload.rtspPort !== undefined) body.rtsp_port = payload.rtspPort;
    if (payload.username !== undefined) body.username = payload.username;
    if (payload.password !== undefined) body.password = payload.password;
    if (payload.channels !== undefined) body.channels = payload.channels;
    if (payload.defaultStream !== undefined) body.default_stream = payload.defaultStream;

    const raw = await this.request<Record<string, unknown>>(
      `/api/dvr/devices/${encodeURIComponent(deviceId)}`,
      { method: 'PUT', token: accessToken, body },
    );
    return this.mapDvrDevice(raw);
  }

  async deleteDvrDevice(accessToken: string, deviceId: string): Promise<void> {
    await this.request(`/api/dvr/devices/${encodeURIComponent(deviceId)}`, {
      method: 'DELETE',
      token: accessToken,
    });
  }

  async connectDvrDevice(accessToken: string, deviceId: string): Promise<DvrConnectResult> {
    const raw = await this.request<Record<string, unknown>>(
      `/api/dvr/devices/${encodeURIComponent(deviceId)}/connect`,
      { method: 'POST', token: accessToken },
    );
    return {
      deviceId: String(raw.device_id ?? deviceId),
      connected: Boolean(raw.connected),
      status: (raw.status as DvrConnectResult['status']) ?? 'error',
      message: String(raw.message ?? ''),
      rtspReachable: Boolean(raw.rtsp_reachable),
      httpReachable: Boolean(raw.http_reachable),
      ffmpegAvailable: Boolean(raw.ffmpeg_available),
      error: raw.error != null ? String(raw.error) : null,
    };
  }

  async disconnectDvrDevice(accessToken: string, deviceId: string): Promise<DvrRuntimeStatus> {
    const raw = await this.request<Record<string, unknown>>(
      `/api/dvr/devices/${encodeURIComponent(deviceId)}/disconnect`,
      { method: 'POST', token: accessToken },
    );
    return this.mapDvrRuntimeStatus(raw);
  }

  async getDvrDeviceStatus(accessToken: string, deviceId: string): Promise<DvrRuntimeStatus> {
    const raw = await this.request<Record<string, unknown>>(
      `/api/dvr/devices/${encodeURIComponent(deviceId)}/status`,
      { token: accessToken },
    );
    return this.mapDvrRuntimeStatus(raw);
  }

  async stopDvrStream(accessToken: string, deviceId: string): Promise<DvrRuntimeStatus> {
    const raw = await this.request<Record<string, unknown>>(
      `/api/dvr/devices/${encodeURIComponent(deviceId)}/stream/stop`,
      { method: 'POST', token: accessToken },
    );
    return this.mapDvrRuntimeStatus(raw);
  }

  getDvrStreamUrl(
    accessToken: string,
    deviceId: string,
    channel: number,
    stream: DvrStreamType,
  ): string {
    const base = this.baseUrl.replace(/\/+$/, '');
    return `${base}/api/dvr/devices/${encodeURIComponent(deviceId)}/hls/index.m3u8?channel=${encodeURIComponent(String(channel))}&stream=${encodeURIComponent(stream)}&token=${encodeURIComponent(accessToken)}`;
  }
}

interface StoredAccount extends Account {
  password: string;
}

/**
 * Stateful in-memory adapter enabling Phase 1 mobile-first execution (per ADR-0002)
 * and fast, deterministic automated tests without requiring a running backend server.
 */
export class InMemoryTransportAdapter implements BackendTransport {
  private accounts = new Map<string, StoredAccount>();
  private tokens = new Map<string, { accountId: string; kind: 'access' | 'refresh'; deviceId: string }>();
  private preferences = new Map<string, DriverPreferences>();
  private entitlements = new Map<string, PlanEntitlement>();
  private consents = new Map<string, ConsentRecord[]>();
  private trips = new Map<string, Trip>();
  private alerts = new Map<string, SafetyAlert>();
  private vehicles = new Map<string, FleetVehicle>();
  private resetCodes = new Map<string, string>();
  private fleetListeners = new Set<(event: { type: 'alert_created' | 'trip_updated'; alert?: SafetyAlert; trip?: Trip }) => void>();
  private dvrDevices = new Map<string, DvrDevice>();
  private seq = 100;

  public refreshCallCount = 0;
  public pushTokens: { accountId: string; token: string; platform: string }[] = [];
  public policyBounds: FleetPolicyBounds = { ...DEFAULT_FLEET_POLICY_BOUNDS };
  public platformAiEngine: AiEngineConfig | null = null;

  constructor() {
    this.seedInitialData();
  }

  private nextId(prefix: string): string {
    this.seq += 1;
    return `${prefix}-${this.seq}`;
  }

  private seedInitialData(): void {
    const driverId = 'USR-DRV-01';
    const driver2Id = 'USR-DRV-02';
    const adminId = 'USR-ADM-01';

    this.accounts.set(driverId, {
      id: driverId,
      name: 'Alex Mercer',
      email: 'driver@driveguard.ai',
      password: 'Password123!',
      role: 'driver',
      organizationId: 'ORG-DEFAULT01',
      organizationName: 'DriveGuard Default Fleet',
      orgType: 'fleet',
      isOrgOwner: false,
      planTier: 'pro',
      maxDrivers: 25,
      mustChangePassword: false,
      vehicleId: 'TRK-402',
      phone: '+1-555-0142',
      isActive: true,
      memberSince: 'January 2026',
    });
    this.accounts.set(driver2Id, {
      id: driver2Id,
      name: 'Maya Lin',
      email: 'maya.lin@driveguard.ai',
      password: 'Password123!',
      role: 'driver',
      organizationId: 'ORG-DEFAULT01',
      organizationName: 'DriveGuard Default Fleet',
      orgType: 'fleet',
      isOrgOwner: false,
      planTier: 'pro',
      maxDrivers: 25,
      mustChangePassword: false,
      vehicleId: 'VAN-118',
      phone: '+1-555-0198',
      isActive: true,
      memberSince: 'March 2026',
    });
    this.accounts.set(adminId, {
      id: adminId,
      name: 'Sarah Jenkins',
      email: 'admin@driveguard.ai',
      password: 'Password123!',
      role: 'admin',
      organizationId: 'ORG-DEFAULT01',
      organizationName: 'DriveGuard Default Fleet',
      orgType: 'fleet',
      isOrgOwner: true,
      planTier: 'pro',
      maxDrivers: 25,
      mustChangePassword: false,
      phone: '+1-555-0100',
      isActive: true,
      memberSince: 'January 2026',
    });

    this.entitlements.set(driverId, {
      tier: 'pro',
      accountMode: 'fleet',
      orgType: 'fleet',
      planTier: 'pro',
      maxDrivers: 25,
      driversUsed: 2,
      freeTripsUsed: 0,
      freeTripsLimit: 0,
      statusLabel: 'Fleet Driver (Pro org)',
      isOrgOwner: false,
      syncedAt: new Date().toISOString(),
    });
    this.entitlements.set(driver2Id, {
      tier: 'pro',
      accountMode: 'fleet',
      orgType: 'fleet',
      planTier: 'pro',
      maxDrivers: 25,
      driversUsed: 2,
      freeTripsUsed: 0,
      freeTripsLimit: 0,
      statusLabel: 'Fleet Driver (Pro org)',
      isOrgOwner: false,
      syncedAt: new Date().toISOString(),
    });
    this.entitlements.set(adminId, {
      tier: 'pro',
      accountMode: 'fleet',
      orgType: 'fleet',
      planTier: 'pro',
      maxDrivers: 25,
      driversUsed: 2,
      freeTripsUsed: 0,
      freeTripsLimit: 0,
      statusLabel: 'Fleet Pro (25 driver seats)',
      isOrgOwner: true,
      syncedAt: new Date().toISOString(),
    });

    const now = Date.now();
    const trip1: Trip = {
      id: 'TRP-901',
      clientUuid: 'seed-trip-901',
      driverId,
      driverName: 'Alex Mercer',
      vehicle: 'TRK-402',
      startTime: new Date(now - 3 * 3600_000).toISOString(),
      endTime: new Date(now - 2 * 3600_000).toISOString(),
      durationMinutes: 62,
      lifecycleState: 'completed',
      safetyState: 'normal',
      safetyScore: 94,
      mileage: 48.4,
      alertCount: 1,
      criticalAlerts: 0,
      syncStatus: 'synced',
    };
    const trip2: Trip = {
      id: 'TRP-902',
      clientUuid: 'seed-trip-902',
      driverId: driver2Id,
      driverName: 'Maya Lin',
      vehicle: 'VAN-118',
      startTime: new Date(now - 42 * 60_000).toISOString(),
      durationMinutes: 42,
      lifecycleState: 'active',
      safetyState: 'warning',
      safetyScore: 68,
      mileage: 26.1,
      alertCount: 2,
      criticalAlerts: 1,
      syncStatus: 'synced',
    };
    this.trips.set(trip1.id, trip1);
    this.trips.set(trip2.id, trip2);

    const alert1: SafetyAlert = {
      id: 'ALT-501',
      clientUuid: 'seed-alt-501',
      tripId: trip1.id,
      driverId,
      driverName: 'Alex Mercer',
      vehicle: 'TRK-402',
      timestamp: new Date(now - 140 * 60_000).toISOString(),
      category: 'distraction',
      title: 'Off-Road Gaze Detected',
      description: 'Head turned away from the road for 1.1s.',
      severity: 'medium',
      confidence: 0.94,
      driverAcknowledgedAt: new Date(now - 138 * 60_000).toISOString(),
      adminTriageStatus: 'cleared',
      triageNote: 'Verified brief mirror check.',
      syncStatus: 'synced',
      metadata: { yaw: 24.5, pitch: -4.2, elapsedMs: 1100 },
    };
    const alert2: SafetyAlert = {
      id: 'ALT-502',
      clientUuid: 'seed-alt-502',
      tripId: trip2.id,
      driverId: driver2Id,
      driverName: 'Maya Lin',
      vehicle: 'VAN-118',
      timestamp: new Date(now - 8 * 60_000).toISOString(),
      category: 'drowsiness',
      title: 'Microsleep Warning',
      description: 'Eyes closed continuously for 1.9 seconds.',
      severity: 'critical',
      confidence: 0.97,
      adminTriageStatus: 'pending',
      syncStatus: 'synced',
      metadata: { ear: 0.13, elapsedMs: 1900 },
    };
    this.alerts.set(alert1.id, alert1);
    this.alerts.set(alert2.id, alert2);
  }

  private stripPassword(acc: StoredAccount): Account {
    const { password: _p, ...rest } = acc;
    return { ...rest };
  }

  private issueTokens(account: StoredAccount, deviceId: string): AuthResponsePayload {
    const accessToken = `acc_${account.id}_${this.nextId('TOK')}`;
    const refreshToken = `ref_${account.id}_${this.nextId('RTK')}`;
    this.tokens.set(accessToken, { accountId: account.id, kind: 'access', deviceId });
    this.tokens.set(refreshToken, { accountId: account.id, kind: 'refresh', deviceId });
    return {
      accessToken,
      refreshToken,
      account: this.stripPassword(account),
    };
  }

  private requireAccount(accessToken: string, requiredRole?: AccountRole): StoredAccount {
    const entry = this.tokens.get(accessToken);
    if (!entry || entry.kind !== 'access') {
      throw new TransportHttpError(401, 'Invalid or expired access token.');
    }
    const acc = this.accounts.get(entry.accountId);
    if (!acc || !acc.isActive) {
      throw new TransportHttpError(401, 'Account unavailable or deactivated.');
    }
    if (requiredRole && acc.role !== requiredRole) {
      throw new TransportHttpError(403, `Requires ${requiredRole} permissions.`);
    }
    return acc;
  }

  /** Helper for automated tests to simulate access token expiration. */
  public expireAccessToken(accessToken: string): void {
    this.tokens.delete(accessToken);
  }

  /** Helper for automated tests to set a driver's plan entitlement. */
  public setEntitlement(accountId: string, entitlement: PlanEntitlement): void {
    this.entitlements.set(accountId, entitlement);
  }

  async loginWithPassword(email: string, password: string, deviceId: string): Promise<AuthResponsePayload> {
    const norm = email.trim().toLowerCase();
    const match = Array.from(this.accounts.values()).find((a) => a.email.toLowerCase() === norm);
    if (!match || match.password !== password) {
      throw new TransportHttpError(401, 'Invalid email or password.');
    }
    if (!match.isActive) {
      throw new TransportHttpError(403, 'Account is currently suspended.');
    }
    if (match.emailVerified === false) {
      throw new TransportHttpError(403, 'Email not verified. Enter the 6-digit code sent to your inbox.');
    }
    // Multi-device safe: preserves existing refresh tokens on other devices
    return this.issueTokens(match, deviceId);
  }

  async loginWithOAuth(
    provider: 'google' | 'apple',
    idToken: string,
    deviceId: string,
    profileHint?: { email?: string; name?: string },
  ): Promise<AuthResponsePayload> {
    if (!idToken) throw new TransportHttpError(400, 'Missing OAuth token.');
    const email = (profileHint?.email ?? `${provider}.user@driveguard.ai`).trim().toLowerCase();
    const acc = Array.from(this.accounts.values()).find((a) => a.email.toLowerCase() === email);
    if (!acc) {
      throw new TransportHttpError(
        403,
        'No account found for this email. Fleet Managers can register an organization; Drivers must be created by their Fleet Manager.',
      );
    }
    return this.issueTokens(acc, deviceId);
  }

  async registerFleetAdmin(input: {
    name: string;
    organizationName: string;
    email: string;
    password: string;
    phone?: string;
    deviceId: string;
  }): Promise<RegisterPendingResponse> {
    const norm = input.email.trim().toLowerCase();
    const exists = Array.from(this.accounts.values()).some((a) => a.email.toLowerCase() === norm);
    if (exists) {
      throw new TransportHttpError(409, 'An account with that email already exists.');
    }
    if (input.password.length < 8) {
      throw new TransportHttpError(422, 'Password must be at least 8 characters.');
    }
    const id = this.nextId('USR');
    const orgId = this.nextId('ORG');
    const created: StoredAccount = {
      id,
      name: input.name.trim(),
      email: norm,
      password: input.password,
      role: 'admin',
      organizationId: orgId,
      organizationName: input.organizationName.trim() || `${input.name.trim()}'s Fleet`,
      orgType: 'fleet',
      isOrgOwner: true,
      planTier: 'free',
      maxDrivers: 3,
      mustChangePassword: false,
      emailVerified: false,
      phone: input.phone?.trim() || undefined,
      isActive: true,
      memberSince: 'December 2026',
    };
    this.accounts.set(id, created);
    this.entitlements.set(id, {
      tier: 'free',
      accountMode: 'fleet',
      orgType: 'fleet',
      planTier: 'free',
      maxDrivers: 3,
      driversUsed: 0,
      freeTripsUsed: 0,
      freeTripsLimit: 0,
      statusLabel: 'Fleet Free (3 driver seats)',
      isOrgOwner: true,
      syncedAt: new Date().toISOString(),
    });
    this.resetCodes.set(`signup:${norm}`, '482910');
    return {
      requiresEmailVerification: true,
      email: norm,
      emailSent: true,
      emailMode: 'mock',
      emailStatus: 'Mock OTP: 482910',
      message: 'Enter the 6-digit code sent to your email.',
    };
  }

  async registerPersonalDriver(input: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    vehicleId?: string;
    deviceId: string;
  }): Promise<RegisterPendingResponse> {
    const norm = input.email.trim().toLowerCase();
    const exists = Array.from(this.accounts.values()).some((a) => a.email.toLowerCase() === norm);
    if (exists) {
      throw new TransportHttpError(409, 'An account with that email already exists.');
    }
    if (input.password.length < 8) {
      throw new TransportHttpError(422, 'Password must be at least 8 characters.');
    }
    const id = this.nextId('USR');
    const orgId = this.nextId('ORG');
    const created: StoredAccount = {
      id,
      name: input.name.trim(),
      email: norm,
      password: input.password,
      role: 'driver',
      organizationId: orgId,
      organizationName: `${input.name.trim()}'s Personal`,
      orgType: 'personal',
      isOrgOwner: true,
      planTier: 'free',
      maxDrivers: 1,
      mustChangePassword: false,
      emailVerified: false,
      phone: input.phone?.trim() || undefined,
      vehicleId: input.vehicleId?.trim() || undefined,
      isActive: true,
      memberSince: 'December 2026',
    };
    this.accounts.set(id, created);
    this.entitlements.set(id, {
      tier: 'free',
      accountMode: 'personal',
      orgType: 'personal',
      planTier: 'free',
      maxDrivers: 1,
      driversUsed: 1,
      freeTripsUsed: 0,
      freeTripsLimit: 10,
      statusLabel: 'Personal Free (0 of 10 trips used)',
      isOrgOwner: true,
      syncedAt: new Date().toISOString(),
    });
    this.resetCodes.set(`signup:${norm}`, '482910');
    return {
      requiresEmailVerification: true,
      email: norm,
      emailSent: true,
      emailMode: 'mock',
      emailStatus: 'Mock OTP: 482910',
      message: 'Enter the 6-digit code sent to your email.',
    };
  }

  async verifyEmail(email: string, code: string, deviceId: string): Promise<AuthResponsePayload> {
    const norm = email.trim().toLowerCase();
    const expected = this.resetCodes.get(`signup:${norm}`) ?? '482910';
    if (code.trim() !== expected) {
      throw new TransportHttpError(400, 'Verification code is invalid or expired.');
    }
    const acc = Array.from(this.accounts.values()).find((a) => a.email.toLowerCase() === norm);
    if (!acc) throw new TransportHttpError(404, 'Account not found.');
    acc.emailVerified = true;
    this.resetCodes.delete(`signup:${norm}`);
    return this.issueTokens(acc, deviceId);
  }

  async resendOtp(email: string, purpose = 'signup_verify'): Promise<{ message: string; emailSent?: boolean }> {
    const norm = email.trim().toLowerCase();
    const key = purpose === 'password_reset' ? norm : `${purpose.replace('_verify', '')}:${norm}`;
    this.resetCodes.set(purpose === 'password_reset' ? norm : `signup:${norm}`, '482910');
    void key;
    return { message: 'If eligible, a new code has been sent.', emailSent: true };
  }

  async refreshSession(refreshToken: string, deviceId: string): Promise<AuthResponsePayload> {
    this.refreshCallCount += 1;
    const entry = this.tokens.get(refreshToken);
    if (!entry || entry.kind !== 'refresh') {
      throw new TransportHttpError(401, 'Refresh token is invalid or revoked.');
    }
    const acc = this.accounts.get(entry.accountId);
    if (!acc || !acc.isActive) {
      throw new TransportHttpError(401, 'Account unavailable.');
    }
    // Rotate refresh token for this device only
    this.tokens.delete(refreshToken);
    return this.issueTokens(acc, deviceId || entry.deviceId);
  }

  async logoutSession(refreshToken: string, accessToken: string): Promise<void> {
    this.tokens.delete(refreshToken);
    this.tokens.delete(accessToken);
  }

  async getMe(accessToken: string): Promise<Account> {
    return this.stripPassword(this.requireAccount(accessToken));
  }

  async requestPasswordReset(email: string): Promise<{ message: string }> {
    const norm = email.trim().toLowerCase();
    this.resetCodes.set(norm, '482910');
    return { message: 'If an account matches that email, a 6-digit reset code has been sent.' };
  }

  async completePasswordReset(email: string, code: string, newPassword: string): Promise<void> {
    const norm = email.trim().toLowerCase();
    if (!code || code.trim().length < 4) {
      throw new TransportHttpError(400, 'Invalid verification code.');
    }
    if (newPassword.length < 8) {
      throw new TransportHttpError(422, 'Password must be at least 8 characters.');
    }
    const match = Array.from(this.accounts.values()).find((a) => a.email.toLowerCase() === norm);
    if (match) {
      match.password = newPassword;
    }
    this.resetCodes.delete(norm);
  }

  async changePassword(accessToken: string, currentPassword: string, newPassword: string): Promise<void> {
    const acc = this.requireAccount(accessToken);
    if (acc.password !== currentPassword) {
      throw new TransportHttpError(400, 'Current password does not match.');
    }
    if (newPassword.length < 8) {
      throw new TransportHttpError(422, 'New password must be at least 8 characters.');
    }
    acc.password = newPassword;
  }

  async requestEmailChange(
    accessToken: string,
    newEmail: string,
  ): Promise<{ message: string; pendingEmail?: string; emailSent?: boolean }> {
    const acc = this.requireAccount(accessToken);
    const norm = newEmail.trim().toLowerCase();
    if (Array.from(this.accounts.values()).some((a) => a.email.toLowerCase() === norm)) {
      throw new TransportHttpError(409, 'That email is already in use.');
    }
    acc.pendingEmail = norm;
    this.resetCodes.set(`email_change:${norm}`, '482910');
    return { message: 'Enter the code sent to your new email.', pendingEmail: norm, emailSent: true };
  }

  async confirmEmailChange(accessToken: string, code: string): Promise<Account> {
    const acc = this.requireAccount(accessToken);
    const pending = (acc.pendingEmail || '').toLowerCase();
    if (!pending) throw new TransportHttpError(400, 'No email change is pending.');
    if (code.trim() !== (this.resetCodes.get(`email_change:${pending}`) ?? '482910')) {
      throw new TransportHttpError(400, 'Verification code is invalid or expired.');
    }
    acc.email = pending;
    acc.pendingEmail = undefined;
    acc.emailVerified = true;
    this.resetCodes.delete(`email_change:${pending}`);
    return this.stripPassword(acc);
  }

  async updateAuthProfile(
    accessToken: string,
    patch: { name?: string; phone?: string; vehicleId?: string },
  ): Promise<Account> {
    const acc = this.requireAccount(accessToken);
    if (patch.name != null) acc.name = patch.name.trim();
    if (patch.phone !== undefined) acc.phone = patch.phone.trim() || undefined;
    if (patch.vehicleId !== undefined && acc.orgType === 'personal') {
      acc.vehicleId = patch.vehicleId.trim() || undefined;
    }
    return this.stripPassword(acc);
  }

  async listVehicles(accessToken: string, activeOnly = true): Promise<FleetVehicle[]> {
    const admin = this.requireAccount(accessToken, 'admin');
    return Array.from(this.vehicles.values()).filter(
      (v) =>
        v.organizationId === admin.organizationId &&
        (!activeOnly || v.isActive),
    );
  }

  async createVehicle(
    accessToken: string,
    input: { label: string; plate?: string; makeModel?: string },
  ): Promise<FleetVehicle> {
    const admin = this.requireAccount(accessToken, 'admin');
    const id = this.nextId('VEH');
    const veh: FleetVehicle = {
      id,
      organizationId: admin.organizationId || '',
      label: input.label.trim(),
      plate: input.plate?.trim(),
      makeModel: input.makeModel?.trim(),
      isActive: true,
      assignedDriverId: null,
    };
    this.vehicles.set(id, veh);
    return veh;
  }

  async updateVehicle(
    accessToken: string,
    vehicleId: string,
    patch: { label?: string; plate?: string; makeModel?: string; isActive?: boolean },
  ): Promise<FleetVehicle> {
    this.requireAccount(accessToken, 'admin');
    const veh = this.vehicles.get(vehicleId);
    if (!veh) throw new TransportHttpError(404, 'Vehicle not found.');
    if (patch.label != null) veh.label = patch.label.trim();
    if (patch.plate !== undefined) veh.plate = patch.plate?.trim() || undefined;
    if (patch.makeModel !== undefined) veh.makeModel = patch.makeModel?.trim() || undefined;
    if (patch.isActive !== undefined) veh.isActive = patch.isActive;
    return veh;
  }

  async deleteVehicle(accessToken: string, vehicleId: string): Promise<void> {
    this.requireAccount(accessToken, 'admin');
    this.vehicles.delete(vehicleId);
    for (const acc of this.accounts.values()) {
      if (acc.vehicleId === vehicleId) acc.vehicleId = undefined;
    }
  }

  async assignVehicle(
    accessToken: string,
    driverId: string,
    vehicleId: string | null,
  ): Promise<{ id: string; vehicleId?: string | null }> {
    this.requireAccount(accessToken, 'admin');
    const driver = this.accounts.get(driverId);
    if (!driver || driver.role !== 'driver') throw new TransportHttpError(404, 'Driver not found.');
    if (vehicleId) {
      for (const acc of this.accounts.values()) {
        if (acc.vehicleId === vehicleId && acc.id !== driverId) acc.vehicleId = undefined;
      }
    }
    driver.vehicleId = vehicleId || undefined;
    return { id: driver.id, vehicleId: driver.vehicleId ?? null };
  }

  async recordConsent(accessToken: string, consent: ConsentRecord): Promise<void> {
    const acc = this.requireAccount(accessToken);
    const list = this.consents.get(acc.id) ?? [];
    list.push(consent);
    this.consents.set(acc.id, list);
  }

  async deleteAccount(accessToken: string, passwordOrToken?: string): Promise<void> {
    const acc = this.requireAccount(accessToken);
    if (!acc.password.startsWith('oauth-') && passwordOrToken !== undefined && acc.password !== passwordOrToken) {
      throw new TransportHttpError(403, 'Password confirmation failed.');
    }
    this.accounts.delete(acc.id);
    this.entitlements.delete(acc.id);
    this.preferences.delete(acc.id);
    this.consents.delete(acc.id);
    for (const [tok, info] of this.tokens.entries()) {
      if (info.accountId === acc.id) this.tokens.delete(tok);
    }
    for (const [id, trip] of this.trips.entries()) {
      if (trip.driverId === acc.id) this.trips.delete(id);
    }
    for (const [id, alert] of this.alerts.entries()) {
      if (alert.driverId === acc.id) this.alerts.delete(id);
    }
  }

  async getPlanEntitlement(accessToken: string): Promise<PlanEntitlement> {
    const acc = this.requireAccount(accessToken);
    const driversUsed = Array.from(this.accounts.values()).filter(
      (a) => a.organizationId === acc.organizationId && a.role === 'driver' && a.isActive,
    ).length;
    const cached = this.entitlements.get(acc.id);
    const orgType = cached?.orgType ?? acc.orgType ?? 'fleet';
    const planTier = cached?.planTier ?? cached?.tier ?? acc.planTier ?? 'free';
    const maxDrivers = cached?.maxDrivers ?? acc.maxDrivers ?? (orgType === 'personal' ? 1 : 3);
    const accountMode =
      cached?.accountMode ?? (orgType === 'personal' ? 'personal' : 'fleet');
    return {
      tier: cached?.tier ?? planTier,
      accountMode,
      orgType,
      planTier,
      maxDrivers,
      driversUsed: cached?.driversUsed ?? driversUsed,
      freeTripsUsed: cached?.freeTripsUsed ?? 0,
      freeTripsLimit:
        cached?.freeTripsLimit ?? (orgType === 'personal' && planTier === 'free' ? 10 : 0),
      statusLabel:
        cached?.statusLabel ??
        (orgType === 'personal'
          ? `Personal ${planTier === 'pro' ? 'Pro' : 'Free'}`
          : `Fleet ${planTier === 'pro' ? 'Pro' : 'Free'} (${maxDrivers} driver seats)`),
      isOrgOwner: cached?.isOrgOwner ?? Boolean(acc.isOrgOwner),
      syncedAt: cached?.syncedAt ?? new Date().toISOString(),
    };
  }

  async getFleetPolicyBounds(accessToken: string): Promise<FleetPolicyBounds> {
    this.requireAccount(accessToken);
    return { ...this.policyBounds };
  }

  async getAiEngineConfig(accessToken: string): Promise<AiEngineConfig | null> {
    this.requireAccount(accessToken);
    if (!this.platformAiEngine || this.platformAiEngine.source !== 'platform') return null;
    return {
      source: 'platform',
      updatedAt: this.platformAiEngine.updatedAt ?? null,
      modules: { ...this.platformAiEngine.modules },
      thresholds: { ...this.platformAiEngine.thresholds },
    };
  }

  async getDriverPreferences(accessToken: string): Promise<DriverPreferences> {
    const acc = this.requireAccount(accessToken);
    return this.preferences.get(acc.id) ?? { ...DEFAULT_DRIVER_PREFERENCES };
  }

  async saveDriverPreferences(accessToken: string, prefs: DriverPreferences): Promise<DriverPreferences> {
    const acc = this.requireAccount(accessToken);
    const copy: DriverPreferences = { ...prefs, thresholds: { ...prefs.thresholds } };
    this.preferences.set(acc.id, copy);
    return copy;
  }

  async updateDriverProfile(
    accessToken: string,
    patch: { name?: string; vehicleId?: string; phone?: string },
  ): Promise<Account> {
    const acc = this.requireAccount(accessToken);
    if (patch.name?.trim()) acc.name = patch.name.trim();
    if (patch.vehicleId !== undefined) acc.vehicleId = patch.vehicleId.trim() || undefined;
    if (patch.phone !== undefined) acc.phone = patch.phone.trim() || undefined;
    return this.stripPassword(acc);
  }

  async getDriverDashboard(accessToken: string): Promise<DriverDashboardData> {
    const acc = this.requireAccount(accessToken, 'driver');
    const driverTrips = Array.from(this.trips.values())
      .filter((t) => t.driverId === acc.id)
      .sort((a, b) => b.startTime.localeCompare(a.startTime));
    const driverAlerts = Array.from(this.alerts.values())
      .filter((a) => a.driverId === acc.id)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    const avgScore =
      driverTrips.length > 0
        ? Math.round(driverTrips.reduce((s, t) => s + t.safetyScore, 0) / driverTrips.length)
        : 100;

    return {
      safetyScore: avgScore,
      hasTrips: driverTrips.length > 0,
      totalTripsToday: driverTrips.length,
      driveMinutesToday: driverTrips.reduce((s, t) => s + t.durationMinutes, 0),
      milesToday: Number(driverTrips.reduce((s, t) => s + t.mileage, 0).toFixed(1)),
      alertsToday: driverAlerts.length,
      lastTrip: driverTrips[0] ?? null,
      recentAlerts: driverAlerts.slice(0, 3),
      weeklyScoreTrend: this.buildTrendPoints(avgScore, driverTrips.length, driverAlerts.length),
    };
  }

  private buildTrendPoints(baseScore: number, tripsCount: number, alertsCount: number): DailyScorePoint[] {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    return days.map((label, i) => ({
      label,
      date: `2026-11-${String(29 - (6 - i)).padStart(2, '0')}`,
      score: Math.max(60, Math.min(100, baseScore - (i % 3 === 0 ? 3 : 0) + (i === 6 ? 2 : 0))),
      trips: i === 6 ? tripsCount : (i % 2) + 1,
      alerts: i === 6 ? alertsCount : i % 2,
    }));
  }

  async getDriverTrips(accessToken: string, page: number, limit: number): Promise<PaginatedResult<Trip>> {
    const acc = this.requireAccount(accessToken, 'driver');
    const all = Array.from(this.trips.values())
      .filter((t) => t.driverId === acc.id)
      .sort((a, b) => b.startTime.localeCompare(a.startTime));
    return this.paginate(all, page, limit);
  }

  async getDriverAlerts(
    accessToken: string,
    params: { page: number; limit: number; category?: string; severity?: string },
  ): Promise<PaginatedResult<SafetyAlert>> {
    const acc = this.requireAccount(accessToken, 'driver');
    const all = Array.from(this.alerts.values())
      .filter((a) => a.driverId === acc.id)
      .filter((a) => !params.category || params.category === 'all' || a.category === params.category)
      .filter((a) => !params.severity || params.severity === 'all' || a.severity === params.severity)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    return this.paginate(all, params.page, params.limit);
  }

  async getDriverWeeklyReport(accessToken: string): Promise<DriverWeeklyReport> {
    const acc = this.requireAccount(accessToken, 'driver');
    const trips = Array.from(this.trips.values()).filter((t) => t.driverId === acc.id);
    const alerts = Array.from(this.alerts.values()).filter((a) => a.driverId === acc.id);
    const totalHours = Number((trips.reduce((s, t) => s + t.durationMinutes, 0) / 60).toFixed(1));
    const totalMiles = Number(trips.reduce((s, t) => s + t.mileage, 0).toFixed(1));
    const avg =
      trips.length > 0 ? Math.round(trips.reduce((s, t) => s + t.safetyScore, 0) / trips.length) : 0;

    return {
      hasData: trips.length > 0,
      totalTrips: trips.length,
      totalHoursMonitored: totalHours,
      totalMiles,
      weeklySafetyAverage: avg,
      fatigueIncidentRatio: totalMiles > 0 ? Number((alerts.length / (totalMiles / 100)).toFixed(2)) : 0,
      avgEar: 0.278,
      forwardFocusPct: alerts.length === 0 ? 100 : Math.max(72, 98 - alerts.length * 4),
      drowsinessCount: alerts.filter((a) => a.category === 'drowsiness').length,
      distractionCount: alerts.filter((a) => a.category === 'distraction').length,
      faceAbsentCount: alerts.filter((a) => a.category === 'face_absent').length,
      dailyScores: this.buildTrendPoints(avg || 92, trips.length, alerts.length),
      hourlyAlerts: [
        { label: '08h', count: 0 },
        { label: '10h', count: 1 },
        { label: '12h', count: 0 },
        { label: '14h', count: alerts.length },
        { label: '16h', count: 1 },
        { label: '18h', count: 0 },
      ],
    };
  }

  async acknowledgeAlert(accessToken: string, alertId: string): Promise<SafetyAlert> {
    const acc = this.requireAccount(accessToken);
    const alert = this.alerts.get(alertId);
    if (!alert) throw new TransportHttpError(404, 'Alert not found.');
    if (acc.role === 'driver' && alert.driverId !== acc.id) {
      throw new TransportHttpError(403, 'Cannot acknowledge another driver alert.');
    }
    alert.driverAcknowledgedAt = new Date().toISOString();
    return { ...alert };
  }

  async syncTripBatch(accessToken: string, payload: TripSyncBatchPayload): Promise<Trip> {
    const acc = this.requireAccount(accessToken);
    const existing = Array.from(this.trips.values()).find(
      (t) => t.clientUuid === payload.trip.clientUuid || t.id === payload.trip.id,
    );
    const canonicalTrip: Trip = {
      ...payload.trip,
      id: existing?.id ?? (payload.trip.id.startsWith('LOCAL-') ? this.nextId('TRP') : payload.trip.id),
      driverId: payload.trip.driverId || acc.id,
      driverName: payload.trip.driverName || acc.name,
      syncStatus: 'synced',
    };
    const isNewTrip = !existing;
    this.trips.set(canonicalTrip.id, canonicalTrip);

    if (isNewTrip) {
      const ent = this.entitlements.get(acc.id);
      if (ent && ent.tier === 'free') {
        ent.freeTripsUsed += 1;
        ent.statusLabel = `Free Tier (${ent.freeTripsUsed} of ${ent.freeTripsLimit} trips used)`;
        ent.syncedAt = new Date().toISOString();
      }
    }

    for (const incomingAlert of payload.alerts) {
      const dup = Array.from(this.alerts.values()).find(
        (a) => a.clientUuid === incomingAlert.clientUuid || a.id === incomingAlert.id,
      );
      const saved: SafetyAlert = {
        ...incomingAlert,
        id: dup?.id ?? (incomingAlert.id.startsWith('LOCAL-') ? this.nextId('ALT') : incomingAlert.id),
        tripId: canonicalTrip.id,
        syncStatus: 'synced',
      };
      this.alerts.set(saved.id, saved);
      if (!dup) {
        this.fleetListeners.forEach((fn) => fn({ type: 'alert_created', alert: saved }));
      }
    }

    this.fleetListeners.forEach((fn) => fn({ type: 'trip_updated', trip: canonicalTrip }));
    return { ...canonicalTrip };
  }

  async getAdminDashboard(accessToken: string): Promise<AdminDashboardData> {
    this.requireAccount(accessToken, 'admin');
    const drivers = Array.from(this.accounts.values()).filter((a) => a.role === 'driver');
    const allTrips = Array.from(this.trips.values());
    const activeTrips = allTrips.filter((t) => t.lifecycleState !== 'completed');
    const allAlerts = Array.from(this.alerts.values()).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    const priorityAlerts = allAlerts.filter((a) => a.adminTriageStatus === 'pending');

    return {
      enrolledDrivers: drivers.length,
      activeTripsCount: activeTrips.length,
      alertsToday: allAlerts.length,
      resolvedAlertsToday: allAlerts.filter((a) => a.adminTriageStatus !== 'pending').length,
      drowsinessEvents: allAlerts.filter((a) => a.category === 'drowsiness').length,
      distractionEvents: allAlerts.filter((a) => a.category === 'distraction').length,
      faceAbsentEvents: allAlerts.filter((a) => a.category === 'face_absent').length,
      fleetSafetyScore:
        allTrips.length > 0
          ? Math.round(allTrips.reduce((s, t) => s + t.safetyScore, 0) / allTrips.length)
          : 100,
      activeTrips,
      priorityAlerts,
      fleetTrend: this.buildTrendPoints(88, allTrips.length, allAlerts.length),
    };
  }

  async getAdminTrips(
    accessToken: string,
    params: { page: number; limit: number; lifecycleState?: string; search?: string },
  ): Promise<PaginatedResult<Trip>> {
    this.requireAccount(accessToken, 'admin');
    const q = params.search?.trim().toLowerCase() ?? '';
    const all = Array.from(this.trips.values())
      .filter((t) => {
        if (!params.lifecycleState || params.lifecycleState === 'all') return true;
        if (params.lifecycleState === 'active') return t.lifecycleState !== 'completed';
        return t.lifecycleState === params.lifecycleState;
      })
      .filter(
        (t) =>
          !q ||
          t.driverName.toLowerCase().includes(q) ||
          t.vehicle.toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q),
      )
      .sort((a, b) => b.startTime.localeCompare(a.startTime));
    return this.paginate(all, params.page, params.limit);
  }

  async getAdminTripById(accessToken: string, tripId: string): Promise<Trip> {
    this.requireAccount(accessToken, 'admin');
    const trip = Array.from(this.trips.values()).find((t) => t.id === tripId || t.clientUuid === tripId);
    if (!trip) throw new TransportHttpError(404, 'Trip not found.');
    return { ...trip };
  }

  async getAdminAlertById(accessToken: string, alertId: string): Promise<SafetyAlert> {
    this.requireAccount(accessToken, 'admin');
    const alert = Array.from(this.alerts.values()).find((a) => a.id === alertId || a.clientUuid === alertId);
    if (!alert) throw new TransportHttpError(404, 'Alert not found.');
    return { ...alert };
  }

  async stopTrip(accessToken: string, tripId: string): Promise<Trip> {
    this.requireAccount(accessToken);
    const trip = this.trips.get(tripId);
    if (!trip) throw new TransportHttpError(404, 'Trip not found.');
    if (trip.lifecycleState === 'completed') {
      throw new TransportHttpError(400, 'Trip is already completed.');
    }
    // Intentionally allows stopping Trips even when safetyState is 'warning' or 'critical'
    trip.lifecycleState = 'completed';
    trip.endTime = new Date().toISOString();
    this.fleetListeners.forEach((fn) => fn({ type: 'trip_updated', trip }));
    return { ...trip };
  }

  async getAdminDrivers(
    accessToken: string,
    params: { page: number; limit: number; search?: string },
  ): Promise<PaginatedResult<DriverSummary>> {
    this.requireAccount(accessToken, 'admin');
    const q = params.search?.trim().toLowerCase() ?? '';
    const summaries = Array.from(this.accounts.values())
      .filter((a) => a.role === 'driver')
      .filter(
        (a) =>
          !q ||
          a.name.toLowerCase().includes(q) ||
          a.email.toLowerCase().includes(q) ||
          (a.vehicleId ?? '').toLowerCase().includes(q),
      )
      .map((a) => this.toDriverSummary(a));
    return this.paginate(summaries, params.page, params.limit);
  }

  private toDriverSummary(a: StoredAccount): DriverSummary {
    const trips = Array.from(this.trips.values()).filter((t) => t.driverId === a.id);
    const alerts = Array.from(this.alerts.values()).filter((al) => al.driverId === a.id);
    return {
      id: a.id,
      name: a.name,
      email: a.email,
      phone: a.phone,
      vehicle: a.vehicleId ?? 'Unassigned',
      vehicleId: a.vehicleId,
      isActive: a.isActive,
      safetyScore:
        trips.length > 0 ? Math.round(trips.reduce((s, t) => s + t.safetyScore, 0) / trips.length) : 100,
      totalTrips: trips.length,
      totalHours: Number((trips.reduce((s, t) => s + t.durationMinutes, 0) / 60).toFixed(1)),
      totalAlerts: alerts.length,
      memberSince: a.memberSince ?? 'December 2026',
    };
  }

  async getAdminDriverDetail(accessToken: string, driverId: string): Promise<DriverDetail> {
    this.requireAccount(accessToken, 'admin');
    const acc = this.accounts.get(driverId);
    if (!acc || acc.role !== 'driver') {
      throw new TransportHttpError(404, 'Driver not found.');
    }
    const recentTrips = Array.from(this.trips.values())
      .filter((t) => t.driverId === driverId)
      .sort((a, b) => b.startTime.localeCompare(a.startTime))
      .slice(0, 5);
    const recentAlerts = Array.from(this.alerts.values())
      .filter((a) => a.driverId === driverId)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 10);
    return {
      ...this.toDriverSummary(acc),
      recentTrips,
      recentAlerts,
    };
  }

  async enrollDriver(
    accessToken: string,
    input: {
      name: string;
      email: string;
      password?: string;
      phone?: string;
      vehicle?: string;
      sendEmail?: boolean;
    },
  ): Promise<EnrolledDriverResult> {
    const admin = this.requireAccount(accessToken, 'admin');
    if (admin.orgType === 'personal') {
      throw new TransportHttpError(
        403,
        'Personal Driver accounts cannot enroll fleet drivers. Create a separate Fleet Manager account.',
      );
    }
    const seatCap = admin.maxDrivers ?? 3;
    const activeDrivers = Array.from(this.accounts.values()).filter(
      (a) => a.organizationId === admin.organizationId && a.role === 'driver' && a.isActive,
    ).length;
    if (activeDrivers >= seatCap) {
      throw new TransportHttpError(
        402,
        `Driver seat limit reached (${activeDrivers}/${seatCap}). Upgrade to Fleet Pro for more seats, or deactivate an existing driver.`,
      );
    }
    const norm = input.email.trim().toLowerCase();
    const exists = Array.from(this.accounts.values()).some((a) => a.email.toLowerCase() === norm);
    if (exists) throw new TransportHttpError(409, 'Email is already enrolled.');
    const id = this.nextId('USR');
    const tempPassword = input.password?.trim() || `DG-${this.seq}-TMP!`;
    const created: StoredAccount = {
      id,
      name: input.name.trim(),
      email: norm,
      password: tempPassword,
      role: 'driver',
      organizationId: admin.organizationId,
      organizationName: admin.organizationName,
      orgType: 'fleet',
      isOrgOwner: false,
      planTier: admin.planTier ?? 'free',
      maxDrivers: admin.maxDrivers,
      mustChangePassword: true,
      emailVerified: true,
      vehicleId: input.vehicle?.trim() || undefined,
      phone: input.phone?.trim() || undefined,
      isActive: true,
      memberSince: 'December 2026',
    };
    this.accounts.set(id, created);
    this.entitlements.set(id, {
      tier: admin.planTier ?? 'free',
      accountMode: 'fleet',
      orgType: 'fleet',
      planTier: admin.planTier ?? 'free',
      maxDrivers: admin.maxDrivers,
      driversUsed: activeDrivers + 1,
      freeTripsUsed: 0,
      freeTripsLimit: 0,
      statusLabel: `Fleet Driver (${(admin.planTier ?? 'free').toString()} org)`,
      isOrgOwner: false,
      syncedAt: new Date().toISOString(),
    });
    const adminEnt = this.entitlements.get(admin.id);
    if (adminEnt) {
      adminEnt.driversUsed = activeDrivers + 1;
    }
    return {
      driver: this.toDriverSummary(created),
      temporaryPassword: tempPassword,
      emailSent: false,
      emailMode: input.sendEmail === false ? 'skipped' : 'log_fallback',
      emailStatus:
        input.sendEmail === false
          ? 'Email skipped by admin.'
          : 'Simulated in-memory mode — share the temporary password directly.',
    };
  }

  async toggleDriverStatus(accessToken: string, driverId: string): Promise<{ id: string; isActive: boolean }> {
    this.requireAccount(accessToken, 'admin');
    const acc = this.accounts.get(driverId);
    if (!acc || acc.role !== 'driver') {
      throw new TransportHttpError(404, 'Driver not found.');
    }
    acc.isActive = !acc.isActive;
    return { id: acc.id, isActive: acc.isActive };
  }

  async getAdminAlerts(
    accessToken: string,
    params: { page: number; limit: number; category?: string; severity?: string; triageStatus?: string },
  ): Promise<PaginatedResult<SafetyAlert>> {
    this.requireAccount(accessToken, 'admin');
    const all = Array.from(this.alerts.values())
      .filter((a) => !params.category || params.category === 'all' || a.category === params.category)
      .filter((a) => !params.severity || params.severity === 'all' || a.severity === params.severity)
      .filter((a) => !params.triageStatus || params.triageStatus === 'all' || a.adminTriageStatus === params.triageStatus)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    return this.paginate(all, params.page, params.limit);
  }

  async triageAlert(
    accessToken: string,
    alertId: string,
    status: Exclude<AdminTriageStatus, 'pending'>,
    note?: string,
  ): Promise<SafetyAlert> {
    this.requireAccount(accessToken, 'admin');
    const alert = this.alerts.get(alertId);
    if (!alert) throw new TransportHttpError(404, 'Alert not found.');
    alert.adminTriageStatus = status;
    if (note !== undefined) alert.triageNote = note;
    return { ...alert };
  }

  async getAdminAnalytics(accessToken: string, range: AnalyticsRange): Promise<FleetAnalyticsData> {
    this.requireAccount(accessToken, 'admin');
    const allTrips = Array.from(this.trips.values());
    const allAlerts = Array.from(this.alerts.values());
    const criticalCount = allAlerts.filter((a) => a.severity === 'critical').length;
    const avgScore =
      allTrips.length > 0
        ? Math.round(allTrips.reduce((s, t) => s + t.safetyScore, 0) / allTrips.length)
        : 92;

    const pointCount = range === '7d' ? 7 : range === '30d' ? 10 : 12;
    const scoreTrend: DailyScorePoint[] = Array.from({ length: pointCount }, (_, i) => ({
      label: range === '7d' ? `D${i + 1}` : `#${i + 1}`,
      date: `2026-11-${String(i + 1).padStart(2, '0')}`,
      score: Math.max(68, Math.min(100, avgScore - (i % 4) * 2 + 3)),
      trips: allTrips.length,
      alerts: allAlerts.length,
    }));

    return {
      range,
      fleetSafetyScore: avgScore,
      totalHoursMonitored: Number((allTrips.reduce((s, t) => s + t.durationMinutes, 0) / 60).toFixed(1)),
      criticalSeverityRatio: allAlerts.length > 0 ? Math.round((criticalCount / allAlerts.length) * 100) : 0,
      totalAlerts: allAlerts.length,
      totalTrips: allTrips.length,
      scoreTrend,
      categoryBreakdown: [
        { label: 'Drowsiness', count: allAlerts.filter((a) => a.category === 'drowsiness').length },
        { label: 'Distraction', count: allAlerts.filter((a) => a.category === 'distraction').length },
        { label: 'Face Absent', count: allAlerts.filter((a) => a.category === 'face_absent').length },
      ],
      hourlyCurve: [
        { label: '06h', count: 0 },
        { label: '10h', count: 1 },
        { label: '14h', count: allAlerts.length },
        { label: '18h', count: 1 },
        { label: '22h', count: 0 },
      ],
    };
  }

  async registerPushToken(accessToken: string, token: string, platform: string): Promise<void> {
    const acc = this.requireAccount(accessToken);
    this.pushTokens.push({ accountId: acc.id, token, platform });
  }

  async startRemoteSession(accessToken: string, _vehicle?: string): Promise<{ sessionId: string }> {
    this.requireAccount(accessToken);
    return { sessionId: this.nextId('TRP-LOCAL') };
  }

  subscribeAdminFleet(
    accessToken: string,
    onEvent: (event: { type: 'alert_created' | 'trip_updated'; alert?: SafetyAlert; trip?: Trip }) => void,
  ): () => void {
    this.requireAccount(accessToken, 'admin');
    this.fleetListeners.add(onEvent);
    return () => this.fleetListeners.delete(onEvent);
  }

  private paginate<T>(items: T[], page: number, limit: number): PaginatedResult<T> {
    const safeLimit = Math.max(1, limit);
    const total = items.length;
    const pages = Math.max(1, Math.ceil(total / safeLimit));
    const safePage = Math.max(1, Math.min(page, pages));
    const start = (safePage - 1) * safeLimit;
    return {
      items: items.slice(start, start + safeLimit),
      total,
      page: safePage,
      pages,
    };
  }

  private ensureSeedDvrDevices(): void {
    if (this.dvrDevices.size > 0) return;
    const now = new Date().toISOString();
    this.dvrDevices.set('DVR-101', {
      id: 'DVR-101',
      name: 'Depot North Bay DVR',
      host: '192.168.10.42',
      httpPort: 80,
      rtspPort: 554,
      username: 'admin',
      hasPassword: true,
      channels: 4,
      defaultStream: 'sub',
      isConnected: true,
      status: 'connected',
      isStreaming: false,
      activeChannel: null,
      activeStream: null,
      error: null,
      createdAt: now,
      updatedAt: now,
    });
    this.dvrDevices.set('DVR-102', {
      id: 'DVR-102',
      name: 'Truck-104 Mobile NVR',
      host: '10.8.0.14',
      httpPort: 8080,
      rtspPort: 554,
      username: 'fleetcam',
      hasPassword: true,
      channels: 2,
      defaultStream: 'sub',
      isConnected: false,
      status: 'disconnected',
      isStreaming: false,
      activeChannel: null,
      activeStream: null,
      error: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  async getDvrHealth(accessToken: string): Promise<DvrHealth> {
    this.requireAccount(accessToken, 'admin');
    this.ensureSeedDvrDevices();
    const activeStreams = Array.from(this.dvrDevices.values()).filter((d) => d.isStreaming).length;
    return {
      ffmpegAvailable: true,
      ffmpegSource: 'in-memory-sim',
      activeStreams,
      supportedStreams: ['main', 'sub'],
    };
  }

  async listDvrDevices(accessToken: string): Promise<DvrDevice[]> {
    this.requireAccount(accessToken, 'admin');
    this.ensureSeedDvrDevices();
    return Array.from(this.dvrDevices.values());
  }

  async getDvrDevice(accessToken: string, deviceId: string): Promise<DvrDevice> {
    this.requireAccount(accessToken, 'admin');
    this.ensureSeedDvrDevices();
    const device = this.dvrDevices.get(deviceId);
    if (!device) throw new TransportHttpError(404, 'DVR device not found.');
    return { ...device };
  }

  async createDvrDevice(accessToken: string, payload: DvrDevicePayload): Promise<DvrDevice> {
    this.requireAccount(accessToken, 'admin');
    this.ensureSeedDvrDevices();
    const id = this.nextId('DVR');
    const now = new Date().toISOString();
    const created: DvrDevice = {
      id,
      name: payload.name,
      host: payload.host,
      httpPort: payload.httpPort,
      rtspPort: payload.rtspPort,
      username: payload.username,
      hasPassword: Boolean(payload.password),
      channels: payload.channels,
      defaultStream: payload.defaultStream,
      isConnected: false,
      status: 'disconnected',
      isStreaming: false,
      activeChannel: null,
      activeStream: null,
      error: null,
      createdAt: now,
      updatedAt: now,
    };
    this.dvrDevices.set(id, created);
    return { ...created };
  }

  async updateDvrDevice(
    accessToken: string,
    deviceId: string,
    payload: Partial<DvrDevicePayload>,
  ): Promise<DvrDevice> {
    this.requireAccount(accessToken, 'admin');
    this.ensureSeedDvrDevices();
    const existing = this.dvrDevices.get(deviceId);
    if (!existing) throw new TransportHttpError(404, 'DVR device not found.');
    const updated: DvrDevice = {
      ...existing,
      name: payload.name ?? existing.name,
      host: payload.host ?? existing.host,
      httpPort: payload.httpPort ?? existing.httpPort,
      rtspPort: payload.rtspPort ?? existing.rtspPort,
      username: payload.username ?? existing.username,
      hasPassword: payload.password ? true : existing.hasPassword,
      channels: payload.channels ?? existing.channels,
      defaultStream: payload.defaultStream ?? existing.defaultStream,
      updatedAt: new Date().toISOString(),
    };
    this.dvrDevices.set(deviceId, updated);
    return { ...updated };
  }

  async deleteDvrDevice(accessToken: string, deviceId: string): Promise<void> {
    this.requireAccount(accessToken, 'admin');
    this.ensureSeedDvrDevices();
    if (!this.dvrDevices.delete(deviceId)) {
      throw new TransportHttpError(404, 'DVR device not found.');
    }
  }

  async connectDvrDevice(accessToken: string, deviceId: string): Promise<DvrConnectResult> {
    this.requireAccount(accessToken, 'admin');
    this.ensureSeedDvrDevices();
    const existing = this.dvrDevices.get(deviceId);
    if (!existing) throw new TransportHttpError(404, 'DVR device not found.');
    const updated: DvrDevice = {
      ...existing,
      isConnected: true,
      status: 'connected',
      error: null,
      updatedAt: new Date().toISOString(),
    };
    this.dvrDevices.set(deviceId, updated);
    return {
      deviceId,
      connected: true,
      status: 'connected',
      message: `Connected to ${updated.name} (${updated.host}:${updated.rtspPort}).`,
      rtspReachable: true,
      httpReachable: true,
      ffmpegAvailable: true,
      error: null,
    };
  }

  async disconnectDvrDevice(accessToken: string, deviceId: string): Promise<DvrRuntimeStatus> {
    this.requireAccount(accessToken, 'admin');
    this.ensureSeedDvrDevices();
    const existing = this.dvrDevices.get(deviceId);
    if (!existing) throw new TransportHttpError(404, 'DVR device not found.');
    const updated: DvrDevice = {
      ...existing,
      isConnected: false,
      isStreaming: false,
      status: 'disconnected',
      activeChannel: null,
      activeStream: null,
      error: null,
      updatedAt: new Date().toISOString(),
    };
    this.dvrDevices.set(deviceId, updated);
    return {
      deviceId,
      status: 'disconnected',
      isConnected: false,
      isStreaming: false,
      activeChannel: null,
      activeStream: null,
      error: null,
      startedAt: null,
      framesSent: 0,
      ffmpegAvailable: true,
    };
  }

  async getDvrDeviceStatus(accessToken: string, deviceId: string): Promise<DvrRuntimeStatus> {
    this.requireAccount(accessToken, 'admin');
    this.ensureSeedDvrDevices();
    const existing = this.dvrDevices.get(deviceId);
    if (!existing) throw new TransportHttpError(404, 'DVR device not found.');
    return {
      deviceId,
      status: existing.status,
      isConnected: existing.isConnected,
      isStreaming: existing.isStreaming,
      activeChannel: existing.activeChannel ?? null,
      activeStream: existing.activeStream ?? null,
      error: existing.error ?? null,
      startedAt: existing.isStreaming ? existing.updatedAt ?? null : null,
      framesSent: existing.isStreaming ? 120 : 0,
      ffmpegAvailable: true,
    };
  }

  async stopDvrStream(accessToken: string, deviceId: string): Promise<DvrRuntimeStatus> {
    this.requireAccount(accessToken, 'admin');
    this.ensureSeedDvrDevices();
    const existing = this.dvrDevices.get(deviceId);
    if (!existing) throw new TransportHttpError(404, 'DVR device not found.');
    const updated: DvrDevice = {
      ...existing,
      isStreaming: false,
      status: existing.isConnected ? 'connected' : 'disconnected',
      activeChannel: null,
      activeStream: null,
      updatedAt: new Date().toISOString(),
    };
    this.dvrDevices.set(deviceId, updated);
    return {
      deviceId,
      status: updated.status,
      isConnected: updated.isConnected,
      isStreaming: false,
      activeChannel: null,
      activeStream: null,
      error: null,
      startedAt: null,
      framesSent: 0,
      ffmpegAvailable: true,
    };
  }

  getDvrStreamUrl(
    _accessToken: string,
    deviceId: string,
    channel: number,
    stream: DvrStreamType,
  ): string {
    return `inmemory://api/dvr/${encodeURIComponent(deviceId)}/stream?channel=${channel}&stream=${stream}`;
  }
}
