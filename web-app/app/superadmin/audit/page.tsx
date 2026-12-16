'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { superadminApi } from '@/lib/superadminApi';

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
  const [action, setAction] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await superadminApi.listAuditLogs({ action, limit: 50 });
      setLogs(res.logs as unknown as Log[]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  }, [action]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <div className="sa-page-header">
        <div>
          <h1>Audit Log</h1>
          <p>Immutable trail of Superadmin mutations — logins, plan changes, billing decisions, AI config.</p>
        </div>
        <button type="button" className="sa-btn" onClick={load} disabled={loading}>
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      {error && <div className="sa-error" style={{ marginBottom: 12 }}>{error}</div>}

      <div className="sa-toolbar">
        <input
          className="sa-input"
          placeholder="Filter by action (e.g. billing)"
          value={action}
          onChange={(e) => setAction(e.target.value)}
        />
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
                  {log.detail && <div className="sa-muted">{log.detail}</div>}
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
                  {loading ? 'Loading…' : 'No audit entries yet.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
