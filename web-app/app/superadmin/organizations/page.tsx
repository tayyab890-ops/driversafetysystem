'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { superadminApi } from '@/lib/superadminApi';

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
};

export default function SuperadminOrganizationsPage() {
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [search, setSearch] = useState('');
  const [orgType, setOrgType] = useState('all');
  const [planTier, setPlanTier] = useState('all');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await superadminApi.listOrganizations({
        search,
        org_type: orgType,
        plan_tier: planTier,
        limit: 50,
      });
      setOrgs(res.organizations as unknown as Org[]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load organizations');
    } finally {
      setLoading(false);
    }
  }, [search, orgType, planTier]);

  useEffect(() => {
    load();
  }, [load]);

  const patch = async (id: string, body: Record<string, unknown>, okMsg: string) => {
    try {
      setBusyId(id);
      setMessage('');
      setError('');
      await superadminApi.patchOrganization(id, body);
      setMessage(okMsg);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <div className="sa-page-header">
        <div>
          <h1>Organizations</h1>
          <p>Manage every Personal and Fleet tenant: plans, seat caps, and suspension.</p>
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
          placeholder="Search name or ID"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="sa-select" value={orgType} onChange={(e) => setOrgType(e.target.value)}>
          <option value="all">All types</option>
          <option value="fleet">Fleet</option>
          <option value="personal">Personal</option>
        </select>
        <select className="sa-select" value={planTier} onChange={(e) => setPlanTier(e.target.value)}>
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
              <tr key={o.id}>
                <td>
                  <div style={{ fontWeight: 600 }}>{o.name}</div>
                  <div className="sa-mono sa-muted">{o.id}</div>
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
                <td>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    <button
                      type="button"
                      className="sa-btn"
                      disabled={busyId === o.id}
                      onClick={() =>
                        patch(o.id, { plan_tier: o.planTier === 'pro' ? 'free' : 'pro' }, `Plan updated for ${o.name}`)
                      }
                    >
                      {o.planTier === 'pro' ? 'Downgrade' : 'Upgrade Pro'}
                    </button>
                    <button
                      type="button"
                      className="sa-btn sa-btn-danger"
                      disabled={busyId === o.id}
                      onClick={() =>
                        patch(o.id, { is_suspended: true }, `${o.name} suspended`)
                      }
                    >
                      Suspend
                    </button>
                    <button
                      type="button"
                      className="sa-btn"
                      disabled={busyId === o.id}
                      onClick={() =>
                        patch(o.id, { is_suspended: false }, `${o.name} reactivated`)
                      }
                    >
                      Activate
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!orgs.length && (
              <tr>
                <td colSpan={6} className="sa-empty">
                  {loading ? 'Loading…' : 'No organizations found.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
