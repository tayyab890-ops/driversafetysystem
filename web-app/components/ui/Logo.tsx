import React from 'react';
import Image from 'next/image';

export type LogoVariant = 'icon' | 'wordmark' | 'horizontal' | 'stacked';
export type LogoColor = 'black' | 'white' | 'indigo';
export type LogoSize = 'sm' | 'md' | 'lg' | 'xl' | 'hero';

interface LogoProps {
  className?: string;
  size?: LogoSize;
  variant?: LogoVariant;
  color?: LogoColor;
  priority?: boolean;
}

const FILE: Record<LogoVariant, string> = {
  icon: 'icon.png',
  wordmark: 'wordmark.png',
  horizontal: 'logo-horizontal.png',
  stacked: 'logo-stacked.png',
};

const SIZE_MAP: Record<
  LogoVariant,
  Record<LogoSize, { width: number; height: number; className: string }>
> = {
  icon: {
    sm: { width: 28, height: 28, className: 'h-7 w-7' },
    md: { width: 36, height: 36, className: 'h-9 w-9' },
    lg: { width: 48, height: 48, className: 'h-12 w-12' },
    xl: { width: 72, height: 72, className: 'h-[4.5rem] w-[4.5rem]' },
    hero: { width: 120, height: 120, className: 'h-[7.5rem] w-[7.5rem]' },
  },
  wordmark: {
    sm: { width: 140, height: 36, className: 'h-7 w-auto' },
    md: { width: 180, height: 46, className: 'h-9 w-auto' },
    lg: { width: 240, height: 62, className: 'h-12 w-auto' },
    xl: { width: 360, height: 90, className: 'h-16 w-auto' },
    hero: { width: 520, height: 130, className: 'h-24 w-auto sm:h-28' },
  },
  horizontal: {
    sm: { width: 150, height: 36, className: 'h-8 w-auto' },
    md: { width: 190, height: 46, className: 'h-10 w-auto' },
    lg: { width: 260, height: 62, className: 'h-12 w-auto' },
    xl: { width: 360, height: 86, className: 'h-16 w-auto' },
    hero: { width: 480, height: 114, className: 'h-20 w-auto sm:h-24' },
  },
  stacked: {
    sm: { width: 100, height: 100, className: 'h-20 w-auto' },
    md: { width: 140, height: 140, className: 'h-28 w-auto' },
    lg: { width: 200, height: 200, className: 'h-40 w-auto' },
    xl: { width: 280, height: 280, className: 'h-52 w-auto' },
    hero: { width: 360, height: 360, className: 'h-64 w-auto' },
  },
};

export function Logo({
  className = '',
  size = 'md',
  variant = 'horizontal',
  color = 'black',
  priority = false,
}: LogoProps) {
  const dims = SIZE_MAP[variant][size];
  const src = `/brand/${color}/${FILE[variant]}`;

  return (
    <span className={`inline-flex items-center select-none ${className}`}>
      <Image
        src={src}
        alt="DriveGuard AI"
        width={dims.width}
        height={dims.height}
        className={`${dims.className} object-contain`}
        priority={priority}
      />
    </span>
  );
}
