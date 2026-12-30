'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Building2,
  Users,
  Receipt,
  Cpu,
  HeartPulse,
  ScrollText,
  Cctv,
  LogOut,
} from 'lucide-react';
import { useSuperadminAuth } from '@/lib/superadminAuthContext';

const NAV = [
  { href: '/superadmin', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/superadmin/organizations', label: 'Organizations', icon: Building2 },
  { href: '/superadmin/users', label: 'Users', icon: Users },
  { href: '/superadmin/billing', label: 'Billing', icon: Receipt },
  { href: '/superadmin/ai-models', label: 'AI Engine', icon: Cpu },
  { href: '/superadmin/dvr', label: 'DVR Monitoring', icon: Cctv },
  { href: '/superadmin/health', label: 'Health', icon: HeartPulse },
  { href: '/superadmin/audit', label: 'Audit Log', icon: ScrollText },
];

export function SuperAdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useSuperadminAuth();

  return (
    <div className="sa-shell">
      <aside className="sa-sidebar">
        <Link href="/superadmin" className="sa-brand" aria-label="DriveGuard Control Plane">
          <Image
            src="/brand/white/icon.png"
            alt=""
            width={32}
            height={32}
            className="sa-brand-mark"
            priority
          />
          <span className="sa-brand-text">
            <span className="sa-brand-kicker">DriveGuard</span>
            <span className="sa-brand-title">Control Plane</span>
          </span>
        </Link>

        <nav className="sa-nav" aria-label="Superadmin navigation">
          {NAV.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={active ? 'active' : undefined}
                title={item.label}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={16} aria-hidden />
                <span className="sa-nav-label">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="sa-sidebar-foot">
          <div className="sa-user-chip">
            <strong>{user?.name || 'Superadmin'}</strong>
            <span className="sa-mono">{user?.email}</span>
          </div>
          <button type="button" className="sa-btn sa-btn-ghost" onClick={() => void logout()}>
            <LogOut size={14} aria-hidden />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <main className="sa-main">
        <div className="sa-mobile-bar">
          <div>
            <strong style={{ display: 'block', fontFamily: 'var(--sa-display)', fontSize: '0.9rem' }}>
              {user?.name || 'Superadmin'}
            </strong>
            <span className="sa-mono sa-muted" style={{ fontSize: '0.72rem' }}>
              {user?.email}
            </span>
          </div>
          <button
            type="button"
            className="sa-btn sa-btn-ghost"
            onClick={() => void logout()}
            aria-label="Sign out"
          >
            <LogOut size={14} />
          </button>
        </div>
        {children}
      </main>
    </div>
  );
}
