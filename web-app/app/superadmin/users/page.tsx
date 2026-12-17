'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { superadminApi } from '@/lib/superadminApi';
import { SaBusyLabel, SaModal } from '../components/SaModal';

type Row = {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  isOrgOwner?: boolean;
  organizationId?: string | null;
  organizationName?: string | null;
  orgType?: string | null;
  planTier?: string | null;
  mustChangePassword?: boolean;
  emailVerified?: boolean;
  phone?: string | null;
  vehicleId?: string | null;
  tripCount?: number;
  alertCount?: number;
  createdAt?: string | null;
};

type EditForm = {
  name: string;
  email: string;
  phone: string;
  vehicle_id: string;
  role: string;
  organization_id: string;
  is_active: boolean;
  must_change_password: boolean;
  email_verified: boolean;
  is_org_owner: boolean;
};

function genTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (n: number) =>
    Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `DG-${pick(4)}-${pick(4)}!`;
}

export default function SuperadminUsersPage() {
  const [users, setUsers] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('all');
  const [activeFilter, setActiveFilter] = useState('all');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [smtpConfigured, setSmtpConfigured] = useState<boolean | null>(null);

  const [selected, setSelected] = useState<Row | null>(null);
  const [form, setForm] = useState<EditForm | null>(null);

  const [pwUser, setPwUser] = useState<Row | null>(null);
  const [pwValue, setPwValue] = useState('');
  const [pwSendEmail, setPwSendEmail] = useState(false);
  const [pwResult, setPwResult] = useState('');

  const [deleteUser, setDeleteUser] = useState<Row | null>(null);

  useEffect(() => {
    void superadminApi
      .getHealth()
      .then((h) => {
        const smtp = (h as { smtp?: { configured?: boolean } }).smtp;
        setSmtpConfigured(Boolean(smtp?.configured));
      })
      .catch(() => setSmtpConfigured(null));
  }, []);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await superadminApi.listUsers({
        search,
        role,
        is_active: activeFilter === 'all' ? undefined : activeFilter === 'active',
        limit: 500,
        page: 1,
      });
      setUsers(res.users as unknown as Row[]);
      setTotal(res.total || res.users.length);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [search, role, activeFilter]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  const openDetail = async (u: Row) => {
    setError('');
    setMessage('');
    setSelected(u);
    setForm({
      name: u.name,
      email: u.email,
      phone: u.phone || '',
      vehicle_id: u.vehicleId || '',
      role: u.role,
      organization_id: u.organizationId || '',
      is_active: u.isActive,
      must_change_password: Boolean(u.mustChangePassword),
      email_verified: u.emailVerified !== false,
      is_org_owner: Boolean(u.isOrgOwner),
    });
    try {
      setBusyKey(`detail-${u.id}`);
      const detail = (await superadminApi.getUser(u.id)) as unknown as Row;
      setSelected(detail);
      setForm({
        name: detail.name,
        email: detail.email,
        phone: detail.phone || '',
        vehicle_id: detail.vehicleId || '',
        role: detail.role,
        organization_id: detail.organizationId || '',
        is_active: detail.isActive,
        must_change_password: Boolean(detail.mustChangePassword),
        email_verified: detail.emailVerified !== false,
        is_org_owner: Boolean(detail.isOrgOwner),
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load user detail');
    } finally {
      setBusyKey(null);
    }
  };

  const saveUser = async () => {
    if (!selected || !form) return;
    if (form.name.trim().length < 2 || !form.email.includes('@')) {
      setError('Name and a valid email are required.');
      return;
    }
    try {
      setBusyKey(`save-${selected.id}`);
      setError('');
      await superadminApi.patchUser(selected.id, {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim() || null,
        vehicle_id: form.vehicle_id.trim() || null,
        role: form.role,
        organization_id: form.organization_id.trim() || null,
        is_active: form.is_active,
        must_change_password: form.must_change_password,
        email_verified: form.email_verified,
        is_org_owner: form.is_org_owner,
      });
      setMessage(`Saved ${form.email}`);
      await load();
      const refreshed = (await superadminApi.getUser(selected.id)) as unknown as Row;
      setSelected(refreshed);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setBusyKey(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteUser) return;
    try {
      setBusyKey(`del-${deleteUser.id}`);
      setError('');
      await superadminApi.deleteUser(deleteUser.id);
      setMessage(`Deleted ${deleteUser.email}`);
      setDeleteUser(null);
      if (selected?.id === deleteUser.id) {
        setSelected(null);
        setForm(null);
      }
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusyKey(null);
    }
  };

  const openPasswordModal = (u: Row) => {
    setPwUser(u);
    setPwValue('');
    setPwSendEmail(Boolean(smtpConfigured));
    setPwResult('');
  };

  const submitPasswordReset = async () => {
    if (!pwUser) return;
    const temp = pwValue.trim();
    if (temp && temp.length < 8) {
      setError('Password must be at least 8 characters (or leave blank to auto-generate).');
      return;
    }
    try {
      setBusyKey(`pw-${pwUser.id}`);
      setError('');
      setPwResult('');
      const res = await superadminApi.resetUserPassword(pwUser.id, {
        temporary_password: temp || undefined,
        send_email: pwSendEmail,
      });
      const mailNote = res.emailSent
        ? 'Email sent via SMTP.'
        : res.emailStatus || 'Email not sent — share the password manually.';
      setPwResult(`Temp password: ${res.temporaryPassword} · ${mailNote}`);
      setMessage(`Password reset for ${pwUser.email}`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <>
      <div className="sa-page-header">
        <div>
          <h1>Global Users</h1>
          <p>
            Read, edit, and delete tenant users. Reset passwords with optional SMTP delivery.
            Showing {users.length}
            {total > users.length ? ` of ${total}` : ''} users (no pagination).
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
      {message ? <div className="sa-success" style={{ marginBottom: 12 }}>{message}</div> : null}
      {smtpConfigured === false ? (
        <div className="sa-attention" style={{ marginBottom: 12 }}>
          <span className="sa-attention-item warn">
            <AlertTriangle size={14} aria-hidden />
            SMTP not configured — password emails will not send. Check Health.
          </span>
        </div>
      ) : null}

      <div className="sa-toolbar">
        <input
          className="sa-input"
          placeholder="Search name, email, ID"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search users"
        />
        <select
          className="sa-select"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          aria-label="Filter by role"
        >
          <option value="all">All roles</option>
          <option value="admin">Fleet Admin</option>
          <option value="driver">Driver</option>
        </select>
        <select
          className="sa-select"
          value={activeFilter}
          onChange={(e) => setActiveFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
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
              <tr key={u.id} className="sa-row-click" onClick={() => void openDetail(u)}>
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
                  {u.mustChangePassword ? (
                    <span className="sa-badge sa-badge-warn" style={{ marginLeft: 6 }}>
                      <AlertTriangle size={10} aria-hidden />
                      must change pw
                    </span>
                  ) : null}
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    <button type="button" className="sa-btn" onClick={() => void openDetail(u)}>
                      Edit
                    </button>
                    <button type="button" className="sa-btn" onClick={() => openPasswordModal(u)}>
                      Reset password
                    </button>
                    <button
                      type="button"
                      className="sa-btn sa-btn-danger"
                      onClick={() => setDeleteUser(u)}
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!users.length && (
              <tr>
                <td colSpan={5} className="sa-empty">
                  {loading ? (
                    <span className="sa-loading-inline">
                      <span className="sa-guard-loader" aria-hidden />
                      Loading…
                    </span>
                  ) : (
                    'No users found.'
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <SaModal
        open={Boolean(selected && form)}
        title={selected?.name || 'User'}
        subtitle={selected?.id}
        onClose={() => {
          if (busyKey?.startsWith('save-')) return;
          setSelected(null);
          setForm(null);
        }}
        closeDisabled={Boolean(busyKey?.startsWith('save-'))}
        footer={
          <>
            <button
              type="button"
              className="sa-btn sa-btn-danger"
              disabled={!selected || Boolean(busyKey)}
              onClick={() => selected && setDeleteUser(selected)}
            >
              Delete
            </button>
            <button
              type="button"
              className="sa-btn"
              disabled={!selected || Boolean(busyKey)}
              onClick={() => selected && openPasswordModal(selected)}
            >
              Reset password
            </button>
            <button
              type="button"
              className={`sa-btn sa-btn-primary${busyKey === `save-${selected?.id}` ? ' sa-btn-busy' : ''}`}
              disabled={!form || busyKey === `save-${selected?.id}`}
              onClick={() => void saveUser()}
            >
              <SaBusyLabel busy={busyKey === `save-${selected?.id}`} idle="Save changes" />
            </button>
          </>
        }
      >
        {form && selected ? (
          <>
            <dl className="sa-kv">
              <dt>Trips</dt>
              <dd>{selected.tripCount ?? '—'}</dd>
              <dt>Alerts</dt>
              <dd>{selected.alertCount ?? '—'}</dd>
              <dt>Created</dt>
              <dd className="sa-mono">{selected.createdAt || '—'}</dd>
            </dl>
            <div className="sa-field-grid">
              <div>
                <label className="sa-label" htmlFor="u-name">
                  Name
                </label>
                <input
                  id="u-name"
                  className="sa-input"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <label className="sa-label" htmlFor="u-email">
                  Email
                </label>
                <input
                  id="u-email"
                  className="sa-input"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div>
                <label className="sa-label" htmlFor="u-phone">
                  Phone
                </label>
                <input
                  id="u-phone"
                  className="sa-input"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div>
                <label className="sa-label" htmlFor="u-vehicle">
                  Vehicle ID
                </label>
                <input
                  id="u-vehicle"
                  className="sa-input"
                  value={form.vehicle_id}
                  onChange={(e) => setForm({ ...form, vehicle_id: e.target.value })}
                />
              </div>
              <div>
                <label className="sa-label" htmlFor="u-role">
                  Role
                </label>
                <select
                  id="u-role"
                  className="sa-select"
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                >
                  <option value="driver">Driver</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div>
                <label className="sa-label" htmlFor="u-org">
                  Organization ID
                </label>
                <input
                  id="u-org"
                  className="sa-input"
                  value={form.organization_id}
                  onChange={(e) => setForm({ ...form, organization_id: e.target.value })}
                  placeholder="ORG-…"
                />
              </div>
            </div>
            <label className="sa-check-row">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              />
              Active
            </label>
            <label className="sa-check-row">
              <input
                type="checkbox"
                checked={form.email_verified}
                onChange={(e) => setForm({ ...form, email_verified: e.target.checked })}
              />
              Email verified
            </label>
            <label className="sa-check-row">
              <input
                type="checkbox"
                checked={form.must_change_password}
                onChange={(e) => setForm({ ...form, must_change_password: e.target.checked })}
              />
              Must change password on next login
            </label>
            <label className="sa-check-row">
              <input
                type="checkbox"
                checked={form.is_org_owner}
                onChange={(e) => setForm({ ...form, is_org_owner: e.target.checked })}
              />
              Organization owner
            </label>
          </>
        ) : null}
      </SaModal>

      <SaModal
        open={Boolean(pwUser)}
        variant="dialog"
        title="Reset password"
        subtitle={pwUser?.email}
        onClose={() => {
          if (busyKey?.startsWith('pw-')) return;
          setPwUser(null);
          setPwResult('');
        }}
        closeDisabled={Boolean(busyKey?.startsWith('pw-'))}
        footer={
          <>
            <button
              type="button"
              className="sa-btn"
              disabled={Boolean(busyKey?.startsWith('pw-'))}
              onClick={() => {
                setPwUser(null);
                setPwResult('');
              }}
            >
              Close
            </button>
            <button
              type="button"
              className={`sa-btn sa-btn-primary${busyKey?.startsWith('pw-') ? ' sa-btn-busy' : ''}`}
              disabled={Boolean(busyKey?.startsWith('pw-'))}
              onClick={() => void submitPasswordReset()}
            >
              <SaBusyLabel busy={Boolean(busyKey?.startsWith('pw-'))} idle="Apply password" />
            </button>
          </>
        }
      >
        <p className="sa-muted" style={{ margin: 0, fontSize: '0.84rem' }}>
          Type a temporary password or generate one. Email is optional and uses the shared SMTP
          service — nothing is sent until you confirm.
        </p>
        <div>
          <label className="sa-label" htmlFor="sa-temp-pw">
            Temporary password
          </label>
          <input
            id="sa-temp-pw"
            className="sa-input"
            value={pwValue}
            onChange={(e) => setPwValue(e.target.value)}
            placeholder="Leave blank to auto-generate"
            autoComplete="new-password"
            disabled={Boolean(busyKey?.startsWith('pw-'))}
          />
        </div>
        <button
          type="button"
          className="sa-btn"
          onClick={() => setPwValue(genTempPassword())}
          disabled={Boolean(busyKey?.startsWith('pw-'))}
        >
          Generate secure password
        </button>
        <label className="sa-check-row">
          <input
            type="checkbox"
            checked={pwSendEmail}
            onChange={(e) => setPwSendEmail(e.target.checked)}
            disabled={Boolean(busyKey?.startsWith('pw-')) || smtpConfigured === false}
          />
          Send credentials email to user
          {smtpConfigured === false ? ' (SMTP unavailable)' : ''}
        </label>
        {pwResult ? <div className="sa-success">{pwResult}</div> : null}
      </SaModal>

      <SaModal
        open={Boolean(deleteUser)}
        variant="dialog"
        title="Delete user?"
        subtitle={deleteUser?.email}
        onClose={() => {
          if (busyKey?.startsWith('del-')) return;
          setDeleteUser(null);
        }}
        closeDisabled={Boolean(busyKey?.startsWith('del-'))}
        footer={
          <>
            <button
              type="button"
              className="sa-btn"
              disabled={Boolean(busyKey?.startsWith('del-'))}
              onClick={() => setDeleteUser(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={`sa-btn sa-btn-danger${busyKey?.startsWith('del-') ? ' sa-btn-busy' : ''}`}
              disabled={Boolean(busyKey?.startsWith('del-'))}
              onClick={() => void confirmDelete()}
            >
              <SaBusyLabel busy={Boolean(busyKey?.startsWith('del-'))} idle="Delete permanently" />
            </button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: '0.9rem' }}>
          This permanently removes the account and related trips, alerts, and tokens. This cannot be
          undone.
        </p>
      </SaModal>
    </>
  );
}
