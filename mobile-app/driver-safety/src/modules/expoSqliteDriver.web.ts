import type { SqlDriver, SqlParam } from './syncQueue';

type Row = Record<string, unknown>;

/**
 * Web & SSR SqlDriver fallback avoiding expo-sqlite's wa-sqlite.wasm worker bundling issue
 * while preserving full SyncQueue behavior in browser preview and Node SSR.
 */
export class ExpoSqliteDriver implements SqlDriver {
  private tables: Record<'trips' | 'telemetry_points' | 'safety_alerts' | 'outbox_ops', Row[]> = {
    trips: [],
    telemetry_points: [],
    safety_alerts: [],
    outbox_ops: [],
  };
  private autoId = 0;

  public readonly dbName: string;

  constructor(dbName = 'driveguard_sync.db') {
    this.dbName = dbName;
  }

  async exec(_sql: string): Promise<void> {
    // Schema ensured in-memory
  }

  async run(sql: string, params: SqlParam[] = []): Promise<void> {
    const norm = sql.replace(/\s+/g, ' ').trim();

    if (norm.startsWith('INSERT INTO trips')) {
      this.tables.trips.push({
        client_uuid: params[0],
        remote_id: params[1],
        driver_id: params[2],
        driver_name: params[3],
        vehicle: params[4],
        start_time: params[5],
        end_time: null,
        duration_minutes: params[6],
        lifecycle_state: params[7],
        safety_state: params[8],
        safety_score: params[9],
        mileage: params[10],
        alert_count: params[11],
        critical_alerts: params[12],
        sync_status: params[13],
      });
      return;
    }

    if (norm.startsWith("UPDATE trips SET lifecycle_state = 'paused'")) {
      this.updateWhere('trips', (r) => r.client_uuid === params[0] && r.lifecycle_state !== 'completed', {
        lifecycle_state: 'paused',
        sync_status: 'pending',
      });
      return;
    }

    if (norm.startsWith("UPDATE trips SET lifecycle_state = 'active'")) {
      this.updateWhere('trips', (r) => r.client_uuid === params[0] && r.lifecycle_state !== 'completed', {
        lifecycle_state: 'active',
        sync_status: 'pending',
      });
      return;
    }

    if (norm.startsWith('INSERT INTO telemetry_points')) {
      this.autoId += 1;
      this.tables.telemetry_points.push({
        id: this.autoId,
        trip_client_uuid: params[0],
        timestamp: params[1],
        safety_score: params[2],
        ear: params[3],
        yaw: params[4],
        pitch: params[5],
        face_detected: params[6],
        mileage_delta: params[7],
      });
      return;
    }

    if (norm.includes('mileage = ROUND(mileage + ?')) {
      for (const r of this.tables.trips) {
        if (r.client_uuid === params[3]) {
          r.safety_score = params[0];
          r.safety_state = params[1];
          r.mileage = Number((Number(r.mileage ?? 0) + Number(params[2] ?? 0)).toFixed(2));
          r.sync_status = 'pending';
        }
      }
      return;
    }

    if (norm.startsWith('INSERT INTO safety_alerts')) {
      this.tables.safety_alerts.push({
        client_uuid: params[0],
        remote_id: params[1],
        trip_client_uuid: params[2],
        driver_id: params[3],
        driver_name: params[4],
        vehicle: params[5],
        timestamp: params[6],
        category: params[7],
        title: params[8],
        description: params[9],
        severity: params[10],
        confidence: params[11],
        driver_acknowledged_at: null,
        admin_triage_status: params[12],
        triage_note: null,
        metadata_json: params[13],
        sync_status: params[14],
      });
      return;
    }

    if (norm.includes('SET alert_count = alert_count + 1')) {
      for (const r of this.tables.trips) {
        if (r.client_uuid === params[2]) {
          r.alert_count = Number(r.alert_count ?? 0) + 1;
          r.critical_alerts = Number(r.critical_alerts ?? 0) + Number(params[0] ?? 0);
          if (r.lifecycle_state !== 'completed') {
            r.safety_state = params[1];
          }
          r.sync_status = 'pending';
        }
      }
      return;
    }

    if (norm.includes("SET lifecycle_state = 'completed'")) {
      this.updateWhere('trips', (r) => r.client_uuid === params[3], {
        lifecycle_state: 'completed',
        end_time: params[0],
        duration_minutes: params[1],
        safety_score: params[2],
        sync_status: 'pending',
      });
      return;
    }

    if (norm.startsWith('UPDATE trips SET remote_id = ?')) {
      this.updateWhere('trips', (r) => r.client_uuid === params[1], {
        remote_id: params[0],
        sync_status: 'synced',
      });
      return;
    }

    if (norm.startsWith('UPDATE safety_alerts SET driver_acknowledged_at = ?')) {
      this.updateWhere(
        'safety_alerts',
        (r) => r.client_uuid === params[1] || r.remote_id === params[2],
        { driver_acknowledged_at: params[0], sync_status: 'pending' },
      );
      return;
    }

    if (norm.startsWith("UPDATE safety_alerts SET sync_status = 'synced' WHERE client_uuid = ?")) {
      this.updateWhere(
        'safety_alerts',
        (r) => r.client_uuid === params[0] || r.remote_id === params[1],
        { sync_status: 'synced' },
      );
      return;
    }

    if (norm.startsWith("UPDATE safety_alerts SET sync_status = 'synced' WHERE trip_client_uuid = ?")) {
      this.updateWhere('safety_alerts', (r) => r.trip_client_uuid === params[0], {
        sync_status: 'synced',
      });
      return;
    }

    if (norm.startsWith('UPDATE safety_alerts SET admin_triage_status = ?')) {
      this.updateWhere(
        'safety_alerts',
        (r) => r.remote_id === params[2] || r.client_uuid === params[3],
        { admin_triage_status: params[0], triage_note: params[1] },
      );
      return;
    }

    if (norm.startsWith('INSERT OR REPLACE INTO outbox_ops')) {
      this.tables.outbox_ops = this.tables.outbox_ops.filter((r) => r.id !== params[0]);
      this.tables.outbox_ops.push({
        id: params[0],
        op_type: 'acknowledge_alert',
        target_id: params[1],
        payload_json: params[2],
        created_at: params[3],
      });
      return;
    }

    if (norm.startsWith('DELETE FROM outbox_ops WHERE id = ?')) {
      this.tables.outbox_ops = this.tables.outbox_ops.filter((r) => r.id !== params[0]);
    }
  }

