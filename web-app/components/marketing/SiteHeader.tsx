'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { Logo } from '@/components/ui/Logo';

const NAV = [
  { href: '/#product', label: 'Product' },
  { href: '/#features', label: 'Features' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // White logo/nav only over the dark landing hero. Inner pages are light from the top.
  const isHome = pathname === '';
  const onDarkHero = !isHome && !scrolled;
  // Drawer sits on white — always use dark link chrome while open.
  const lightChrome = !onDarkHero || open;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const linkClass = (href: string) => {
    const active = href.startsWith('/#')
      ? pathname === '/'
      : pathname === href || pathname.startsWith(`${href}/`);
    if (lightChrome) {
      return `text-sm font-semibold tracking-tight transition-colors ${
        active ? 'text-black' : 'text-black/55 hover:text-black'
      }`;
    }
    return `text-sm font-semibold tracking-tight transition-colors ${
      active ? 'text-white' : 'text-white/55 hover:text-white'
    }`;
  };

  return (
    <header
      className={`fixed w-full top-0 z-50 border-b transition-[height,background-color,border-color] duration-300 backdrop-blur-md ${
        lightChrome
          ? 'border-black/8 bg-white/75 shadow-[0_8px_30px_-18px_rgba(15,23,42,0.35)]'
          : 'border-transparent bg-transparent'
      }`}
    >
      <div
        className={`max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-4 transition-[height] duration-300 ${
          lightChrome ? 'h-14' : 'h-[4.5rem]'
        }`}
      >
        <Link href="/" className="shrink-0" onClick={() => setOpen(false)} aria-label="DriveGuard AI home">
          {lightChrome ? (
            <Logo variant="horizontal" color="black" size="md" priority />
          ) : (
            <Logo variant="horizontal" color="white" size="lg" priority />
          )}
        </Link>

        <nav className="hidden lg:flex items-center gap-8">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className={linkClass(item.href)}>
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden lg:flex items-center gap-3">
          <Link href="/#download" className="gl-btn-primary text-sm">
            Get the App
          </Link>
        </div>

        <div className="flex lg:hidden items-center gap-2">
          <button
            type="button"
            aria-label={open ? 'Close menu' : 'Open menu'}
            className={`p-2.5 rounded-xl ring-1 ${
              lightChrome ? 'ring-black/15 text-black bg-white/70' : 'ring-white/25 text-white bg-white/5'
            }`}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {open ? (
        <div className="lg:hidden border-t border-black/8 bg-white/95 backdrop-blur-md px-4 py-5 space-y-1">
          <div className="pb-4">
            <Logo variant="horizontal" color="black" size="md" />
          </div>
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`block py-3 ${linkClass(item.href)}`}
              onClick={() => setOpen(false)}
            >
              {item.label}
            </Link>
          ))}
          <Link
            href="/#download"
            onClick={() => setOpen(false)}
            className="mt-3 block text-center gl-btn-primary"
          >
            Get the App
          </Link>
        </div>
      ) : null}
    </header>
  );
}
