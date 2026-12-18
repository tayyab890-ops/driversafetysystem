import type {
  AdminTriageStatus,
  DriverDashboardData,
  DriverWeeklyReport,
  PaginatedResult,
  SafetyAlert,
  SafetyState,
  TelemetryPoint,
  Trip,
} from '../domain/types';
import type { BackendTransport } from '../seams/backendTransport';
import type { DevicePlatform } from '../seams/devicePlatform';
import type { AuthSession } from './authSession';

export type SqlParam = string | number | null;

/**
 * Local-substitutable internal SQLite driver interface inside SyncQueue.
 * Production uses expo-sqlite; automated tests use Node's built-in in-memory SQLite.
 */
export interface SqlDriver {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlParam[]): Promise<void>;
  getAll<T extends Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  getFirst<T extends Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | null>;
}

export interface SyncState {
  pendingTrips: number;
  pendingAlerts: number;
  pendingOutboxOps: number;
  isFlushing: boolean;
  lastSyncedAt?: string;
  lastError?: string;
}

function makeUuid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export class SyncQueue {
  private initialized = false;
  private flushing = false;
  private lastSyncedAt: string | undefined;
  private lastError: string | undefined;
  private listeners = new Set<(state: SyncState) => void>();

  private readonly db: SqlDriver;
  private readonly transport: BackendTransport;
  private readonly auth: AuthSession;
  private readonly platform: DevicePlatform;

  constructor(
    db: SqlDriver,
    transport: BackendTransport,
    auth: AuthSession,
    platform: DevicePlatform,
  ) {
    this.db = db;
    this.transport = transport;
    this.auth = auth;
    this.platform = platform;
  }

  subscribe(listener: (state: SyncState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private async notify(): Promise<void> {
    const state = await this.getSyncState();
    this.listeners.forEach((fn) => fn(state));
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS trips (
        client_uuid TEXT PRIMARY KEY,
        remote_id TEXT,
        driver_id TEXT NOT NULL,
        driver_name TEXT NOT NULL,
        vehicle TEXT NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT,
        duration_minutes INTEGER NOT NULL DEFAULT 0,
        lifecycle_state TEXT NOT NULL,
        safety_state TEXT NOT NULL,
        safety_score INTEGER NOT NULL DEFAULT 100,
        mileage REAL NOT NULL DEFAULT 0,
        alert_count INTEGER NOT NULL DEFAULT 0,
        critical_alerts INTEGER NOT NULL DEFAULT 0,
        sync_status TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS telemetry_points (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        trip_client_uuid TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        safety_score INTEGER NOT NULL,
        ear REAL NOT NULL,
        yaw REAL NOT NULL,
        pitch REAL NOT NULL,
        face_detected INTEGER NOT NULL,
        mileage_delta REAL NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS safety_alerts (
        client_uuid TEXT PRIMARY KEY,
        remote_id TEXT,
        trip_client_uuid TEXT NOT NULL,
        driver_id TEXT NOT NULL,
        driver_name TEXT NOT NULL,
        vehicle TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        category TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        severity TEXT NOT NULL,
        confidence REAL NOT NULL,
        driver_acknowledged_at TEXT,
        admin_triage_status TEXT NOT NULL DEFAULT 'pending',
        triage_note TEXT,
        metadata_json TEXT,
        sync_status TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS outbox_ops (
        id TEXT PRIMARY KEY,
        op_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
    this.initialized = true;
  }

  async startTrip(input: { vehicle?: string; remoteId?: string } = {}): Promise<Trip> {
    await this.init();
    const session = this.auth.getSession();
    if (!session) throw new Error('Must be signed in to start a Trip.');

    const clientUuid = makeUuid('trip');
    const canonicalId = input.remoteId?.trim() || `LOCAL-${clientUuid}`;
    const trip: Trip = {
      id: canonicalId,
      clientUuid,
      driverId: session.account.id,
      driverName: session.account.name,
      vehicle: input.vehicle?.trim() || session.account.vehicleId || 'Primary Vehicle',
      startTime: new Date().toISOString(),
      durationMinutes: 0,
      lifecycleState: 'active',
      safetyState: 'normal',
      safetyScore: 100,
      mileage: 0,
      alertCount: 0,
      criticalAlerts: 0,
      syncStatus: 'pending',
    };

    await this.db.run(
      `INSERT INTO trips (
        client_uuid, remote_id, driver_id, driver_name, vehicle, start_time,
        duration_minutes, lifecycle_state, safety_state, safety_score, mileage,
        alert_count, critical_alerts, sync_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        trip.clientUuid,
        trip.id,
        trip.driverId,
        trip.driverName,
        trip.vehicle,
        trip.startTime,
        trip.durationMinutes,
        trip.lifecycleState,
        trip.safetyState,
        trip.safetyScore,
        trip.mileage,
        trip.alertCount,
        trip.criticalAlerts,
        trip.syncStatus,
      ],
    );

    await this.notify();
    return trip;
  }

  async pauseTrip(clientUuid: string): Promise<void> {
    await this.init();
    await this.db.run(
      `UPDATE trips SET lifecycle_state = 'paused', sync_status = 'pending' WHERE client_uuid = ? AND lifecycle_state != 'completed'`,
      [clientUuid],
    );
  }

  async resumeTrip(clientUuid: string): Promise<void> {
    await this.init();
    await this.db.run(
      `UPDATE trips SET lifecycle_state = 'active', sync_status = 'pending' WHERE client_uuid = ? AND lifecycle_state != 'completed'`,
      [clientUuid],
    );
  }

  async recordTelemetry(
    clientUuid: string,
    point: Omit<TelemetryPoint, 'tripClientUuid'>,
    safetyState: SafetyState,
  ): Promise<void> {
    await this.init();
    await this.db.run(
      `INSERT INTO telemetry_points (
        trip_client_uuid, timestamp, safety_score, ear, yaw, pitch, face_detected, mileage_delta
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        clientUuid,
        point.timestamp,
        point.safetyScore,
        point.ear,
        point.yaw,
        point.pitch,
        point.faceDetected ? 1 : 0,
        point.mileageDelta,
      ],
    );

    await this.db.run(
      `UPDATE trips
       SET safety_score = ?, safety_state = ?, mileage = ROUND(mileage + ?, 2), sync_status = 'pending'
       WHERE client_uuid = ?`,
      [point.safetyScore, safetyState, point.mileageDelta, clientUuid],
    );
  }

  async recordAlert(
    clientUuid: string,
    input: {
      category: SafetyAlert['category'];
      title: string;
      description: string;
      severity: SafetyAlert['severity'];
      confidence: number;
      metadata?: SafetyAlert['metadata'];
      alreadyPersistedOnServer?: boolean;
    },
  ): Promise<SafetyAlert> {
    await this.init();
    const trip = await this.getTripByClientUuid(clientUuid);
    const session = this.auth.getSession();
    const alertUuid = makeUuid('alt');
    const nowIso = new Date().toISOString();

    const alert: SafetyAlert = {
      id: `LOCAL-${alertUuid}`,
      clientUuid: alertUuid,
      tripId: trip?.id ?? clientUuid,
      driverId: trip?.driverId ?? session?.account.id ?? 'unknown',
      driverName: trip?.driverName ?? session?.account.name ?? 'Driver',
      vehicle: trip?.vehicle ?? session?.account.vehicleId ?? 'Vehicle',
      timestamp: nowIso,
      category: input.category,
      title: input.title,
      description: input.description,
      severity: input.severity,
      confidence: input.confidence,
      adminTriageStatus: 'pending',
      syncStatus: input.alreadyPersistedOnServer ? 'synced' : 'pending',
      metadata: input.metadata,
    };

    await this.db.run(
      `INSERT INTO safety_alerts (
        client_uuid, remote_id, trip_client_uuid, driver_id, driver_name, vehicle,
        timestamp, category, title, description, severity, confidence,
        admin_triage_status, metadata_json, sync_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        alert.clientUuid,
        alert.id,
        clientUuid,
        alert.driverId,
        alert.driverName,
        alert.vehicle,
        alert.timestamp,
        alert.category,
        alert.title,
        alert.description,
        alert.severity,
        alert.confidence,
        alert.adminTriageStatus,
        alert.metadata ? JSON.stringify(alert.metadata) : null,
        alert.syncStatus,
      ],
    );

    const criticalInc = input.severity === 'critical' ? 1 : 0;
    const nextSafetyState: SafetyState =
      input.severity === 'critical' ? 'critical' : input.severity === 'high' ? 'warning' : 'caution';
    const scorePenalty =
      input.severity === 'critical' ? 22 : input.severity === 'high' ? 14 : input.severity === 'medium' ? 8 : 4;
    const currentScore = trip?.safetyScore ?? 100;
    const nextScore = Math.max(35, currentScore - scorePenalty);

    await this.db.run(
      `UPDATE trips
       SET alert_count = alert_count + 1,
           critical_alerts = critical_alerts + ?,
           safety_score = CASE
             WHEN lifecycle_state = 'completed' THEN safety_score
             ELSE MIN(safety_score, ?)
           END,
           safety_state = CASE WHEN lifecycle_state = 'completed' THEN safety_state ELSE ? END,
           sync_status = 'pending'
       WHERE client_uuid = ?`,
      [criticalInc, nextScore, nextSafetyState, clientUuid],
    );

    await this.notify();
    return alert;
  }

  async updateTripScore(clientUuid: string, safetyScore: number, safetyState: SafetyState): Promise<void> {
    await this.init();
    const clamped = Math.max(35, Math.min(100, Math.round(safetyScore)));
    await this.db.run(
      `UPDATE trips
       SET safety_score = MIN(safety_score, ?),
           safety_state = CASE WHEN lifecycle_state = 'completed' THEN safety_state ELSE ? END,
           sync_status = 'pending'
       WHERE client_uuid = ? AND lifecycle_state != 'completed'`,
      [clamped, safetyState, clientUuid],
    );
  }

  /**
   * Completes a Trip locally regardless of safetyState (active, paused, warning, or critical)
   * and triggers opportunistic background sync.
   */
  async endTrip(clientUuid: string, finalScore?: number): Promise<Trip> {
    await this.init();
    const existing = await this.getTripByClientUuid(clientUuid);
    if (!existing) throw new Error(`Trip not found: ${clientUuid}`);

    const endIso = new Date().toISOString();
    const elapsedMin = Math.max(
      1,
      Math.round((Date.parse(endIso) - Date.parse(existing.startTime)) / 60_000),
    );

    let score = finalScore ?? existing.safetyScore;
    // Never leave a trip at a perfect 100 when alerts fired during the drive
    if ((finalScore == null || Number.isNaN(finalScore)) && existing.alertCount > 0) {
      const penalty =
        existing.criticalAlerts * 22 +
        Math.max(0, existing.alertCount - existing.criticalAlerts) * 10;
      score = Math.min(existing.safetyScore, Math.max(35, 100 - penalty));
    } else if (finalScore != null && !Number.isNaN(finalScore)) {
      score = Math.min(existing.safetyScore, Math.max(35, Math.round(finalScore)));
    }

    await this.db.run(
      `UPDATE trips
       SET lifecycle_state = 'completed',
           end_time = ?,
           duration_minutes = ?,
           safety_score = ?,
           sync_status = 'pending'
       WHERE client_uuid = ?`,
      [endIso, elapsedMin, score, clientUuid],
    );

    const updated = await this.getTripByClientUuid(clientUuid);
    if (!updated) throw new Error('Failed to load updated trip.');
    await this.notify();

    if (await this.platform.isOnline()) {
      await this.flushNow().catch(() => {});
    }

    return (await this.getTripByClientUuid(clientUuid)) ?? updated;
  }

  async acknowledgeAlert(alertIdOrClientUuid: string): Promise<void> {
    await this.init();
    const nowIso = new Date().toISOString();
    await this.db.run(
      `UPDATE safety_alerts SET driver_acknowledged_at = ?, sync_status = 'pending'
       WHERE client_uuid = ? OR remote_id = ?`,
      [nowIso, alertIdOrClientUuid, alertIdOrClientUuid],
    );

    const online = await this.platform.isOnline();
    if (online && !alertIdOrClientUuid.startsWith('LOCAL-')) {
      try {
        await this.auth.authenticatedCall((token) =>
          this.transport.acknowledgeAlert(token, alertIdOrClientUuid),
        );
        await this.db.run(
          `UPDATE safety_alerts SET sync_status = 'synced' WHERE client_uuid = ? OR remote_id = ?`,
          [alertIdOrClientUuid, alertIdOrClientUuid],
        );
        await this.notify();
        return;
      } catch {
        // Queue in outbox on transient failure
      }
    }

    await this.db.run(
      `INSERT OR REPLACE INTO outbox_ops (id, op_type, target_id, payload_json, created_at)
       VALUES (?, 'acknowledge_alert', ?, ?, ?)`,
      [makeUuid('op'), alertIdOrClientUuid, JSON.stringify({ acknowledgedAt: nowIso }), nowIso],
    );
    await this.notify();
  }

  async triageAlert(
    alertId: string,
    status: Exclude<AdminTriageStatus, 'pending'>,
    note?: string,
  ): Promise<SafetyAlert> {
    await this.init();
    const updated = await this.auth.authenticatedCall((token) =>
      this.transport.triageAlert(token, alertId, status, note),
    );
    await this.db.run(
      `UPDATE safety_alerts SET admin_triage_status = ?, triage_note = ? WHERE remote_id = ? OR client_uuid = ?`,
      [status, note ?? null, alertId, alertId],
    );
    return updated;
  }

  async getTripByClientUuid(clientUuid: string): Promise<Trip | null> {
    await this.init();
    const row = await this.db.getFirst<Record<string, unknown>>(
      `SELECT * FROM trips WHERE client_uuid = ? OR remote_id = ?`,
      [clientUuid, clientUuid],
    );
    return row ? this.mapTripRow(row) : null;
  }

  async getAlertsForTrip(tripIdOrClientUuid: string): Promise<SafetyAlert[]> {
    await this.init();
    const localRows = await this.db.getAll<Record<string, unknown>>(
      `SELECT * FROM safety_alerts WHERE trip_client_uuid = ? ORDER BY timestamp DESC`,
      [tripIdOrClientUuid],
    );
    if (localRows.length > 0) {
      return localRows.map((r) => this.mapAlertRow(r));
    }
    if (await this.platform.isOnline()) {
      try {
        const res = await this.auth.authenticatedCall((token) =>
          this.transport.getDriverAlerts(token, { page: 1, limit: 50 }),
        );
        return res.items.filter((a) => a.tripId === tripIdOrClientUuid);
      } catch {
        return [];
      }
    }
    return [];
  }

  async getDashboardData(): Promise<DriverDashboardData> {
    await this.init();
    const localTrips = (
      await this.db.getAll<Record<string, unknown>>(`SELECT * FROM trips ORDER BY start_time DESC`)
    ).map((r) => this.mapTripRow(r));
    const localAlerts = (
      await this.db.getAll<Record<string, unknown>>(`SELECT * FROM safety_alerts ORDER BY timestamp DESC`)
    ).map((r) => this.mapAlertRow(r));

    if (await this.platform.isOnline()) {
      try {
        const remote = await this.auth.authenticatedCall((token) =>
          this.transport.getDriverDashboard(token),
        );
        const pendingLocal = localTrips.filter((t) => t.syncStatus === 'pending');
        if (pendingLocal.length === 0) return remote;
        return {
          ...remote,
          hasTrips: true,
          totalTripsToday: remote.totalTripsToday + pendingLocal.length,
          lastTrip: pendingLocal[0] ?? remote.lastTrip,
          recentAlerts: [...localAlerts.filter((a) => a.syncStatus === 'pending'), ...remote.recentAlerts].slice(0, 3),
        };
      } catch {
        // Fall through to local SQLite summary
      }
    }

    const avgScore =
      localTrips.length > 0
        ? Math.round(localTrips.reduce((s, t) => s + t.safetyScore, 0) / localTrips.length)
        : 100;
    return {
      safetyScore: avgScore,
      hasTrips: localTrips.length > 0,
      totalTripsToday: localTrips.length,
      driveMinutesToday: localTrips.reduce((s, t) => s + t.durationMinutes, 0),
      milesToday: Number(localTrips.reduce((s, t) => s + t.mileage, 0).toFixed(1)),
      alertsToday: localAlerts.length,
      lastTrip: localTrips[0] ?? null,
      recentAlerts: localAlerts.slice(0, 3),
      weeklyScoreTrend: [],
    };
  }

  async listTrips(page = 1, limit = 15): Promise<PaginatedResult<Trip>> {
    await this.init();
    const localPending = (
      await this.db.getAll<Record<string, unknown>>(
        `SELECT * FROM trips WHERE sync_status = 'pending' ORDER BY start_time DESC`,
      )
    ).map((r) => this.mapTripRow(r));

    if (await this.platform.isOnline()) {
      try {
        const remote = await this.auth.authenticatedCall((token) =>
          this.transport.getDriverTrips(token, page, limit),
        );
        if (page === 1 && localPending.length > 0) {
          const remoteIds = new Set(remote.items.map((t) => t.clientUuid));
          const uniqueLocal = localPending.filter((t) => !remoteIds.has(t.clientUuid));
          return {
            ...remote,
            items: [...uniqueLocal, ...remote.items],
            total: remote.total + uniqueLocal.length,
          };
        }
        return remote;
      } catch {
        // Fallback to local SQLite
      }
    }

    const allLocal = (
      await this.db.getAll<Record<string, unknown>>(`SELECT * FROM trips ORDER BY start_time DESC`)
    ).map((r) => this.mapTripRow(r));
    const start = (page - 1) * limit;
    return {
      items: allLocal.slice(start, start + limit),
      total: allLocal.length,
      page,
      pages: Math.max(1, Math.ceil(allLocal.length / limit)),
    };
  }

  async listAlerts(params: {
    page?: number;
    limit?: number;
    category?: string;
    severity?: string;
  } = {}): Promise<PaginatedResult<SafetyAlert>> {
    await this.init();
    const page = params.page ?? 1;
    const limit = params.limit ?? 20;

    if (await this.platform.isOnline()) {
      try {
        const remote = await this.auth.authenticatedCall((token) =>
          this.transport.getDriverAlerts(token, {
            page,
            limit,
            category: params.category,
            severity: params.severity,
          }),
        );
        const localPending = (
          await this.db.getAll<Record<string, unknown>>(
            `SELECT * FROM safety_alerts WHERE sync_status = 'pending' ORDER BY timestamp DESC`,
          )
        ).map((r) => this.mapAlertRow(r));

        if (page === 1 && localPending.length > 0) {
          const existing = new Set(remote.items.map((a) => a.clientUuid));
          const merged = [
            ...localPending.filter(
              (a) =>
                !existing.has(a.clientUuid) &&
                (!params.category || params.category === 'all' || a.category === params.category) &&
                (!params.severity || params.severity === 'all' || a.severity === params.severity),
            ),
            ...remote.items,
          ];
          return { ...remote, items: merged, total: remote.total + (merged.length - remote.items.length) };
        }
        return remote;
      } catch {
        // Fallback to local
      }
    }

    const localAll = (
      await this.db.getAll<Record<string, unknown>>(`SELECT * FROM safety_alerts ORDER BY timestamp DESC`)
    )
      .map((r) => this.mapAlertRow(r))
      .filter((a) => !params.category || params.category === 'all' || a.category === params.category)
      .filter((a) => !params.severity || params.severity === 'all' || a.severity === params.severity);

    const start = (page - 1) * limit;
    return {
      items: localAll.slice(start, start + limit),
      total: localAll.length,
      page,
      pages: Math.max(1, Math.ceil(localAll.length / limit)),
    };
  }

  async getWeeklyReport(): Promise<DriverWeeklyReport> {
    if (await this.platform.isOnline()) {
      return this.auth.authenticatedCall((token) => this.transport.getDriverWeeklyReport(token));
    }
    const localTrips = await this.listTrips(1, 50);
    const localAlerts = await this.listAlerts({ page: 1, limit: 100 });
    const totalHours = Number(
      (localTrips.items.reduce((s, t) => s + t.durationMinutes, 0) / 60).toFixed(1),
    );
    const totalMiles = Number(localTrips.items.reduce((s, t) => s + t.mileage, 0).toFixed(1));
    const avg =
      localTrips.items.length > 0
        ? Math.round(localTrips.items.reduce((s, t) => s + t.safetyScore, 0) / localTrips.items.length)
        : 0;
    return {
      hasData: localTrips.items.length > 0,
      totalTrips: localTrips.items.length,
      totalHoursMonitored: totalHours,
      totalMiles,
      weeklySafetyAverage: avg,
      fatigueIncidentRatio: totalMiles > 0 ? Number((localAlerts.items.length / (totalMiles / 100)).toFixed(2)) : 0,
      avgEar: 0.27,
      forwardFocusPct: localAlerts.items.length === 0 ? 100 : 88,
      drowsinessCount: localAlerts.items.filter((a) => a.category === 'drowsiness').length,
      distractionCount: localAlerts.items.filter((a) => a.category === 'distraction').length,
      faceAbsentCount: localAlerts.items.filter((a) => a.category === 'face_absent').length,
      dailyScores: [],
      hourlyAlerts: [],
    };
  }

  async flushNow(): Promise<{ syncedTrips: number; syncedOps: number }> {
    await this.init();
    if (this.flushing) return { syncedTrips: 0, syncedOps: 0 };
    if (!(await this.platform.isOnline()) || !this.auth.getSession()) {
      return { syncedTrips: 0, syncedOps: 0 };
    }

    this.flushing = true;
    this.lastError = undefined;
    await this.notify();

    let syncedTrips = 0;
    let syncedOps = 0;

    try {
      const pendingTripRows = await this.db.getAll<Record<string, unknown>>(
        `SELECT * FROM trips WHERE sync_status = 'pending' ORDER BY start_time ASC`,
      );

      for (const row of pendingTripRows) {
        const trip = this.mapTripRow(row);
        const telemetryRows = await this.db.getAll<Record<string, unknown>>(
          `SELECT * FROM telemetry_points WHERE trip_client_uuid = ? ORDER BY id ASC`,
          [trip.clientUuid],
        );
        const alertRows = await this.db.getAll<Record<string, unknown>>(
          `SELECT * FROM safety_alerts WHERE trip_client_uuid = ? AND sync_status = 'pending' ORDER BY timestamp ASC`,
          [trip.clientUuid],
        );

        const syncedTrip = await this.auth.authenticatedCall((token) =>
          this.transport.syncTripBatch(token, {
            trip,
            telemetry: telemetryRows.map((t) => ({
              tripClientUuid: String(t.trip_client_uuid),
              timestamp: String(t.timestamp),
              safetyScore: Number(t.safety_score),
              ear: Number(t.ear),
              yaw: Number(t.yaw),
              pitch: Number(t.pitch),
              faceDetected: Boolean(t.face_detected),
              mileageDelta: Number(t.mileage_delta ?? 0),
            })),
            alerts: alertRows.map((a) => this.mapAlertRow(a)),
          }),
        );

        await this.db.run(
          `UPDATE trips SET remote_id = ?, sync_status = 'synced' WHERE client_uuid = ?`,
          [syncedTrip.id, trip.clientUuid],
        );
        await this.db.run(
          `UPDATE safety_alerts SET sync_status = 'synced' WHERE trip_client_uuid = ?`,
          [trip.clientUuid],
        );
        syncedTrips += 1;
      }

      const ops = await this.db.getAll<Record<string, unknown>>(
        `SELECT * FROM outbox_ops ORDER BY created_at ASC`,
      );
      for (const op of ops) {
        if (op.op_type === 'acknowledge_alert') {
          const targetId = String(op.target_id);
          await this.auth
            .authenticatedCall((token) => this.transport.acknowledgeAlert(token, targetId))
            .catch(() => {});
          await this.db.run(`DELETE FROM outbox_ops WHERE id = ?`, [String(op.id)]);
          syncedOps += 1;
        }
      }

      this.lastSyncedAt = new Date().toISOString();
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Sync failed.';
      throw err;
    } finally {
      this.flushing = false;
      await this.notify();
    }

    return { syncedTrips, syncedOps };
  }

  async getSyncState(): Promise<SyncState> {
    await this.init();
    const tripRow = await this.db.getFirst<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM trips WHERE sync_status = 'pending'`,
    );
    const alertRow = await this.db.getFirst<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM safety_alerts WHERE sync_status = 'pending'`,
    );
    const opRow = await this.db.getFirst<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM outbox_ops`);
    return {
      pendingTrips: Number(tripRow?.cnt ?? 0),
      pendingAlerts: Number(alertRow?.cnt ?? 0),
      pendingOutboxOps: Number(opRow?.cnt ?? 0),
      isFlushing: this.flushing,
      lastSyncedAt: this.lastSyncedAt,
      lastError: this.lastError,
    };
  }

  private mapTripRow(row: Record<string, unknown>): Trip {
    return {
      id: String(row.remote_id ?? row.client_uuid),
      clientUuid: String(row.client_uuid),
      driverId: String(row.driver_id),
      driverName: String(row.driver_name),
      vehicle: String(row.vehicle),
      startTime: String(row.start_time),
      endTime: row.end_time ? String(row.end_time) : undefined,
      durationMinutes: Number(row.duration_minutes ?? 0),
      lifecycleState: String(row.lifecycle_state) as Trip['lifecycleState'],
      safetyState: String(row.safety_state) as Trip['safetyState'],
      safetyScore: Number(row.safety_score ?? 100),
      mileage: Number(row.mileage ?? 0),
      alertCount: Number(row.alert_count ?? 0),
      criticalAlerts: Number(row.critical_alerts ?? 0),
      syncStatus: String(row.sync_status) as Trip['syncStatus'],
    };
  }

  private mapAlertRow(row: Record<string, unknown>): SafetyAlert {
    return {
      id: String(row.remote_id ?? row.client_uuid),
      clientUuid: String(row.client_uuid),
      tripId: String(row.trip_client_uuid),
      driverId: String(row.driver_id),
      driverName: String(row.driver_name),
      vehicle: String(row.vehicle),
      timestamp: String(row.timestamp),
      category: String(row.category) as SafetyAlert['category'],
      title: String(row.title),
      description: String(row.description),
      severity: String(row.severity) as SafetyAlert['severity'],
      confidence: Number(row.confidence ?? 0.9),
      driverAcknowledgedAt: row.driver_acknowledged_at ? String(row.driver_acknowledged_at) : undefined,
      adminTriageStatus: String(row.admin_triage_status ?? 'pending') as SafetyAlert['adminTriageStatus'],
      triageNote: row.triage_note ? String(row.triage_note) : undefined,
      syncStatus: String(row.sync_status) as SafetyAlert['syncStatus'],
      metadata: row.metadata_json ? JSON.parse(String(row.metadata_json)) : undefined,
    };
  }
}
