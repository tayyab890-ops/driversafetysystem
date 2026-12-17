'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Info, ExternalLink, X } from 'lucide-react';

export type ConfigGuide = {
  summary: string;
  recommended?: string;
  lowerMeans?: string;
  higherMeans?: string;
  range?: string;
  link?: { href: string; label: string };
  tips?: string[];
};

export function ConfigInfoTip({ guide, label }: { guide: ConfigGuide; label: string }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="sa-info-tip" ref={rootRef}>
      <button
        type="button"
        className="sa-info-btn"
        aria-label={`About ${label}`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Info size={13} />
      </button>
      {open && (
        <div className="sa-info-popover" role="dialog" aria-label={`${label} guide`}>
          <div className="sa-info-popover-head">
            <strong>{label}</strong>
            <button type="button" className="sa-info-close" onClick={() => setOpen(false)} aria-label="Close">
              <X size={14} />
            </button>
          </div>
          <p>{guide.summary}</p>
          {guide.recommended && (
            <div className="sa-info-row">
              <span>Recommended</span>
              <code>{guide.recommended}</code>
            </div>
          )}
          {guide.range && (
            <div className="sa-info-row">
              <span>Valid range</span>
              <code>{guide.range}</code>
            </div>
          )}
          {guide.lowerMeans && (
            <div className="sa-info-row">
              <span>Lower</span>
              <em>{guide.lowerMeans}</em>
            </div>
          )}
          {guide.higherMeans && (
            <div className="sa-info-row">
              <span>Higher</span>
              <em>{guide.higherMeans}</em>
            </div>
          )}
          {guide.tips && guide.tips.length > 0 && (
            <ul className="sa-info-tips">
              {guide.tips.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
          {guide.link && (
            <a
              href={guide.link.href}
              target="_blank"
              rel="noreferrer"
              className="sa-btn sa-btn-ghost"
              style={{ marginTop: 8, width: '100%' }}
            >
              <ExternalLink size={13} />
              {guide.link.label}
            </a>
          )}
        </div>
      )}
    </div>
  );
}
