import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Logo } from '@/components/ui/Logo';
import { StoreButtons } from '@/components/marketing/StoreButtons';
import { SUPPORT_EMAIL } from '@/lib/marketing';

const COLUMNS = [
  {
    title: 'Product',
    links: [
      { href: '/#product', label: 'Personal & Fleet' },
      { href: '/#features', label: 'Safety modules' },
      { href: '/#how-it-works', label: 'How it works' },
      { href: '/#download', label: 'Download app' },
      { href: '/pricing', label: 'Pricing plans' },
    ],
  },
  {
    title: 'Company',
    links: [
      { href: '/about', label: 'About DriveGuard' },
      { href: '/contact', label: 'Contact' },
      { href: '/about#mission', label: 'Mission' },
      { href: '/about#team', label: 'Team' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { href: '/terms', label: 'Terms of Use' },
      { href: '/privacy', label: 'Privacy Policy' },
      { href: '/account-deletion', label: 'Account deletion' },
      { href: '/privacy#biometric', label: 'Camera & biometric' },
    ],
  },
  {
    title: 'Resources',
    links: [
      { href: '/#faq', label: 'FAQ' },
      { href: '/pricing#personal', label: 'Personal plans' },
      { href: '/pricing#fleet', label: 'Fleet plans' },
      { href: `mailto:${SUPPORT_EMAIL}`, label: SUPPORT_EMAIL },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-auto relative overflow-hidden bg-black text-white">
      <div className="pointer-events-none absolute -right-8 bottom-0 opacity-[0.06]" aria-hidden>
        <Image
          src="/brand/white/wordmark.png"
          alt=""
          width={620}
          height={160}
          className="h-40 sm:h-42 w-auto object-contain -translate-x-5 translate-y-1/12"
        />
      </div>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-16 pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10">
          <div className="lg:col-span-4 space-y-5">
            <Logo variant="horizontal" color="white" size="lg" />
            <p className="text-sm text-white/65 max-w-sm leading-relaxed">
              DriveGuard AI is mobile-first cabin safety for personal drivers and fleet managers —
              fatigue, distraction, phone detection, and threat candidates with human verification.
            </p>
            <div className="pt-2">
              <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-white/40 mb-4">
                Get the app
              </p>
              <StoreButtons size="md" />
            </div>
          </div>

          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-8">
            {COLUMNS.map((col) => (
              <div key={col.title} className="space-y-4">
                <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-white/40">
                  {col.title}
                </p>
                <ul className="space-y-2.5">
                  {col.links.map((link) => (
                    <li key={link.href + link.label}>
                      {link.href.startsWith('mailto:') ? (
                        <a
                          href={link.href}
                          className="text-sm text-white/65 hover:text-white transition-colors break-all"
                        >
                          {link.label}
                        </a>
                      ) : (
                        <Link
                          href={link.href}
                          className="text-sm text-white/65 hover:text-white transition-colors"
                        >
                          {link.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-14 pt-6 border-t border-white/15 flex flex-col md:flex-row gap-4 md:items-center md:justify-between text-xs text-white/45">
          <p>© 2026 DriveGuard AI. All rights reserved.</p>
          {/* <p className="max-w-xl md:text-right leading-relaxed">
            Marketing, legal, and platform administration only. Driver and fleet workspaces live in
            the mobile app. App Store® and Google Play™ are trademarks of their respective owners.
          </p> */}
        </div>
      </div>
    </footer>
  );
}
