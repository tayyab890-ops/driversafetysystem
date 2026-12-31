import type {
  AdminDashboardData,
  AdminTriageStatus,
  AnalyticsRange,
  DriverDetail,
  DriverSummary,
  DvrConnectResult,
  DvrDevice,
  DvrDevicePayload,
  DvrHealth,
  DvrRuntimeStatus,
  DvrStreamType,
  EnrolledDriverResult,
  FleetAnalyticsData,
  FleetVehicle,
  PaginatedResult,
  SafetyAlert,
  Trip,
} from '../domain/types';
import type { BackendTransport } from '../seams/backendTransport';
import type { DevicePlatform } from '../seams/devicePlatform';
import type { AuthSession } from './authSession';

export class FleetOperations {
  private readonly transport: BackendTransport;
  private readonly auth: AuthSession;
  private readonly platform: DevicePlatform;

  constructor(
    transport: BackendTransport,
    auth: AuthSession,
    platform: DevicePlatform,
  ) {
    this.transport = transport;
    this.auth = auth;
    this.platform = platform;
  }

  async getDashboard(): Promise<AdminDashboardData> {
    return this.auth.authenticatedCall((token) => this.transport.getAdminDashboard(token));
  }

  async listTrips(params: {
    page?: number;
    limit?: number;
    lifecycleState?: 'all' | 'active' | 'completed';
    search?: string;
  } = {}): Promise<PaginatedResult<Trip>> {
    return this.auth.authenticatedCall((token) =>
      this.transport.getAdminTrips(token, {
        page: params.page ?? 1,
        limit: params.limit ?? 20,
        lifecycleState: params.lifecycleState,
        search: params.search,
      }),
    );
  }

  async getTripDetail(tripId: string): Promise<Trip> {
    return this.auth.authenticatedCall((token) => this.transport.getAdminTripById(token, tripId));
  }

  async getAlertDetail(alertId: string): Promise<SafetyAlert> {
    return this.auth.authenticatedCall((token) => this.transport.getAdminAlertById(token, alertId));
  }

  async stopTrip(tripId: string): Promise<Trip> {
    return this.auth.authenticatedCall((token) => this.transport.stopTrip(token, tripId));
  }

  async listDrivers(params: {
    page?: number;
    limit?: number;
    search?: string;
  } = {}): Promise<PaginatedResult<DriverSummary>> {
    return this.auth.authenticatedCall((token) =>
      this.transport.getAdminDrivers(token, {
        page: params.page ?? 1,
        limit: params.limit ?? 20,
        search: params.search,
      }),
    );
  }

  async getDriverDetail(driverId: string): Promise<DriverDetail> {
    return this.auth.authenticatedCall((token) =>
      this.transport.getAdminDriverDetail(token, driverId),
    );
  }

  async enrollDriver(input: {
    name: string;
    email: string;
    password?: string;
    phone?: string;
    vehicle?: string;
    sendEmail?: boolean;
  }): Promise<EnrolledDriverResult> {
    return this.auth.authenticatedCall((token) => this.transport.enrollDriver(token, input));
  }

  async listVehicles(activeOnly = true): Promise<FleetVehicle[]> {
    return this.auth.authenticatedCall((token) => this.transport.listVehicles(token, activeOnly));
  }

  async createVehicle(input: {
    label: string;
    plate?: string;
    makeModel?: string;
  }): Promise<FleetVehicle> {
    return this.auth.authenticatedCall((token) => this.transport.createVehicle(token, input));
  }

  async updateVehicle(
    vehicleId: string,
    patch: { label?: string; plate?: string; makeModel?: string; isActive?: boolean },
  ): Promise<FleetVehicle> {
    return this.auth.authenticatedCall((token) =>
      this.transport.updateVehicle(token, vehicleId, patch),
    );
  }

  async deleteVehicle(vehicleId: string): Promise<void> {
    return this.auth.authenticatedCall((token) => this.transport.deleteVehicle(token, vehicleId));
  }

  async assignVehicle(
    driverId: string,
    vehicleId: string | null,
  ): Promise<{ id: string; vehicleId?: string | null }> {
    return this.auth.authenticatedCall((token) =>
      this.transport.assignVehicle(token, driverId, vehicleId),
    );
  }

  async toggleDriverStatus(driverId: string): Promise<{ id: string; isActive: boolean }> {
    return this.auth.authenticatedCall((token) =>
      this.transport.toggleDriverStatus(token, driverId),
    );
  }

