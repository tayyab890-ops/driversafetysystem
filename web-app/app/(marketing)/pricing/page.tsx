import type { Metadata } from 'next';
import Link from 'next/link';
import { PricingCards } from '@/components/marketing/PricingCards';
import { StoreButtons } from '@/components/marketing/StoreButtons';
import { GuardLine } from '@/components/marketing/GuardLine';

export const metadata: Metadata = {
  title: 'Pricing',
  description:
    'DriveGuard AI pricing for Personal Driver and Fleet Manager — Free tiers and Pro via invoice.',
};

export default function PricingPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24 space-y-14">
      <header className="max-w-2xl space-y-4">
        <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--gl-indigo)] font-semibold">
          Pricing
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-black">
          Free to start. Pro by invoice.
        </h1>
        <GuardLine tone="indigo" />
        <p className="text-black/60 text-lg leading-relaxed">
          Personal and Fleet are separate account modes. Unlock Pro in the mobile app after invoice
          verification — not card checkout on this site.
        </p>
      </header>

      <PricingCards variant="full" />

      <section className="border-2 border-black p-8 sm:p-10 flex flex-col md:flex-row gap-8 items-start md:items-center justify-between bg-[var(--gl-indigo)] text-white">
        <div className="space-y-2">
          <h2 className="font-display text-2xl font-bold">Ready to try DriveGuard?</h2>
          <p className="text-white/80 text-sm max-w-md">
            Download the app, or{' '}
            <Link href="/contact" className="underline font-semibold">
              contact us
            </Link>{' '}
            about pilots and fleet seats.
          </p>
        </div>
        <StoreButtons size="md" />
      </section>
    </div>
  );
}
