'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { superadminApi } from '@/lib/superadminApi';

export default function SuperadminHealthPage() {
  const [health, setHealth] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      setHealth(await superadminApi.getHealth());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load health');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const db = (health?.database || {}) as { connected?: boolean; latencyMs?: number };
  const smtp = (health?.smtp || {}) as { configured?: boolean };
  const ws = (health?.websockets || {}) as Record<string, number>;

  return (
    <>
      <div className="sa-page-header">
        <div>
          <h1>System Health</h1>
          <p>Live database latency, SMTP readiness, WebSocket fan-out, and AI weight presence.</p>
        </div>
        <button type="button" className="sa-btn" onClick={load} disabled={loading}>
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      {error && <div className="sa-error" style={{ marginBottom: 12 }}>{error}</div>}

      <div className="sa-grid sa-grid-4" style={{ marginBottom: 16 }}>
        <div className="sa-card">
          <h3>Platform Status</h3>
          <div className="sa-stat-value" style={{ fontSize: '1.2rem' }}>
            <span className={`sa-badge ${health?.status === 'healthy' ? 'sa-badge-ok' : 'sa-badge-danger'}`}>
              {String(health?.status || '—')}
            </span>
          </div>
          <div className="sa-stat-label">env {String(health?.env || '—')} · v{String(health?.version || '—')}</div>
        </div>
        <div className="sa-card">
          <h3>Database</h3>
          <div className="sa-stat-value">{db.latencyMs ?? '—'}<span style={{ fontSize: '0.9rem' }}> ms</span></div>
          <div className="sa-stat-label">{db.connected ? 'Connected' : 'Unreachable'}</div>
        </div>
        <div className="sa-card">
          <h3>SMTP</h3>
          <div className="sa-stat-value" style={{ fontSize: '1.1rem' }}>
            <span className={`sa-badge ${smtp.configured ? 'sa-badge-ok' : 'sa-badge-warn'}`}>
              {smtp.configured ? 'configured' : 'not configured'}
            </span>
          </div>
          <div className="sa-stat-label">Credential email delivery</div>
        </div>
        <div className="sa-card">
          <h3>WebSockets</h3>
          <div className="sa-stat-value">{ws.monitorSockets ?? 0}</div>
          <div className="sa-stat-label">
            {ws.driverSockets ?? 0} driver · {ws.adminSockets ?? 0} admin
          </div>
        </div>
      </div>

      <div className="sa-card">
        <h3>Checked</h3>
        <div className="sa-mono sa-muted">
          {health?.checkedAt ? new Date(String(health.checkedAt)).toLocaleString() : '—'}
          {health?.checkedBy ? ` · by ${String(health.checkedBy)}` : ''}
        </div>
      </div>
    </>
  );
}
