import React from 'react';

/** Thick stroke / cut-gap divider used as the Guard Line motif */
export function GuardLine({
  tone = 'black',
  className = '',
}: {
  tone?: 'black' | 'white' | 'indigo';
  className?: string;
}) {
  const stroke =
    tone === 'white' ? 'bg-white' : tone === 'indigo' ? 'bg-[var(--gl-indigo)]' : 'bg-black';

  return (
    <div className={`flex items-center gap-3 ${className}`} aria-hidden>
      <span className={`h-1.5 w-16 sm:w-24 ${stroke}`} />
      <span className={`h-1.5 w-1.5 rotate-45 ${stroke}`} />
      <span className={`h-[2px] flex-1 max-w-[12rem] opacity-40 ${stroke}`} />
    </div>
  );
}

/** Shield-outline frame used around phones / brand marks */
export function GuardFrame({
  children,
  className = '',
  tone = 'black',
}: {
  children: React.ReactNode;
  className?: string;
  tone?: 'black' | 'white' | 'indigo';
}) {
  const border =
    tone === 'white'
      ? 'border-white'
      : tone === 'indigo'
        ? 'border-[var(--gl-indigo)]'
        : 'border-black';

  return (
    <div className={`relative ${className}`}>
      <div
        className={`absolute -inset-2 border-[3px] ${border} opacity-90 [clip-path:polygon(12%_0,100%_0,100%_88%,88%_100%,0_100%,0_12%)]`}
        aria-hidden
      />
      <div className="relative">{children}</div>
    </div>
  );
}
