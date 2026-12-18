'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import { superadminApi } from '@/lib/superadminApi';
import { SaBusyLabel } from '../components/SaModal';

type RuntimeModule = {
  available?: boolean;
  label?: string;
  note?: string;
  modelFiles?: string[];
};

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
    void load();
  }, [load]);

  const db = (health?.database || {}) as { connected?: boolean; latencyMs?: number };
  const smtp = (health?.smtp || {}) as { configured?: boolean };
  const ws = (health?.websockets || {}) as Record<string, number>;
  const runtime = (health?.runtime || {}) as {
    modules?: Record<string, RuntimeModule>;
    modelFiles?: string[];
    pretrainedDir?: string;
  };
  const status = String(health?.status || '—');
  const healthy = status === 'healthy';

  return (
    <>
      <div className="sa-page-header">
        <div>
          <h1>System Health</h1>
          <p>Database latency, SMTP readiness, WebSocket fan-out, and AI weight presence.</p>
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
        <div className="sa-error" style={{ marginBottom: 12 }} role="alert">
          {error}
        </div>
      ) : null}

      <div className="sa-grid sa-grid-4" style={{ marginBottom: 16 }}>
        <div className="sa-card">
          <h3>Platform Status</h3>
          <div className="sa-stat-value" style={{ fontSize: '1.05rem' }}>
            <span className={`sa-badge ${healthy ? 'sa-badge-ok' : 'sa-badge-danger'}`}>
              {healthy ? <CheckCircle2 size={11} aria-hidden /> : <AlertTriangle size={11} aria-hidden />}
              {status}
            </span>
          </div>
          <div className="sa-stat-label">
            env {String(health?.env || '—')} · v{String(health?.version || '—')}
          </div>
        </div>
        <div className="sa-card">
          <h3>Database</h3>
          <div className="sa-stat-value">
            {db.latencyMs ?? (loading ? '—' : '—')}
            <span style={{ fontSize: '0.9rem' }}> ms</span>
          </div>
          <div className="sa-stat-label">
            <span className={`sa-badge ${db.connected ? 'sa-badge-ok' : 'sa-badge-danger'}`}>
              {db.connected ? (
                <>
                  <CheckCircle2 size={11} aria-hidden /> connected
                </>
              ) : (
                <>
                  <AlertTriangle size={11} aria-hidden /> unreachable
                </>
              )}
            </span>
          </div>
        </div>
        <div className="sa-card">
          <h3>SMTP</h3>
          <div className="sa-stat-value" style={{ fontSize: '1.05rem' }}>
            <span className={`sa-badge ${smtp.configured ? 'sa-badge-ok' : 'sa-badge-warn'}`}>
              {smtp.configured ? (
                <>
                  <CheckCircle2 size={11} aria-hidden /> configured
                </>
              ) : (
                <>
                  <AlertTriangle size={11} aria-hidden /> not configured
                </>
              )}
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

      <div className="sa-grid sa-grid-2" style={{ marginBottom: 16 }}>
        <div className="sa-card">
          <h3>AI runtime modules</h3>
          {Object.entries(runtime.modules || {}).map(([key, mod]) => (
            <div className="sa-switch-row" key={key}>
              <div>
                <div style={{ fontWeight: 600 }}>{mod.label || key}</div>
                {mod.note ? <div className="sa-muted">{mod.note}</div> : null}
                {Array.isArray(mod.modelFiles) && mod.modelFiles.length > 0 ? (
                  <div className="sa-muted sa-mono" style={{ marginTop: 4 }}>
                    {mod.modelFiles.join(', ')}
                  </div>
                ) : null}
              </div>
              <span className={`sa-badge ${mod.available ? 'sa-badge-ok' : 'sa-badge-warn'}`}>
                {mod.available ? (
                  <>
                    <CheckCircle2 size={11} aria-hidden /> available
                  </>
                ) : (
                  <>
                    <AlertTriangle size={11} aria-hidden /> unavailable
                  </>
                )}
              </span>
            </div>
          ))}
          {!Object.keys(runtime.modules || {}).length ? (
            <div className="sa-empty">{loading ? 'Loading…' : 'No runtime module info from API.'}</div>
          ) : null}
        </div>

        <div className="sa-card">
          <h3>Weight files</h3>
          <dl className="sa-kv">
            <dt>Directory</dt>
            <dd className="sa-mono">{runtime.pretrainedDir || '—'}</dd>
            <dt>Files</dt>
            <dd className="sa-mono">
              {Array.isArray(runtime.modelFiles) && runtime.modelFiles.length
                ? runtime.modelFiles.join(', ')
                : loading
                  ? '…'
                  : 'none detected'}
            </dd>
            <dt>Checked</dt>
            <dd className="sa-mono">
              {health?.checkedAt ? new Date(String(health.checkedAt)).toLocaleString() : '—'}
              {health?.checkedBy ? ` · ${String(health.checkedBy)}` : ''}
            </dd>
          </dl>
        </div>
      </div>
    </>
  );
}
