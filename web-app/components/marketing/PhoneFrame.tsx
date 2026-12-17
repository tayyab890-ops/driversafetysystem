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
      ? 'bg-white border-black text-black'
      : tone === 'indigo'
        ? 'bg-[var(--gl-indigo)] border-white/30 text-white'
        : 'bg-black border-white/25 text-white';

  return (
    <div
      className={`relative mx-auto w-[210px] sm:w-[230px] rounded-[2rem] border-[3px] ${shell} shadow-[0_24px_60px_-20px_rgba(0,0,0,0.55)] ${className}`}
    >
      <div className="absolute top-2 left-1/2 -translate-x-1/2 h-4 w-20 rounded-full bg-black/40 z-10" />
      <div className="aspect-[9/19] rounded-[1.65rem] overflow-hidden flex flex-col">
        <div className="flex-1 flex flex-col items-center justify-center gap-3 px-5 text-center">
          <div
            className={`h-10 w-10 border-2 ${tone === 'light' ? 'border-black' : 'border-white'} [clip-path:polygon(20%_0,100%_0,100%_80%,80%_100%,0_100%,0_20%)]`}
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
