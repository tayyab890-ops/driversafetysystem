'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { superadminApi } from '@/lib/superadminApi';

type Invoice = {
  id: string;
  userName?: string | null;
  userEmail?: string | null;
  organizationName?: string | null;
  orgType?: string | null;
  planCode: string;
  amount: number;
  currency: string;
  status: string;
  transactionReference?: string | null;
  paymentProofUrl?: string | null;
  submittedAt?: string | null;
};

export default function SuperadminBillingPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [status, setStatus] = useState('submitted');
  const [pendingCount, setPendingCount] = useState(0);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await superadminApi.listInvoices({ status, limit: 50 });
      setInvoices(res.invoices as unknown as Invoice[]);
      setPendingCount(res.pendingCount || 0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  const verify = async (id: string, approved: boolean) => {
    try {
      setBusyId(id);
      setError('');
      setMessage('');
      if (!approved && !(rejectReason[id] || '').trim()) {
        setError('Rejection reason is required.');
        return;
      }
      await superadminApi.verifyInvoice(id, approved, rejectReason[id]);
      setMessage(approved ? `Invoice ${id} approved — Pro activated.` : `Invoice ${id} rejected.`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <div className="sa-page-header">
        <div>
          <h1>Billing Verification</h1>
          <p>
            Review bank-transfer proofs across all tenants. Fleet Managers can no longer self-approve Pro upgrades.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span className="sa-badge sa-badge-warn">{pendingCount} pending</span>
          <button type="button" className="sa-btn" onClick={load} disabled={loading}>
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>
      </div>

      {error && <div className="sa-error" style={{ marginBottom: 12 }}>{error}</div>}
      {message && <div className="sa-success" style={{ marginBottom: 12 }}>{message}</div>}

      <div className="sa-toolbar">
        <select className="sa-select" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="submitted">Submitted</option>
          <option value="verified">Verified</option>
          <option value="rejected">Rejected</option>
          <option value="draft">Draft</option>
          <option value="all">All</option>
        </select>
      </div>

      <div className="sa-table-wrap">
        <table className="sa-table">
          <thead>
            <tr>
              <th>Invoice</th>
              <th>Customer</th>
              <th>Amount</th>
              <th>Proof</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <tr key={inv.id}>
                <td>
                  <div className="sa-mono" style={{ fontWeight: 600 }}>{inv.id}</div>
                  <div className="sa-muted">{inv.planCode}</div>
                </td>
                <td>
                  <div>{inv.userName || '—'}</div>
                  <div className="sa-mono sa-muted">{inv.userEmail}</div>
                  <div className="sa-muted">{inv.organizationName} ({inv.orgType || '—'})</div>
                </td>
                <td className="sa-mono">
                  {inv.currency} {Number(inv.amount).toFixed(2)}
                </td>
                <td>
                  <div className="sa-mono sa-muted">{inv.transactionReference || '—'}</div>
                  {inv.paymentProofUrl && (
                    <a href={inv.paymentProofUrl} target="_blank" rel="noreferrer" className="sa-muted">
                      View proof
                    </a>
                  )}
                </td>
                <td>
                  <span
                    className={`sa-badge ${
                      inv.status === 'verified'
                        ? 'sa-badge-ok'
                        : inv.status === 'rejected'
                          ? 'sa-badge-danger'
                          : 'sa-badge-warn'
                    }`}
                  >
                    {inv.status}
                  </span>
                </td>
                <td>
                  {inv.status === 'submitted' || inv.status === 'draft' || inv.status === 'rejected' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 180 }}>
                      <input
                        className="sa-input"
                        placeholder="Rejection reason"
                        value={rejectReason[inv.id] || ''}
                        onChange={(e) =>
                          setRejectReason((prev) => ({ ...prev, [inv.id]: e.target.value }))
                        }
                      />
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="sa-btn sa-btn-primary"
                          disabled={busyId === inv.id}
                          onClick={() => verify(inv.id, true)}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="sa-btn sa-btn-danger"
                          disabled={busyId === inv.id}
                          onClick={() => verify(inv.id, false)}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ) : (
                    <span className="sa-muted">No actions</span>
                  )}
                </td>
              </tr>
            ))}
            {!invoices.length && (
              <tr>
                <td colSpan={6} className="sa-empty">
                  {loading ? 'Loading…' : 'No invoices in this filter.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
