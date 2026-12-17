'use client';

import React, { useState } from 'react';
import { SUPPORT_EMAIL, buildMailto } from '@/lib/marketing';
import { Logo } from '@/components/ui/Logo';
import { GuardLine } from '@/components/marketing/GuardLine';

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000').replace(/\/$/, '');

export default function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle');
  const [detail, setDetail] = useState('');

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('sending');
    setDetail('');

    try {
      const res = await fetch(`${API_BASE}/api/public/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          message: message.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(typeof data.detail === 'string' ? data.detail : 'Unable to send message.');
      }
      setStatus('ok');
      setDetail(
        data.mode === 'log_fallback'
          ? 'Message received (email logged on server — SMTP not configured). We will follow up if contact details are valid.'
          : 'Message sent. We will get back to you soon.',
      );
      setName('');
      setEmail('');
      setMessage('');
    } catch (err) {
      const subject = `DriveGuard contact from ${name.trim() || 'website visitor'}`;
      const body = `Name: ${name.trim()}\nEmail: ${email.trim()}\n\n${message.trim()}`;
      window.location.href = buildMailto(subject, body);
      setStatus('error');
      setDetail(
        err instanceof Error
          ? `${err.message} Opened your email client as a fallback.`
          : 'Opened your email client as a fallback.',
      );
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16">
        <div className="lg:col-span-5 space-y-6">
          <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--gl-indigo)] font-semibold">
            Contact
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-black">
            Talk to the DriveGuard team
          </h1>
          <GuardLine tone="indigo" />
          <p className="text-black/60 leading-relaxed text-lg">
            Questions about Personal vs Fleet, Pro unlock, pilots, or demos? Send a message or email
            us directly.
          </p>

          <div className="border-2 border-black p-6 space-y-4 bg-white">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-widest text-black/40 mb-1">
                Support email
              </p>
              <a href={`mailto:${SUPPORT_EMAIL}`} className="gl-link font-semibold break-all">
                {SUPPORT_EMAIL}
              </a>
            </div>
            <Logo variant="horizontal" color="black" size="sm" />
          </div>
        </div>

        <div className="lg:col-span-7">
          <form onSubmit={onSubmit} className="border-2 border-black bg-white p-6 sm:p-8 space-y-5">
            <div className="space-y-2">
              <label htmlFor="name" className="text-sm font-semibold text-black">
                Name
              </label>
              <input
                id="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full border-2 border-black px-4 py-3 text-black bg-white outline-none focus:border-[var(--gl-indigo)]"
                autoComplete="name"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="email" className="text-sm font-semibold text-black">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full border-2 border-black px-4 py-3 text-black bg-white outline-none focus:border-[var(--gl-indigo)]"
                autoComplete="email"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="message" className="text-sm font-semibold text-black">
                Message
              </label>
              <textarea
                id="message"
                required
                rows={6}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full border-2 border-black px-4 py-3 text-black bg-white outline-none focus:border-[var(--gl-indigo)] resize-y min-h-[9rem]"
              />
            </div>

            <button
              type="submit"
              disabled={status === 'sending'}
              className="gl-btn-primary w-full sm:w-auto disabled:opacity-60"
            >
              {status === 'sending' ? 'Sending…' : 'Send message'}
            </button>

            {detail ? (
              <p
                className={`text-sm leading-relaxed ${
                  status === 'ok' ? 'text-[var(--gl-indigo)]' : 'text-black/60'
                }`}
                role="status"
              >
                {detail}
              </p>
            ) : null}
          </form>
        </div>
      </div>
    </div>
  );
}
