'use client';

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

type SaModalProps = {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Side drawer (default) or centered dialog */
  variant?: 'drawer' | 'dialog';
  /** Prevent Esc / backdrop close while a mutation is in flight */
  closeDisabled?: boolean;
};

export function SaModal({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  variant = 'drawer',
  closeDisabled = false,
}: SaModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previouslyFocused.current = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const focusable = panel?.querySelector<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    focusable?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !closeDisabled) {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const nodes = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previouslyFocused.current?.focus?.();
    };
  }, [open, onClose, closeDisabled]);

  if (!open) return null;

  return (
    <div
      className={`sa-overlay${variant === 'dialog' ? ' sa-overlay-center' : ''}`}
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !closeDisabled) onClose();
      }}
    >
      <div
        ref={panelRef}
        className={variant === 'dialog' ? 'sa-modal' : 'sa-drawer'}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className={variant === 'dialog' ? 'sa-modal-header' : 'sa-drawer-header'}>
          <div>
            <h2 id={titleId}>{title}</h2>
            {subtitle ? (
              <p className="sa-muted" style={{ margin: '4px 0 0', fontSize: '0.8rem' }}>
                {subtitle}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            className="sa-btn sa-btn-ghost"
            onClick={onClose}
            aria-label="Close"
            disabled={closeDisabled}
          >
            <X size={16} aria-hidden />
          </button>
        </div>
        <div className={variant === 'dialog' ? 'sa-modal-body' : 'sa-drawer-body'}>{children}</div>
        {footer ? (
          <div className={variant === 'dialog' ? 'sa-modal-footer' : 'sa-drawer-footer'}>
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function SaBusyLabel({
  busy,
  idle,
  busyText = 'Working…',
}: {
  busy: boolean;
  idle: React.ReactNode;
  busyText?: string;
}) {
  if (!busy) return <>{idle}</>;
  return (
    <>
      <span className="sa-guard-loader" aria-hidden />
      {busyText}
    </>
  );
}
