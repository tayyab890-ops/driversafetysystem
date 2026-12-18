'use client';

import React from 'react';
import Image from 'next/image';
import { STORE_LINKS, hasStoreLink } from '@/lib/marketing';

type Size = 'md' | 'lg';

const BADGES = [
  {
    key: 'ios',
    href: () => STORE_LINKS.appStore,
    label: 'Download on the App Store',
    eyebrow: 'Download on the',
    title: 'App Store',
    src: '/brand/stores/apple.png',
    invertIcon: true,
  },
  {
    key: 'play',
    href: () => STORE_LINKS.playStore,
    label: 'Get it on Google Play',
    eyebrow: 'GET IT ON',
    title: 'Google Play',
    src: '/brand/stores/google-play.png',
    invertIcon: false,
  },
  {
    key: 'apk',
    href: () => STORE_LINKS.androidApk,
    label: 'Download Android APK',
    eyebrow: 'DIRECT DOWNLOAD',
    title: 'Android APK',
    src: '/brand/stores/android.png',
    invertIcon: false,
  },
] as const;

function BadgeFace({
  eyebrow,
  title,
  src,
  size,
  invertIcon,
}: {
  eyebrow: string;
  title: string;
  src: string;
  size: Size;
  invertIcon: boolean;
}) {
  const icon = size === 'lg' ? 28 : 24;
  const pad = size === 'lg' ? 'px-4 py-2.5' : 'px-3.5 py-2';

  return (
    <span
      className={`inline-flex items-center gap-3 ${pad} bg-black/90 text-white ring-1 ring-white/20 rounded-xl min-w-[10.5rem] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.65)]`}
    >
      <Image
        src={src}
        alt=""
        width={icon}
        height={icon}
        className={`object-contain rounded-md shrink-0 ${invertIcon ? 'invert' : ''}`}
      />
      <span className="text-left leading-tight">
        <span className="block text-[9px] uppercase tracking-wider text-white/70">{eyebrow}</span>
        <span className="block text-sm font-semibold">{title}</span>
      </span>
    </span>
  );
}

export function StoreButtons({
  size = 'md',
  className = '',
}: {
  size?: Size;
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`}>
      {BADGES.map((item) => {
        const href = item.href();
        const ready = hasStoreLink(href);
        const face = (
          <BadgeFace
            eyebrow={item.eyebrow}
            title={item.title}
            src={item.src}
            size={size}
            invertIcon={item.invertIcon}
          />
        );

        if (!ready) {
          return (
            <span
              key={item.key}
              className="relative opacity-50 grayscale cursor-not-allowed"
              title={`${item.label} — set NEXT_PUBLIC_* URL`}
            >
              {face}
              <span className="absolute -bottom-5 left-0 text-[10px] uppercase tracking-wider text-current opacity-70">
                Coming soon
              </span>
            </span>
          );
        }

        return (
          <a
            key={item.key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block transition-transform hover:-translate-y-0.5"
            aria-label={item.label}
          >
            {face}
          </a>
        );
      })}
    </div>
  );
}
