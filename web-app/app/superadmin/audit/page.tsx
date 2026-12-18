'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { superadminApi } from '@/lib/superadminApi';
import { SaBusyLabel } from '../components/SaModal';

type Log = {
  id: string;
  actorEmail?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  detail?: string | null;
  ipAddress?: string | null;
  createdAt?: string | null;
};

export default function SuperadminAuditPage() {
  const [logs, setLogs] = useState<Log[]>([]);
  const [total, setTotal] = useState(0);
  const [action, setAction] = useState('');
  const [targetType, setTargetType] = useState('all');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await superadminApi.listAuditLogs({
        action: action.trim() || undefined,
        target_type: targetType,
        limit: 100,
        page: 1,
      });
      setLogs(res.logs as unknown as Log[]);
      setTotal(res.total || res.logs.length);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  }, [action, targetType]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <>
      <div className="sa-page-header">
        <div>
          <h1>Audit Log</h1>
          <p>
            Superadmin mutations — logins, plan changes, billing decisions, AI config.
            Showing {logs.length}
            {total > logs.length ? ` of ${total}` : ''} entries.
          </p>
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

      <div className="sa-toolbar">
        <input
          className="sa-input"
          placeholder="Filter by action (e.g. billing)"
          value={action}
          onChange={(e) => setAction(e.target.value)}
          aria-label="Filter by action"
        />
        <select
          className="sa-select"
          value={targetType}
          onChange={(e) => setTargetType(e.target.value)}
          aria-label="Filter by target type"
        >
          <option value="all">All targets</option>
          <option value="user">User</option>
          <option value="organization">Organization</option>
          <option value="billing_invoice">Billing invoice</option>
          <option value="platform_settings">Platform settings</option>
          <option value="super_admin">Superadmin</option>
        </select>
      </div>

      <div className="sa-table-wrap">
        <table className="sa-table">
          <thead>
            <tr>
              <th>When</th>
              <th>Actor</th>
              <th>Action</th>
              <th>Target</th>
              <th>IP</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id}>
                <td className="sa-mono sa-muted">
                  {log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}
                </td>
                <td className="sa-mono">{log.actorEmail || '—'}</td>
                <td>
                  <div style={{ fontWeight: 600 }}>{log.action}</div>
                  {log.detail ? <div className="sa-muted">{log.detail}</div> : null}
                </td>
                <td className="sa-mono sa-muted">
                  {log.targetType || '—'}
                  {log.targetId ? ` / ${log.targetId}` : ''}
                </td>
                <td className="sa-mono sa-muted">{log.ipAddress || '—'}</td>
              </tr>
            ))}
            {!logs.length && (
              <tr>
                <td colSpan={5} className="sa-empty">
                  {loading ? (
                    <span className="sa-loading-inline">
                      <span className="sa-guard-loader" aria-hidden />
                      Loading…
                    </span>
                  ) : (
                    'No audit entries match these filters.'
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
