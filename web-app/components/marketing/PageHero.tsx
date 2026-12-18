import React from 'react';
import { GuardLine } from '@/components/marketing/GuardLine';
import { Watermark } from '@/components/marketing/Watermark';

type Tone = 'night' | 'dusk';

/**
 * Compact night-gradient hero for inner marketing pages.
 * Matches the landing hero language without duplicating the full landing composition.
 */
export function PageHero({
  eyebrow,
  title,
  lede,
  tone = 'night',
  children,
}: {
  eyebrow: string;
  title: React.ReactNode;
  lede?: React.ReactNode;
  tone?: Tone;
  children?: React.ReactNode;
}) {
  const band = tone === 'dusk' ? 'gl-band-dusk' : 'gl-band-night';

  return (
    <section className={`relative ${band}`}>
      <Watermark mark="icon" color="white" opacity={0.05} crop="right" />
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-28 sm:pt-32 pb-14 sm:pb-16">
        <div className="max-w-2xl space-y-5">
          <p className="gl-eyebrow gl-eyebrow-light">{eyebrow}</p>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.08]">
            {title}
          </h1>
          <GuardLine tone="indigo" />
          {lede ? <div className="text-base sm:text-lg text-white/70 leading-relaxed">{lede}</div> : null}
          {children}
        </div>
      </div>
    </section>
  );
}
