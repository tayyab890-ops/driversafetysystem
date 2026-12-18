'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useSuperadminAuth } from '@/lib/superadminAuthContext';
import { SaBusyLabel } from '../components/SaModal';

export default function SuperadminLoginPage() {
  const { login } = useSuperadminAuth();
  const router = useRouter();
  const [email, setEmail] = useState('superadmin@driveguard.ai');
  const [password, setPassword] = useState('PlatformRoot2026!');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }
    setLoading(true);
    try {
      await login(email.trim(), password);
      router.replace('/superadmin');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sa-login">
      <div className="sa-login-watermark" aria-hidden>
        <Image src="/brand/white/icon.png" alt="" width={420} height={420} priority />
      </div>

      <div className="sa-login-card">
        <Image
          src="/brand/white/logo-horizontal.png"
          alt="DriveGuard AI"
          width={220}
          height={40}
          className="sa-login-logo"
          priority
        />
        <p className="sa-brand-kicker" style={{ margin: 0 }}>
          Restricted · Platform operators
        </p>
        <h1>Control Plane</h1>
        <p className="sa-sub">
          Superadmin console for tenant governance, billing verification, and AI engine control.
          Isolated from fleet and driver accounts.
        </p>

        {error ? <div className="sa-error" style={{ marginBottom: 12 }} role="alert">{error}</div> : null}

        <form onSubmit={onSubmit}>
          <div className="sa-field">
            <label className="sa-label" htmlFor="sa-email">
              Platform email
            </label>
            <input
              id="sa-email"
              className="sa-input"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              required
              disabled={loading}
            />
          </div>

          <div className="sa-field">
            <label className="sa-label" htmlFor="sa-password">
              Password
            </label>
            <div style={{ position: 'relative' }}>
              <input
                id="sa-password"
                className="sa-input"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                required
                disabled={loading}
                style={{ paddingRight: 42 }}
              />
              <button
                type="button"
                className="sa-btn sa-btn-ghost"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                style={{
                  position: 'absolute',
                  right: 4,
                  top: 4,
                  padding: '0.4rem',
                  border: 'none',
                }}
              >
                {showPassword ? <EyeOff size={14} aria-hidden /> : <Eye size={14} aria-hidden />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className={`sa-btn sa-btn-primary${loading ? ' sa-btn-busy' : ''}`}
            disabled={loading}
            style={{ width: '100%', marginTop: 8, padding: '0.8rem' }}
          >
            <SaBusyLabel
              busy={loading}
              idle={
                <>
                  Enter Control Plane
                  <ArrowRight size={15} aria-hidden />
                </>
              }
              busyText="Authenticating…"
            />
          </button>
        </form>

        <p className="sa-muted" style={{ marginTop: 16, marginBottom: 0 }}>
          Fleet managers and drivers use the standard web login. Mobile apps do not include
          Superadmin access.
        </p>
      </div>
    </div>
  );
}
