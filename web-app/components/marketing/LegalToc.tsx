'use client';

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

export function LegalToc({
  items,
}: {
  items: readonly { href: string; label: string }[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <nav className="gl-surface overflow-hidden">
      <button
        type="button"
        className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left lg:cursor-default"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <p className="text-[11px] font-mono uppercase tracking-widest text-black/45">On this page</p>
        <ChevronDown
          size={18}
          className={`lg:hidden text-black transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      <div className={`${open ? 'block' : 'hidden'} lg:block px-5 pb-5`}>
        <ul className="space-y-2 max-h-[70vh] overflow-y-auto lg:sticky lg:top-24">
          {items.map((item) => (
            <li key={item.href}>
              <a
                href={item.href}
                className="text-sm text-black/60 hover:text-[var(--gl-indigo)] transition-colors"
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
