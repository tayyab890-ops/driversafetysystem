'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  SuperadminAuthProvider,
  useSuperadminAuth,
} from '@/lib/superadminAuthContext';
import { SuperAdminShell } from '@/components/superadmin/SuperAdminShell';
import { superadminApi } from '@/lib/superadminApi';
import { SaBusyLabel, SaModal } from './components/SaModal';
import './sa.css';

function ChangePasswordGate({
  open,
  onDone,
}: {
  open: boolean;
  onDone: () => void;
}) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (next.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (next !== confirm) {
      setError('New password and confirmation do not match.');
      return;
    }
    setBusy(true);
    try {
      await superadminApi.changePassword(current, next);
      onDone();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Password change failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SaModal
      open={open}
      variant="dialog"
      title="Change platform password"
      subtitle="Your account requires a new password before continuing."
      onClose={() => {
        /* required — cannot dismiss */
      }}
      closeDisabled
      footer={
        <button
          type="submit"
          form="sa-change-pw"
          className={`sa-btn sa-btn-primary${busy ? ' sa-btn-busy' : ''}`}
          disabled={busy}
        >
          <SaBusyLabel busy={busy} idle="Update password" busyText="Saving…" />
        </button>
      }
    >
      <form id="sa-change-pw" onSubmit={(e) => void submit(e)}>
        {error ? (
          <div className="sa-error" role="alert">
            {error}
          </div>
        ) : null}
        <div className="sa-field">
          <label className="sa-label" htmlFor="sa-cur-pw">
            Current password
          </label>
          <input
            id="sa-cur-pw"
            className="sa-input"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            required
            disabled={busy}
          />
        </div>
        <div className="sa-field">
          <label className="sa-label" htmlFor="sa-new-pw">
            New password
          </label>
          <input
            id="sa-new-pw"
            className="sa-input"
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            required
            minLength={8}
            disabled={busy}
          />
        </div>
        <div className="sa-field">
          <label className="sa-label" htmlFor="sa-confirm-pw">
            Confirm new password
          </label>
          <input
            id="sa-confirm-pw"
            className="sa-input"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
            minLength={8}
            disabled={busy}
          />
        </div>
      </form>
    </SaModal>
  );
}

function SuperadminGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, refreshProfile, logout } = useSuperadminAuth();
  const isLogin = pathname === '/superadmin/login';
  const [pwDone, setPwDone] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!isLogin && !user) {
      router.replace('/superadmin/login');
    }
    if (isLogin && user) {
      // Always land in the shell; change-password gate blocks if required
      router.replace('/superadmin');
    }
  }, [loading, user, isLogin, router]);

  useEffect(() => {
    setPwDone(false);
  }, [user?.id, user?.must_change_password]);

  if (isLogin) {
    return <>{children}</>;
  }

  // Always keep `children` mounted so Next.js instant-navigation can validate the segment.
  if (loading || !user) {
    return (
      <>
        <div className="sa-root sa-login">
          <div className="sa-loading-inline">
            <span className="sa-guard-loader" aria-hidden />
            Verifying platform credentials…
          </div>
        </div>
        <div hidden aria-hidden>
          {children}
        </div>
      </>
    );
  }

  const mustChange = Boolean(user.must_change_password) && !pwDone;

  return (
    <>
      <SuperAdminShell>{children}</SuperAdminShell>
      <ChangePasswordGate
        open={mustChange}
        onDone={async () => {
          setPwDone(true);
          await refreshProfile();
        }}
      />
      {mustChange ? (
        <div className="sa-attention" style={{ position: 'fixed', bottom: 16, right: 16, zIndex: 70 }}>
          <button type="button" className="sa-btn sa-btn-ghost" onClick={() => void logout()}>
            Sign out instead
          </button>
        </div>
      ) : null}
    </>
  );
}

export default function SuperadminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="sa-root">
      <SuperadminAuthProvider>
        <SuperadminGate>{children}</SuperadminGate>
      </SuperadminAuthProvider>
    </div>
  );
}
