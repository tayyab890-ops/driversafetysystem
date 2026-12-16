'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { superadminApi, SuperadminProfile } from '@/lib/superadminApi';

interface SuperadminAuthContextType {
  user: SuperadminProfile | null;
  loading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<SuperadminProfile>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<SuperadminProfile | null>;
}

const SuperadminAuthContext = createContext<SuperadminAuthContextType | undefined>(undefined);

export function SuperadminAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SuperadminProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const restore = useCallback(async () => {
    try {
      if (superadminApi.hasToken()) {
        const profile = await superadminApi.me();
        setUser(profile);
        setError(null);
        return profile;
      }
      const refreshed = await superadminApi.refreshToken();
      if (refreshed) {
        const profile = await superadminApi.me();
        setUser(profile);
        setError(null);
        return profile;
      }
      setUser(null);
      return null;
    } catch {
      superadminApi.clearTokens();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    restore();
  }, [restore]);

  const login = useCallback(async (email: string, password: string) => {
    setError(null);
    const res = await superadminApi.login(email.trim(), password);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await superadminApi.logout();
    } finally {
      setUser(null);
      setError(null);
      router.push('/superadmin/login');
    }
  }, [router]);

  const refreshProfile = useCallback(async () => {
    try {
      const profile = await superadminApi.me();
      setUser(profile);
      return profile;
    } catch {
      return null;
    }
  }, []);

  return (
    <SuperadminAuthContext.Provider
      value={{ user, loading, error, login, logout, refreshProfile }}
    >
      {children}
    </SuperadminAuthContext.Provider>
  );
}

export function useSuperadminAuth(): SuperadminAuthContextType {
  const ctx = useContext(SuperadminAuthContext);
  if (!ctx) {
    throw new Error('useSuperadminAuth must be used within SuperadminAuthProvider');
  }
  return ctx;
}
