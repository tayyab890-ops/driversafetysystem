'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  SuperadminAuthProvider,
  useSuperadminAuth,
} from '@/lib/superadminAuthContext';
import { SuperAdminShell } from '@/components/superadmin/SuperAdminShell';
import './sa.css';

function SuperadminGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading } = useSuperadminAuth();
  const isLogin = pathname === '/superadmin/login';

  useEffect(() => {
    if (loading) return;
    if (!isLogin && !user) {
      router.replace('/superadmin/login');
    }
    if (isLogin && user) {
      router.replace('/superadmin');
    }
  }, [loading, user, isLogin, router]);

  if (isLogin) {
    return <>{children}</>;
  }

  if (loading || !user) {
    return (
      <div className="sa-root sa-login">
        <div className="sa-muted sa-mono">Verifying platform credentials…</div>
      </div>
    );
  }

  return <SuperAdminShell>{children}</SuperAdminShell>;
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
