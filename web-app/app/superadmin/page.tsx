'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, HeartPulse, Receipt, RefreshCw } from 'lucide-react';
import { superadminApi } from '@/lib/superadminApi';
import { SaBusyLabel } from './components/SaModal';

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
  generatedAt?: string;
};

type HealthSnap = {
  status?: string;
  smtp?: { configured?: boolean };
};

export default function SuperadminOverviewPage() {
  const [data, setData] = useState<Dash | null>(null);
  const [health, setHealth] = useState<HealthSnap | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [dash, healthRes] = await Promise.all([
        superadminApi.getDashboard() as Promise<Dash>,
        superadminApi.getHealth().catch(() => null),
      ]);
      setData(dash);
      setHealth(healthRes as HealthSnap | null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const pending = data?.billing?.pendingInvoices ?? 0;
  const unhealthy = health?.status && health.status !== 'healthy';
  const smtpOff = health?.smtp && health.smtp.configured === false;

  return (
    <>
      <div className="sa-page-header">
        <div>
          <h1>Platform Overview</h1>
          <p>Cross-tenant status, live sessions, billing queue, and critical incidents.</p>
        </div>
        <button type="button" className="sa-btn" onClick={() => void load()} disabled={loading}>
          <SaBusyLabel
            busy={loading}
            idle={
              <>
                <RefreshCw size={14} aria-hidden />
                Refresh
              </>
            }
            busyText="Loading…"
          />
        </button>
      </div>

      {error ? (
        <div className="sa-error" style={{ marginBottom: 16 }} role="alert">
          {error}
        </div>
      ) : null}

      <div className="sa-attention" aria-label="Needs attention">
        {pending > 0 ? (
          <Link href="/superadmin/billing" className="warn">
            <Receipt size={14} aria-hidden />
            {pending} pending invoice{pending === 1 ? '' : 's'}
          </Link>
        ) : (
          <span className="sa-attention-item">
            <Receipt size={14} aria-hidden />
            No pending invoices
          </span>
        )}
        {unhealthy ? (
          <Link href="/superadmin/health" className="danger">
            <HeartPulse size={14} aria-hidden />
            Platform {String(health?.status)}
          </Link>
        ) : (
          <Link href="/superadmin/health">
            <HeartPulse size={14} aria-hidden />
            Health {health?.status || (loading ? '…' : 'OK')}
          </Link>
        )}
        {smtpOff ? (
          <Link href="/superadmin/health" className="warn">
            <AlertTriangle size={14} aria-hidden />
            SMTP not configured
          </Link>
        ) : null}
        <Link href="/superadmin/audit">
          Recent audit trail
        </Link>
      </div>

      <div className="sa-grid sa-grid-4" style={{ marginBottom: 16 }}>
        <div className="sa-card">
          <h3>Organizations</h3>
          <div className="sa-stat-value">{data?.organizations?.total ?? (loading ? '—' : 0)}</div>
          <div className="sa-stat-label">
            {data?.organizations?.fleet ?? 0} fleet · {data?.organizations?.personal ?? 0} personal
          </div>
        </div>
        <div className="sa-card">
          <h3>Users</h3>
          <div className="sa-stat-value">{data?.users?.total ?? (loading ? '—' : 0)}</div>
          <div className="sa-stat-label">
            {data?.users?.admins ?? 0} admins · {data?.users?.drivers ?? 0} drivers
          </div>
        </div>
        <div className="sa-card">
          <h3>Live Sessions</h3>
          <div className="sa-stat-value">{data?.live?.activeSessions ?? (loading ? '—' : 0)}</div>
          <div className="sa-stat-label">
            {data?.live?.monitorSockets ?? 0} monitor sockets
          </div>
        </div>
        <div className="sa-card">
          <h3>Pending Invoices</h3>
          <div className="sa-stat-value">{data?.billing?.pendingInvoices ?? (loading ? '—' : 0)}</div>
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
            {!loading && !Object.keys(data?.alertsToday?.byCategory || {}).length ? (
              <div className="sa-empty" style={{ gridColumn: '1 / -1', padding: '1rem 0' }}>
                No category breakdown yet.
              </div>
            ) : null}
            {loading && !data ? (
              <div className="sa-loading-inline" style={{ gridColumn: '1 / -1' }}>
                <span className="sa-guard-loader" aria-hidden />
                Loading…
              </div>
            ) : null}
          </div>
        </div>

        <div className="sa-card">
          <h3>Recent Critical</h3>
          <div className="sa-table-wrap" style={{ border: 'none', borderTop: 'none', maxHeight: 320 }}>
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
                      <span
                        className={`sa-badge ${
                          a.severity === 'critical' ? 'sa-badge-danger' : 'sa-badge-warn'
                        }`}
                      >
                        {a.severity === 'critical' ? (
                          <AlertTriangle size={10} aria-hidden />
                        ) : null}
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
                    <td colSpan={3} className="sa-empty">
                      {loading ? 'Loading…' : 'No critical alerts.'}
                    </td>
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
