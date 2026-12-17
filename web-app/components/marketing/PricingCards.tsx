import React from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { PRICING } from '@/lib/marketing';

type Variant = 'preview' | 'full';

function Card({
  plan,
  highlight,
}: {
  plan: {
    name: string;
    price: string;
    period: string;
    blurb: string;
    features: readonly string[];
  };
  highlight?: boolean;
}) {
  return (
    <div
      className={`flex flex-col gap-5 h-full p-7 sm:p-8 border-2 ${
        highlight
          ? 'border-[var(--gl-indigo)] bg-[var(--gl-indigo)] text-white'
          : 'border-black bg-white text-black'
      }`}
    >
      <div className="space-y-2">
        <p
          className={`text-[11px] font-mono uppercase tracking-widest ${
            highlight ? 'text-white/70' : 'text-black/45'
          }`}
        >
          {plan.name}
        </p>
        <div className="flex items-baseline gap-2">
          <span className="font-display text-3xl font-extrabold">{plan.price}</span>
          <span className={`text-xs ${highlight ? 'text-white/70' : 'text-black/50'}`}>
            {plan.period}
          </span>
        </div>
        <p className={`text-sm leading-relaxed ${highlight ? 'text-white/80' : 'text-black/60'}`}>
          {plan.blurb}
        </p>
      </div>
      <ul className="space-y-2.5 flex-1">
        {plan.features.map((f) => (
          <li key={f} className="flex gap-2.5 text-sm">
            <Check
              size={16}
              className={`mt-0.5 shrink-0 ${highlight ? 'text-white' : 'text-[var(--gl-indigo)]'}`}
            />
            <span>{f}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PricingCards({ variant = 'full' }: { variant?: Variant }) {
  return (
    <div className="space-y-12">
      <div id="personal" className="space-y-5 scroll-mt-28">
        <h3 className="font-display text-2xl font-bold text-black">Personal Driver</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card plan={PRICING.personal.free} />
          <Card plan={PRICING.personal.pro} highlight />
        </div>
      </div>

      <div id="fleet" className="space-y-5 scroll-mt-28">
        <h3 className="font-display text-2xl font-bold text-black">Fleet Manager</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card plan={PRICING.fleet.free} />
          <Card plan={PRICING.fleet.pro} highlight />
        </div>
      </div>

      {variant === 'preview' ? (
        <div className="pt-2">
          <Link href="/pricing" className="gl-link font-semibold">
            Full pricing details →
          </Link>
        </div>
      ) : (
        <p className="text-sm text-black/55 leading-relaxed max-w-2xl">
          Pro unlocks via invoice verification in the mobile app — not card checkout on this site.
          Contact us for pilots and seat counts.
        </p>
      )}
    </div>
  );
}