  async listAlerts(params: {
    page?: number;
    limit?: number;
    category?: string;
    severity?: string;
    triageStatus?: string;
  } = {}): Promise<PaginatedResult<SafetyAlert>> {
    return this.auth.authenticatedCall((token) =>
      this.transport.getAdminAlerts(token, {
        page: params.page ?? 1,
        limit: params.limit ?? 20,
        category: params.category,
        severity: params.severity,
        triageStatus: params.triageStatus,
      }),
    );
  }

  async triageAlert(
    alertId: string,
    status: Exclude<AdminTriageStatus, 'pending'>,
    note?: string,
  ): Promise<SafetyAlert> {
    return this.auth.authenticatedCall((token) =>
      this.transport.triageAlert(token, alertId, status, note),
    );
  }

  async getAnalytics(range: AnalyticsRange): Promise<FleetAnalyticsData> {
    return this.auth.authenticatedCall((token) => this.transport.getAdminAnalytics(token, range));
  }

  async registerPushNotifications(platformLabel: string): Promise<string | null> {
    const pushToken = await this.platform.registerForPushToken();
    if (!pushToken) return null;
    await this.auth.authenticatedCall((token) =>
      this.transport.registerPushToken(token, pushToken, platformLabel),
    );
    return pushToken;
  }

  async callDriver(phoneNumber: string): Promise<void> {
    await this.platform.openDialer(phoneNumber);
  }

  async shareAlertsCsv(alerts: SafetyAlert[]): Promise<void> {
    const sanitize = (v: string | number | undefined): string => {
      const s = String(v ?? '');
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const header = ['ID', 'Driver', 'Vehicle', 'Category', 'Severity', 'Triage Status', 'Timestamp', 'Note']
      .map(sanitize)
      .join(',');
    const rows = alerts.map((a) =>
      [a.id, a.driverName, a.vehicle, a.category, a.severity, a.adminTriageStatus, a.timestamp, a.triageNote]
        .map(sanitize)
        .join(','),
    );
    await this.platform.shareTextFile(
      'driveguard-fleet-alerts.csv',
      [header, ...rows].join('\n'),
      'text/csv',
    );
  }

  subscribeLiveFleet(
    onEvent: (event: { type: 'alert_created' | 'trip_updated'; alert?: SafetyAlert; trip?: Trip }) => void,
  ): () => void {
    const session = this.auth.getSession();
    if (!session) return () => {};
    return this.transport.subscribeAdminFleet(session.accessToken, onEvent);
  }

  async getDvrHealth(): Promise<DvrHealth> {
    return this.auth.authenticatedCall((token) => this.transport.getDvrHealth(token));
  }

  async listDvrDevices(): Promise<DvrDevice[]> {
    return this.auth.authenticatedCall((token) => this.transport.listDvrDevices(token));
  }

  async getDvrDevice(deviceId: string): Promise<DvrDevice> {
    return this.auth.authenticatedCall((token) => this.transport.getDvrDevice(token, deviceId));
  }

  async createDvrDevice(payload: DvrDevicePayload): Promise<DvrDevice> {
    return this.auth.authenticatedCall((token) => this.transport.createDvrDevice(token, payload));
  }

  async updateDvrDevice(
    deviceId: string,
    payload: Partial<DvrDevicePayload>,
  ): Promise<DvrDevice> {
    return this.auth.authenticatedCall((token) =>
      this.transport.updateDvrDevice(token, deviceId, payload),
    );
  }

  async deleteDvrDevice(deviceId: string): Promise<void> {
    return this.auth.authenticatedCall((token) => this.transport.deleteDvrDevice(token, deviceId));
  }

  async connectDvrDevice(deviceId: string): Promise<DvrConnectResult> {
    return this.auth.authenticatedCall((token) => this.transport.connectDvrDevice(token, deviceId));
  }

  async disconnectDvrDevice(deviceId: string): Promise<DvrRuntimeStatus> {
    return this.auth.authenticatedCall((token) =>
      this.transport.disconnectDvrDevice(token, deviceId),
    );
  }

  async getDvrDeviceStatus(deviceId: string): Promise<DvrRuntimeStatus> {
    return this.auth.authenticatedCall((token) =>
      this.transport.getDvrDeviceStatus(token, deviceId),
    );
  }

  async stopDvrStream(deviceId: string): Promise<DvrRuntimeStatus> {
    return this.auth.authenticatedCall((token) => this.transport.stopDvrStream(token, deviceId));
  }

  getDvrStreamUrl(deviceId: string, channel: number, stream: DvrStreamType): string | null {
    const session = this.auth.getSession();
    if (!session) return null;
    return this.transport.getDvrStreamUrl(session.accessToken, deviceId, channel, stream);
  }
}