  async getAll<T extends Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const norm = sql.replace(/\s+/g, ' ').trim();

    if (norm.startsWith('SELECT * FROM trips')) {
      let rows = [...this.tables.trips];
      if (norm.includes("sync_status = 'pending'")) {
        rows = rows.filter((r) => r.sync_status === 'pending');
      }
      rows.sort((a, b) =>
        norm.includes('ASC')
          ? String(a.start_time).localeCompare(String(b.start_time))
          : String(b.start_time).localeCompare(String(a.start_time)),
      );
      return rows as T[];
    }

    if (norm.startsWith('SELECT * FROM safety_alerts')) {
      let rows = [...this.tables.safety_alerts];
      if (norm.includes('WHERE trip_client_uuid = ?')) {
        rows = rows.filter((r) => r.trip_client_uuid === params[0]);
      } else if (norm.includes("WHERE sync_status = 'pending'")) {
        rows = rows.filter((r) => r.sync_status === 'pending');
      }
      rows.sort((a, b) =>
        norm.includes('ASC')
          ? String(a.timestamp).localeCompare(String(b.timestamp))
          : String(b.timestamp).localeCompare(String(a.timestamp)),
      );
      return rows as T[];
    }

    if (norm.startsWith('SELECT * FROM telemetry_points')) {
      return this.tables.telemetry_points
        .filter((r) => r.trip_client_uuid === params[0])
        .sort((a, b) => Number(a.id) - Number(b.id)) as T[];
    }

    if (norm.startsWith('SELECT * FROM outbox_ops')) {
      return [...this.tables.outbox_ops].sort((a, b) =>
        String(a.created_at).localeCompare(String(b.created_at)),
      ) as T[];
    }

    return [];
  }

  async getFirst<T extends Record<string, unknown>>(
    sql: string,
    params: SqlParam[] = [],
  ): Promise<T | null> {
    const norm = sql.replace(/\s+/g, ' ').trim();

    if (norm.startsWith('SELECT * FROM trips WHERE client_uuid = ? OR remote_id = ?')) {
      const found = this.tables.trips.find(
        (r) => r.client_uuid === params[0] || r.remote_id === params[1],
      );
      return (found as T | undefined) ?? null;
    }

    if (norm === "SELECT COUNT(*) AS cnt FROM trips WHERE sync_status = 'pending'") {
      return { cnt: this.tables.trips.filter((r) => r.sync_status === 'pending').length } as unknown as T;
    }

    if (norm === "SELECT COUNT(*) AS cnt FROM safety_alerts WHERE sync_status = 'pending'") {
      return {
        cnt: this.tables.safety_alerts.filter((r) => r.sync_status === 'pending').length,
      } as unknown as T;
    }

    if (norm === 'SELECT COUNT(*) AS cnt FROM outbox_ops') {
      return { cnt: this.tables.outbox_ops.length } as unknown as T;
    }

    return null;
  }

  private updateWhere(
    table: keyof typeof this.tables,
    predicate: (row: Row) => boolean,
    patch: Partial<Row>,
  ): void {
    for (const row of this.tables[table]) {
      if (predicate(row)) {
        Object.assign(row, patch);
      }
    }
  }
}
