'use client';

import React from 'react';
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
  LogOut,
} from 'lucide-react';
import { useSuperadminAuth } from '@/lib/superadminAuthContext';

const NAV = [
  { href: '/superadmin', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/superadmin/organizations', label: 'Organizations', icon: Building2 },
  { href: '/superadmin/users', label: 'Users', icon: Users },
  { href: '/superadmin/billing', label: 'Billing', icon: Receipt },
  { href: '/superadmin/ai-models', label: 'AI Engine', icon: Cpu },
  { href: '/superadmin/health', label: 'Health', icon: HeartPulse },
  { href: '/superadmin/audit', label: 'Audit Log', icon: ScrollText },
];

export function SuperAdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useSuperadminAuth();

  return (
    <div className="sa-shell">
      <aside className="sa-sidebar">
        <div className="sa-brand">
          <span className="sa-brand-kicker">DriveGuard Platform</span>
          <span className="sa-brand-title">Control Plane</span>
        </div>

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
              >
                <Icon size={16} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="sa-sidebar-foot">
          <div className="sa-user-chip">
            <strong>{user?.name || 'Superadmin'}</strong>
            <span className="sa-mono">{user?.email}</span>
          </div>
          <button type="button" className="sa-btn sa-btn-ghost" onClick={() => logout()}>
            <LogOut size={14} />
            Sign out
          </button>
        </div>
      </aside>

      <main className="sa-main">{children}</main>
    </div>
  );
}
