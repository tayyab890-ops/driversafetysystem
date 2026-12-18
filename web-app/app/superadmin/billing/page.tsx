'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import { superadminApi } from '@/lib/superadminApi';
import { SaBusyLabel, SaModal } from '../components/SaModal';

type Invoice = {
  id: string;
  userId?: string;
  organizationId?: string | null;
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
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  rejectionReason?: string | null;
  createdAt?: string | null;
  bankDetails?: Record<string, unknown>;
};

export default function SuperadminBillingPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [status, setStatus] = useState('submitted');
  const [pendingCount, setPendingCount] = useState(0);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [selected, setSelected] = useState<Invoice | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [confirmAction, setConfirmAction] = useState<'approve' | 'reject' | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await superadminApi.listInvoices({ status, limit: 500, page: 1 });
      setInvoices(res.invoices as unknown as Invoice[]);
      setPendingCount(res.pendingCount || 0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = (inv: Invoice) => {
    setSelected(inv);
    setRejectReason(inv.rejectionReason || '');
    setConfirmAction(null);
    setError('');
  };

  const runVerify = async (approved: boolean) => {
    if (!selected) return;
    if (!approved && !rejectReason.trim()) {
      setError('Rejection reason is required.');
      return;
    }
    try {
      setBusyKey(`verify-${selected.id}`);
      setError('');
      setMessage('');
      await superadminApi.verifyInvoice(selected.id, approved, rejectReason);
      setMessage(
        approved
          ? `Invoice ${selected.id} approved — Pro activated.`
          : `Invoice ${selected.id} rejected.`,
      );
      setConfirmAction(null);
      setSelected(null);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setBusyKey(null);
    }
  };

  const actionable =
    selected &&
    (selected.status === 'submitted' || selected.status === 'draft' || selected.status === 'rejected');

  const statusBadge = (s: string) => {
    if (s === 'verified') {
      return (
        <span className="sa-badge sa-badge-ok">
          <CheckCircle2 size={10} aria-hidden />
          {s}
        </span>
      );
    }
    if (s === 'rejected') {
      return (
        <span className="sa-badge sa-badge-danger">
          <AlertTriangle size={10} aria-hidden />
          {s}
        </span>
      );
    }
    return (
      <span className="sa-badge sa-badge-warn">
        <AlertTriangle size={10} aria-hidden />
        {s}
      </span>
    );
  };

  return (
    <>
      <div className="sa-page-header">
        <div>
          <h1>Billing Verification</h1>
          <p>
            Review bank-transfer proofs across tenants. Showing {invoices.length} invoices (no
            pagination).
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span className="sa-badge sa-badge-warn">
            <AlertTriangle size={10} aria-hidden />
            {pendingCount} pending
          </span>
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
      </div>

      {error ? (
        <div className="sa-error" style={{ marginBottom: 12 }} role="alert">
          {error}
        </div>
      ) : null}
      {message ? <div className="sa-success" style={{ marginBottom: 12 }}>{message}</div> : null}

      <div className="sa-toolbar">
        <select
          className="sa-select"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Filter by invoice status"
        >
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
              <tr key={inv.id} className="sa-row-click" onClick={() => openDetail(inv)}>
                <td>
                  <div className="sa-mono" style={{ fontWeight: 600 }}>
                    {inv.id}
                  </div>
                  <div className="sa-muted">{inv.planCode}</div>
                </td>
                <td>
                  <div>{inv.userName || '—'}</div>
                  <div className="sa-mono sa-muted">{inv.userEmail}</div>
                  <div className="sa-muted">
                    {inv.organizationName} ({inv.orgType || '—'})
                  </div>
                </td>
                <td className="sa-mono">
                  {inv.currency} {Number(inv.amount).toFixed(2)}
                </td>
                <td>
                  <div className="sa-mono sa-muted">{inv.transactionReference || '—'}</div>
                  {inv.paymentProofUrl ? (
                    <a
                      href={inv.paymentProofUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="sa-muted"
                      onClick={(e) => e.stopPropagation()}
                    >
                      View proof
                    </a>
                  ) : null}
                </td>
                <td>{statusBadge(inv.status)}</td>
                <td onClick={(e) => e.stopPropagation()}>
                  <button type="button" className="sa-btn" onClick={() => openDetail(inv)}>
                    Review
                  </button>
                </td>
              </tr>
            ))}
            {!invoices.length && (
              <tr>
                <td colSpan={6} className="sa-empty">
                  {loading ? (
                    <span className="sa-loading-inline">
                      <span className="sa-guard-loader" aria-hidden />
                      Loading…
                    </span>
                  ) : (
                    'No invoices in this filter.'
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <SaModal
        open={Boolean(selected)}
        title={selected?.id || 'Invoice'}
        subtitle={selected ? `${selected.planCode} · ${selected.status}` : undefined}
        onClose={() => {
          if (busyKey?.startsWith('verify-')) return;
          setSelected(null);
          setConfirmAction(null);
        }}
        closeDisabled={Boolean(busyKey?.startsWith('verify-'))}
        footer={
          actionable ? (
            <>
              <button
                type="button"
                className="sa-btn sa-btn-danger"
                disabled={Boolean(busyKey?.startsWith('verify-'))}
                onClick={() => setConfirmAction('reject')}
              >
                Reject
              </button>
              <button
                type="button"
                className="sa-btn sa-btn-primary"
                disabled={Boolean(busyKey?.startsWith('verify-'))}
                onClick={() => setConfirmAction('approve')}
              >
                Approve Pro
              </button>
            </>
          ) : (
            <button type="button" className="sa-btn" onClick={() => setSelected(null)}>
              Close
            </button>
          )
        }
      >
        {selected ? (
          <>
            <dl className="sa-kv">
              <dt>Customer</dt>
              <dd>
                {selected.userName || '—'}
                <div className="sa-mono sa-muted">{selected.userEmail}</div>
              </dd>
              <dt>Organization</dt>
              <dd>
                {selected.organizationName || '—'} ({selected.orgType || '—'})
                <div className="sa-mono sa-muted">{selected.organizationId || '—'}</div>
              </dd>
              <dt>Amount</dt>
              <dd className="sa-mono">
                {selected.currency} {Number(selected.amount).toFixed(2)}
              </dd>
              <dt>Reference</dt>
              <dd className="sa-mono">{selected.transactionReference || '—'}</dd>
              <dt>Submitted</dt>
              <dd className="sa-mono">{selected.submittedAt || selected.createdAt || '—'}</dd>
              <dt>Verified</dt>
              <dd className="sa-mono">
                {selected.verifiedAt || '—'}
                {selected.verifiedBy ? ` · ${selected.verifiedBy}` : ''}
              </dd>
              <dt>Proof</dt>
              <dd>
                {selected.paymentProofUrl ? (
                  <a href={selected.paymentProofUrl} target="_blank" rel="noreferrer">
                    Open payment proof
                  </a>
                ) : (
                  '—'
                )}
              </dd>
              {selected.rejectionReason ? (
                <>
                  <dt>Reject reason</dt>
                  <dd>{selected.rejectionReason}</dd>
                </>
              ) : null}
            </dl>

            {selected.bankDetails && Object.keys(selected.bankDetails).length > 0 ? (
              <div>
                <div className="sa-label">Bank details on file</div>
                <pre
                  className="sa-mono"
                  style={{
                    margin: 0,
                    padding: '0.75rem',
                    background: 'rgba(0,0,0,0.35)',
                    borderRadius: 2,
                    border: '1px solid rgba(255,255,255,0.1)',
                    fontSize: '0.75rem',
                    overflow: 'auto',
                  }}
                >
                  {JSON.stringify(selected.bankDetails, null, 2)}
                </pre>
              </div>
            ) : null}

            {actionable ? (
              <div>
                <label className="sa-label" htmlFor="reject-reason">
                  Rejection reason (required to reject)
                </label>
                <input
                  id="reject-reason"
                  className="sa-input"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. Reference does not match transfer"
                />
              </div>
            ) : null}
          </>
        ) : null}
      </SaModal>

      <SaModal
        open={Boolean(confirmAction && selected)}
        variant="dialog"
        title={confirmAction === 'approve' ? 'Approve invoice?' : 'Reject invoice?'}
        subtitle={selected?.id}
        onClose={() => {
          if (busyKey?.startsWith('verify-')) return;
          setConfirmAction(null);
        }}
        closeDisabled={Boolean(busyKey?.startsWith('verify-'))}
        footer={
          <>
            <button
              type="button"
              className="sa-btn"
              disabled={Boolean(busyKey?.startsWith('verify-'))}
              onClick={() => setConfirmAction(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={`sa-btn ${confirmAction === 'approve' ? 'sa-btn-primary' : 'sa-btn-danger'}${
                busyKey?.startsWith('verify-') ? ' sa-btn-busy' : ''
              }`}
              disabled={Boolean(busyKey?.startsWith('verify-'))}
              onClick={() => void runVerify(confirmAction === 'approve')}
            >
              <SaBusyLabel
                busy={Boolean(busyKey?.startsWith('verify-'))}
                idle={confirmAction === 'approve' ? 'Confirm approve' : 'Confirm reject'}
              />
            </button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: '0.9rem' }}>
          {confirmAction === 'approve'
            ? 'This verifies payment and activates Pro for the tenant organization / user.'
            : `Reject with reason: “${rejectReason.trim() || '(empty)'}”.`}
        </p>
      </SaModal>
    </>
  );
}
