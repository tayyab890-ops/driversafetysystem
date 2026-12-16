'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { superadminApi } from '@/lib/superadminApi';

type Dash = {
  organizations?: { total: number; fleet: number; personal: number; pro: number; free: number };
  users?: { total: number; admins: number; drivers: number; active: number };
  live?: { activeSessions: number; monitorSockets: number; driverSockets: number; adminSockets: number };
  alertsToday?: { total: number; critical: number; byCategory?: Record<string, number> };
  billing?: { pendingInvoices: number };
  recentCriticalAlerts?: Array<{
    id: string;
    category: string;
    title: string;
    severity: string;
    timestamp?: string | null;
  }>;
};

export default function SuperadminOverviewPage() {
  const [data, setData] = useState<Dash | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = (await superadminApi.getDashboard()) as Dash;
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <div className="sa-page-header">
        <div>
          <h1>Platform Overview</h1>
          <p>Cross-tenant health, live streams, billing queue, and critical incidents.</p>
        </div>
        <button type="button" className="sa-btn" onClick={load} disabled={loading}>
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      {error && <div className="sa-error" style={{ marginBottom: 16 }}>{error}</div>}

      <div className="sa-grid sa-grid-4" style={{ marginBottom: 16 }}>
        <div className="sa-card">
          <h3>Organizations</h3>
          <div className="sa-stat-value">{data?.organizations?.total ?? '—'}</div>
          <div className="sa-stat-label">
            {data?.organizations?.fleet ?? 0} fleet · {data?.organizations?.personal ?? 0} personal
          </div>
        </div>
        <div className="sa-card">
          <h3>Users</h3>
          <div className="sa-stat-value">{data?.users?.total ?? '—'}</div>
          <div className="sa-stat-label">
            {data?.users?.admins ?? 0} admins · {data?.users?.drivers ?? 0} drivers
          </div>
        </div>
        <div className="sa-card">
          <h3>Live Sessions</h3>
          <div className="sa-stat-value">{data?.live?.activeSessions ?? '—'}</div>
          <div className="sa-stat-label">
            {data?.live?.monitorSockets ?? 0} monitor sockets
          </div>
        </div>
        <div className="sa-card">
          <h3>Pending Invoices</h3>
          <div className="sa-stat-value">{data?.billing?.pendingInvoices ?? '—'}</div>
          <div className="sa-stat-label">Awaiting platform verification</div>
        </div>
      </div>

      <div className="sa-grid sa-grid-2">
        <div className="sa-card">
          <h3>Alerts Today</h3>
          <div className="sa-stat-value" style={{ marginBottom: 12 }}>
            {data?.alertsToday?.total ?? 0}
            <span className="sa-muted" style={{ fontSize: '0.9rem', marginLeft: 8 }}>
              ({data?.alertsToday?.critical ?? 0} critical)
            </span>
          </div>
          <div className="sa-grid sa-grid-2">
            {Object.entries(data?.alertsToday?.byCategory || {}).map(([k, v]) => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span className="sa-muted sa-mono">{k}</span>
                <strong>{v}</strong>
              </div>
            ))}
            {!data?.alertsToday?.byCategory && (
              <div className="sa-empty">No category breakdown yet.</div>
            )}
          </div>
        </div>

        <div className="sa-card">
          <h3>Recent Critical</h3>
          <div className="sa-table-wrap" style={{ border: 'none' }}>
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Alert</th>
                  <th>Severity</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {(data?.recentCriticalAlerts || []).map((a) => (
                  <tr key={a.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{a.title}</div>
                      <div className="sa-muted sa-mono">{a.category}</div>
                    </td>
                    <td>
                      <span className={`sa-badge ${a.severity === 'critical' ? 'sa-badge-danger' : 'sa-badge-warn'}`}>
                        {a.severity}
                      </span>
                    </td>
                    <td className="sa-mono sa-muted">
                      {a.timestamp ? new Date(a.timestamp).toLocaleString() : '—'}
                    </td>
                  </tr>
                ))}
                {!data?.recentCriticalAlerts?.length && (
                  <tr>
                    <td colSpan={3} className="sa-empty">No critical alerts.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
