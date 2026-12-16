'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Shield, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useSuperadminAuth } from '@/lib/superadminAuthContext';

export default function SuperadminLoginPage() {
  const { login } = useSuperadminAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
      <div className="sa-login-card">
        <div className="sa-brand-kicker" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Shield size={14} />
          Restricted Access
        </div>
        <h1>Platform Control</h1>
        <p className="sa-sub">
          Superadmin console for tenant governance, billing verification, and AI engine control.
          This portal is isolated from fleet and driver accounts.
        </p>

        {error && <div className="sa-error" style={{ marginBottom: 12 }}>{error}</div>}

        <form onSubmit={onSubmit}>
          <div className="sa-field">
            <label className="sa-label" htmlFor="sa-email">Platform email</label>
            <input
              id="sa-email"
              className="sa-input"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="superadmin@driveguard.ai"
              required
            />
          </div>

          <div className="sa-field">
            <label className="sa-label" htmlFor="sa-password">Access key</label>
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
                {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="sa-btn sa-btn-primary"
            disabled={loading}
            style={{ width: '100%', marginTop: 8, padding: '0.8rem' }}
          >
            {loading ? 'Authenticating…' : (
              <>
                Enter Control Plane
                <ArrowRight size={15} />
              </>
            )}
          </button>
        </form>

        <p className="sa-muted" style={{ marginTop: 16, marginBottom: 0 }}>
          Fleet Managers and Drivers must use the standard web login. Mobile apps do not include
          Superadmin access.
        </p>
      </div>
    </div>
  );
}
