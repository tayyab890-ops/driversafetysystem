'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { superadminApi } from '@/lib/superadminApi';

type Row = {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  organizationName?: string | null;
  orgType?: string | null;
  planTier?: string | null;
  mustChangePassword?: boolean;
};

export default function SuperadminUsersPage() {
  const [users, setUsers] = useState<Row[]>([]);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('all');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await superadminApi.listUsers({ search, role, limit: 50 });
      setUsers(res.users as unknown as Row[]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [search, role]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleActive = async (u: Row) => {
    try {
      setBusyId(u.id);
      setError('');
      await superadminApi.patchUser(u.id, { is_active: !u.isActive });
      setMessage(`${u.email} ${u.isActive ? 'deactivated' : 'activated'}`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  };

  const resetPassword = async (u: Row) => {
    try {
      setBusyId(u.id);
      setError('');
      const res = await superadminApi.resetUserPassword(u.id);
      setMessage(`Temporary password for ${u.email}: ${res.temporaryPassword}`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <div className="sa-page-header">
        <div>
          <h1>Global Users</h1>
          <p>Search and govern Fleet Managers, Fleet Drivers, and Personal Drivers across all tenants.</p>
        </div>
        <button type="button" className="sa-btn" onClick={load} disabled={loading}>
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      {error && <div className="sa-error" style={{ marginBottom: 12 }}>{error}</div>}
      {message && <div className="sa-success" style={{ marginBottom: 12 }}>{message}</div>}

      <div className="sa-toolbar">
        <input
          className="sa-input"
          placeholder="Search name, email, ID"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="sa-select" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="all">All roles</option>
          <option value="admin">Fleet Admin</option>
          <option value="driver">Driver</option>
        </select>
      </div>

      <div className="sa-table-wrap">
        <table className="sa-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Role</th>
              <th>Organization</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>
                  <div style={{ fontWeight: 600 }}>{u.name}</div>
                  <div className="sa-mono sa-muted">{u.email}</div>
                </td>
                <td>
                  <span className="sa-badge sa-badge-info">{u.role}</span>
                </td>
                <td>
                  <div>{u.organizationName || '—'}</div>
                  <div className="sa-muted sa-mono">
                    {u.orgType || '—'} · {u.planTier || '—'}
                  </div>
                </td>
                <td>
                  <span className={`sa-badge ${u.isActive ? 'sa-badge-ok' : 'sa-badge-danger'}`}>
                    {u.isActive ? 'active' : 'inactive'}
                  </span>
                  {u.mustChangePassword && (
                    <span className="sa-badge sa-badge-warn" style={{ marginLeft: 6 }}>
                      must change pw
                    </span>
                  )}
                </td>
                <td>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    <button
                      type="button"
                      className="sa-btn"
                      disabled={busyId === u.id}
                      onClick={() => toggleActive(u)}
                    >
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      className="sa-btn"
                      disabled={busyId === u.id}
                      onClick={() => resetPassword(u)}
                    >
                      Reset password
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!users.length && (
              <tr>
                <td colSpan={5} className="sa-empty">
                  {loading ? 'Loading…' : 'No users found.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
