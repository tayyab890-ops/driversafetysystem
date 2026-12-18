import React from 'react';

export function PhoneFrame({
  label,
  tone = 'dark',
  className = '',
}: {
  label: string;
  tone?: 'dark' | 'indigo' | 'light';
  className?: string;
}) {
  const shell =
    tone === 'light'
      ? 'bg-white text-black ring-1 ring-black/10'
      : tone === 'indigo'
        ? 'bg-[var(--gl-indigo)] text-white ring-1 ring-white/20'
        : 'bg-black text-white ring-1 ring-white/15';

  return (
    <div
      className={`relative mx-auto w-[210px] sm:w-[230px] rounded-[2rem] ${shell} shadow-[0_28px_64px_-24px_rgba(0,0,0,0.55)] ${className}`}
    >
      <div className="absolute top-2.5 left-1/2 -translate-x-1/2 h-4 w-20 rounded-full bg-black/35 z-10" />
      <div className="aspect-[9/19] rounded-[2rem] overflow-hidden flex flex-col">
        <div className="flex-1 flex flex-col items-center justify-center gap-3 px-5 text-center">
          <div
            className={`h-10 w-10 rounded-xl ${
              tone === 'light' ? 'bg-black/8 ring-1 ring-black/15' : 'bg-white/12 ring-1 ring-white/25'
            }`}
            aria-hidden
          />
          <p className="text-[10px] uppercase tracking-[0.2em] opacity-70">App preview</p>
          <p className="font-display text-sm font-semibold leading-snug">{label}</p>
          <p className="text-[11px] opacity-60 leading-relaxed">
            Screenshot placeholder — real cabin UI TBD
          </p>
        </div>
      </div>
    </div>
  );
}
