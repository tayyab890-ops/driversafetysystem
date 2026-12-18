import React from 'react';

/** Soft accent stroke used as the Guard Line motif */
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
      <span className={`h-1.5 w-16 sm:w-24 rounded-full ${stroke}`} />
      <span className={`h-1.5 w-1.5 rounded-full ${stroke}`} />
      <span className={`h-[2px] flex-1 max-w-[12rem] rounded-full opacity-40 ${stroke}`} />
    </div>
  );
}

/** Soft frame around brand marks / previews */
export function GuardFrame({
  children,
  className = '',
  tone = 'black',
}: {
  children: React.ReactNode;
  className?: string;
  tone?: 'black' | 'white' | 'indigo';
}) {
  const ring =
    tone === 'white'
      ? 'ring-white/30'
      : tone === 'indigo'
        ? 'ring-[var(--gl-indigo)]/35'
        : 'ring-black/10';

  return (
    <div className={`relative ${className}`}>
      <div className={`absolute -inset-2 rounded-[1.75rem] ring-1 ${ring} opacity-90`} aria-hidden />
      <div className="relative">{children}</div>
    </div>
  );
}
