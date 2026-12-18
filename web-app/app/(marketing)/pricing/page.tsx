import type { Metadata } from 'next';
import Link from 'next/link';
import { PricingCards } from '@/components/marketing/PricingCards';
import { StoreButtons } from '@/components/marketing/StoreButtons';
import { PageHero } from '@/components/marketing/PageHero';

export const metadata: Metadata = {
  title: 'Pricing',
  description:
    'DriveGuard AI pricing for Personal Driver and Fleet Manager — Free tiers and Pro via invoice.',
};

export default function PricingPage() {
  return (
    <>
      <PageHero
        eyebrow="Pricing"
        title="Free to start. Pro by invoice."
        lede="Personal and Fleet are separate account modes. Unlock Pro in the mobile app after invoice verification — not card checkout on this site."
      />

      <section className="gl-band-mist py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-14">
          <PricingCards variant="full" />

          <div className="gl-surface-indigo p-8 sm:p-10 flex flex-col md:flex-row gap-8 items-start md:items-center justify-between">
            <div className="space-y-2">
              <h2 className="font-display text-2xl font-bold">Ready to try DriveGuard?</h2>
              <p className="text-white/80 text-sm max-w-md">
                Download the app, or{' '}
                <Link href="/contact" className="underline font-semibold text-white">
                  contact us
                </Link>{' '}
                about pilots and fleet seats.
              </p>
            </div>
            <StoreButtons size="md" />
          </div>
        </div>
      </section>
    </>
  );
}
