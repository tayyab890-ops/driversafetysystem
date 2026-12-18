'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { superadminApi } from '@/lib/superadminApi';
import { SaBusyLabel, SaModal } from '../components/SaModal';

type Org = {
  id: string;
  name: string;
  orgType: string;
  planTier: string;
  maxDrivers: number;
  driversUsed: number;
  adminCount: number;
  driverCount: number;
  sessionCount: number;
  alertCount: number;
  activeUserCount?: number;
  totalUsers?: number;
  createdAt?: string | null;
  updatedAt?: string | null;
  members?: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    isActive: boolean;
    isOrgOwner?: boolean;
    vehicleId?: string | null;
  }>;
};

type OrgForm = {
  name: string;
  plan_tier: string;
  max_drivers: number;
};

export default function SuperadminOrganizationsPage() {
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [orgType, setOrgType] = useState('all');
  const [planTier, setPlanTier] = useState('all');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [selected, setSelected] = useState<Org | null>(null);
  const [form, setForm] = useState<OrgForm | null>(null);
  const [deleteOrg, setDeleteOrg] = useState<Org | null>(null);
  const [suspendOrg, setSuspendOrg] = useState<{ org: Org; suspend: boolean } | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await superadminApi.listOrganizations({
        search,
        org_type: orgType,
        plan_tier: planTier,
        limit: 500,
        page: 1,
      });
      setOrgs(res.organizations as unknown as Org[]);
      setTotal(res.total || res.organizations.length);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load organizations');
    } finally {
      setLoading(false);
    }
  }, [search, orgType, planTier]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  const openDetail = async (o: Org) => {
    setError('');
    setSelected(o);
    setForm({
      name: o.name,
      plan_tier: o.planTier,
      max_drivers: o.maxDrivers,
    });
    try {
      setBusyKey(`detail-${o.id}`);
      const detail = (await superadminApi.getOrganization(o.id)) as unknown as Org;
      setSelected(detail);
      setForm({
        name: detail.name,
        plan_tier: detail.planTier,
        max_drivers: detail.maxDrivers,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load organization');
    } finally {
      setBusyKey(null);
    }
  };

  const saveOrg = async () => {
    if (!selected || !form) return;
    if (form.name.trim().length < 2) {
      setError('Organization name is required.');
      return;
    }
    try {
      setBusyKey(`save-${selected.id}`);
      setError('');
      await superadminApi.patchOrganization(selected.id, {
        name: form.name.trim(),
        plan_tier: form.plan_tier,
        max_drivers: Number(form.max_drivers) || 1,
      });
      setMessage(`Saved ${form.name}`);
      await load();
      const detail = (await superadminApi.getOrganization(selected.id)) as unknown as Org;
      setSelected(detail);
      setForm({
        name: detail.name,
        plan_tier: detail.planTier,
        max_drivers: detail.maxDrivers,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setBusyKey(null);
    }
  };

  const confirmSuspend = async () => {
    if (!suspendOrg) return;
    const { org, suspend } = suspendOrg;
    try {
      setBusyKey(`sus-${org.id}`);
      setError('');
      await superadminApi.patchOrganization(org.id, { is_suspended: suspend });
      setMessage(
        suspend
          ? 'Organization suspended (all members deactivated).'
          : 'Organization reactivated (members activated).',
      );
      setSuspendOrg(null);
      await load();
      if (selected?.id === org.id) {
        const detail = (await superadminApi.getOrganization(org.id)) as unknown as Org;
        setSelected(detail);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusyKey(null);
    }
  };

  const confirmDeleteOrg = async () => {
    if (!deleteOrg) return;
    try {
      setBusyKey(`del-${deleteOrg.id}`);
      setError('');
      const res = await superadminApi.deleteOrganization(deleteOrg.id);
      setMessage(
        `Deleted ${deleteOrg.name}` +
          (res.membersDetached ? ` · ${res.membersDetached} members detached` : ''),
      );
      setDeleteOrg(null);
      if (selected?.id === deleteOrg.id) {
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

  const appearsSuspended = (o: Org) =>
    typeof o.activeUserCount === 'number' &&
    typeof o.totalUsers === 'number' &&
    o.totalUsers > 0 &&
    o.activeUserCount === 0;

  return (
    <>
      <div className="sa-page-header">
        <div>
          <h1>Organizations</h1>
          <p>
            Edit tenant details, plans, and seat caps. Showing {orgs.length}
            {total > orgs.length ? ` of ${total}` : ''} (no pagination).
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

      <div className="sa-toolbar">
        <input
          className="sa-input"
          placeholder="Search name or ID"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search organizations"
        />
        <select
          className="sa-select"
          value={orgType}
          onChange={(e) => setOrgType(e.target.value)}
          aria-label="Filter by type"
        >
          <option value="all">All types</option>
          <option value="fleet">Fleet</option>
          <option value="personal">Personal</option>
        </select>
        <select
          className="sa-select"
          value={planTier}
          onChange={(e) => setPlanTier(e.target.value)}
          aria-label="Filter by plan"
        >
          <option value="all">All plans</option>
          <option value="free">Free</option>
          <option value="pro">Pro</option>
        </select>
      </div>

      <div className="sa-table-wrap">
        <table className="sa-table">
          <thead>
            <tr>
              <th>Organization</th>
              <th>Type</th>
              <th>Plan</th>
              <th>Seats</th>
              <th>Activity</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {orgs.map((o) => (
              <tr key={o.id} className="sa-row-click" onClick={() => void openDetail(o)}>
                <td>
                  <div style={{ fontWeight: 600 }}>{o.name}</div>
                  <div className="sa-mono sa-muted">{o.id}</div>
                  {appearsSuspended(o) ? (
                    <span className="sa-badge sa-badge-danger" style={{ marginTop: 4 }}>
                      <AlertTriangle size={10} aria-hidden />
                      all users inactive
                    </span>
                  ) : null}
                </td>
                <td>
                  <span className={`sa-badge ${o.orgType === 'fleet' ? 'sa-badge-info' : 'sa-badge-ok'}`}>
                    {o.orgType}
                  </span>
                </td>
                <td>
                  <span className={`sa-badge ${o.planTier === 'pro' ? 'sa-badge-ok' : ''}`}>
                    {o.planTier}
                  </span>
                </td>
                <td className="sa-mono">
                  {o.driversUsed}/{o.maxDrivers}
                </td>
                <td className="sa-muted">
                  {o.sessionCount} trips · {o.alertCount} alerts
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    <button type="button" className="sa-btn" onClick={() => void openDetail(o)}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="sa-btn sa-btn-danger"
                      onClick={() => setSuspendOrg({ org: o, suspend: true })}
                    >
                      Suspend
                    </button>
                    <button
                      type="button"
                      className="sa-btn sa-btn-danger"
                      onClick={() => setDeleteOrg(o)}
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!orgs.length && (
              <tr>
                <td colSpan={6} className="sa-empty">
                  {loading ? (
                    <span className="sa-loading-inline">
                      <span className="sa-guard-loader" aria-hidden />
                      Loading…
                    </span>
                  ) : (
                    'No organizations found.'
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <SaModal
        open={Boolean(selected && form)}
        title={selected?.name || 'Organization'}
        subtitle={selected?.id}
        onClose={() => {
          if (busyKey?.startsWith('save-') || busyKey?.startsWith('sus-')) return;
          setSelected(null);
          setForm(null);
        }}
        closeDisabled={Boolean(busyKey?.startsWith('save-') || busyKey?.startsWith('sus-'))}
        footer={
          <>
            <button
              type="button"
              className="sa-btn sa-btn-danger"
              disabled={!selected || Boolean(busyKey)}
              onClick={() => selected && setDeleteOrg(selected)}
            >
              Delete
            </button>
            <button
              type="button"
              className="sa-btn sa-btn-danger"
              disabled={!selected || Boolean(busyKey)}
              onClick={() => selected && setSuspendOrg({ org: selected, suspend: true })}
            >
              Suspend all users
            </button>
            <button
              type="button"
              className="sa-btn"
              disabled={!selected || Boolean(busyKey)}
              onClick={() => selected && setSuspendOrg({ org: selected, suspend: false })}
            >
              Reactivate
            </button>
            <button
              type="button"
              className={`sa-btn sa-btn-primary${busyKey === `save-${selected?.id}` ? ' sa-btn-busy' : ''}`}
              disabled={!form || busyKey === `save-${selected?.id}`}
              onClick={() => void saveOrg()}
            >
              <SaBusyLabel busy={busyKey === `save-${selected?.id}`} idle="Save changes" />
            </button>
          </>
        }
      >
        {form && selected ? (
          <>
            <dl className="sa-kv">
              <dt>Type</dt>
              <dd>{selected.orgType}</dd>
              <dt>Users</dt>
              <dd>
                {selected.totalUsers ?? selected.members?.length ?? '—'} (
                {selected.adminCount} admin · {selected.driverCount} driver)
              </dd>
              <dt>Activity</dt>
              <dd>
                {selected.sessionCount} trips · {selected.alertCount} alerts
              </dd>
              <dt>Created</dt>
              <dd className="sa-mono">{selected.createdAt || '—'}</dd>
            </dl>

            <div className="sa-field-grid">
              <div style={{ gridColumn: '1 / -1' }}>
                <label className="sa-label" htmlFor="org-name">
                  Name
                </label>
                <input
                  id="org-name"
                  className="sa-input"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <label className="sa-label" htmlFor="org-plan">
                  Plan
                </label>
                <select
                  id="org-plan"
                  className="sa-select"
                  value={form.plan_tier}
                  onChange={(e) => setForm({ ...form, plan_tier: e.target.value })}
                >
                  <option value="free">Free</option>
                  <option value="pro">Pro</option>
                </select>
              </div>
              <div>
                <label className="sa-label" htmlFor="org-seats">
                  Max drivers
                </label>
                <input
                  id="org-seats"
                  className="sa-input"
                  type="number"
                  min={1}
                  max={500}
                  value={form.max_drivers}
                  onChange={(e) => setForm({ ...form, max_drivers: Number(e.target.value) || 1 })}
                />
              </div>
            </div>

            <div>
              <div className="sa-label">Members</div>
              <div className="sa-table-wrap" style={{ maxHeight: 240, overflow: 'auto' }}>
                <table className="sa-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Role</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selected.members || []).map((m) => (
                      <tr key={m.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{m.name}</div>
                          <div className="sa-mono sa-muted">{m.email}</div>
                        </td>
                        <td>
                          <span className="sa-badge sa-badge-info">{m.role}</span>
                          {m.isOrgOwner ? (
                            <span className="sa-badge sa-badge-warn" style={{ marginLeft: 4 }}>
                              owner
                            </span>
                          ) : null}
                        </td>
                        <td>
                          <span className={`sa-badge ${m.isActive ? 'sa-badge-ok' : 'sa-badge-danger'}`}>
                            {m.isActive ? 'active' : 'off'}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {!selected.members?.length && (
                      <tr>
                        <td colSpan={3} className="sa-empty">
                          {busyKey === `detail-${selected.id}` ? 'Loading members…' : 'No members'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : null}
      </SaModal>

      <SaModal
        open={Boolean(suspendOrg)}
        variant="dialog"
        title={suspendOrg?.suspend ? 'Suspend organization?' : 'Reactivate organization?'}
        subtitle={suspendOrg?.org.name}
        onClose={() => {
          if (busyKey?.startsWith('sus-')) return;
          setSuspendOrg(null);
        }}
        closeDisabled={Boolean(busyKey?.startsWith('sus-'))}
        footer={
          <>
            <button
              type="button"
              className="sa-btn"
              disabled={Boolean(busyKey?.startsWith('sus-'))}
              onClick={() => setSuspendOrg(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={`sa-btn ${suspendOrg?.suspend ? 'sa-btn-danger' : 'sa-btn-primary'}${
                busyKey?.startsWith('sus-') ? ' sa-btn-busy' : ''
              }`}
              disabled={Boolean(busyKey?.startsWith('sus-'))}
              onClick={() => void confirmSuspend()}
            >
              <SaBusyLabel
                busy={Boolean(busyKey?.startsWith('sus-'))}
                idle={suspendOrg?.suspend ? 'Confirm suspend' : 'Confirm reactivate'}
              />
            </button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: '0.9rem' }}>
          {suspendOrg?.suspend
            ? 'Deactivates all member accounts in this organization. They cannot sign in until reactivated.'
            : 'Reactivates all member accounts in this organization.'}
        </p>
      </SaModal>

      <SaModal
        open={Boolean(deleteOrg)}
        variant="dialog"
        title="Delete organization?"
        subtitle={deleteOrg?.name}
        onClose={() => {
          if (busyKey?.startsWith('del-')) return;
          setDeleteOrg(null);
        }}
        closeDisabled={Boolean(busyKey?.startsWith('del-'))}
        footer={
          <>
            <button
              type="button"
              className="sa-btn"
              disabled={Boolean(busyKey?.startsWith('del-'))}
              onClick={() => setDeleteOrg(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={`sa-btn sa-btn-danger${busyKey?.startsWith('del-') ? ' sa-btn-busy' : ''}`}
              disabled={Boolean(busyKey?.startsWith('del-'))}
              onClick={() => void confirmDeleteOrg()}
            >
              <SaBusyLabel busy={Boolean(busyKey?.startsWith('del-'))} idle="Delete permanently" />
            </button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: '0.9rem' }}>
          Removes the organization and enrolled vehicles. Member accounts stay but are detached from
          this org. This cannot be undone.
        </p>
      </SaModal>
    </>
  );
}
