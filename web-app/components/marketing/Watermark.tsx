import React from 'react';
import Image from 'next/image';

type Mark = 'icon' | 'wordmark';

export function Watermark({
  mark = 'wordmark',
  color = 'black',
  opacity = 0.05,
  className = '',
  crop = 'right',
}: {
  mark?: Mark;
  color?: 'black' | 'white' | 'indigo';
  opacity?: number;
  className?: string;
  crop?: 'right' | 'left' | 'bottom';
}) {
  const src =
    mark === 'icon' ? `/brand/${color}/icon.png` : `/brand/${color}/wordmark.png`;

  const cropClass =
    crop === 'left'
      ? 'translate-x-[-18%]'
      : crop === 'bottom'
        ? 'translate-y-[22%]'
        : 'translate-x-[18%]';

  return (
    <div
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
      aria-hidden
    >
      <div
        className={`absolute ${crop === 'bottom' ? 'bottom-0 right-0' : 'top-1/2 right-0 -translate-y-1/2'} ${cropClass}`}
        style={{ opacity }}
      >
        <Image
          src={src}
          alt=""
          width={mark === 'icon' ? 520 : 820}
          height={mark === 'icon' ? 520 : 230}
          className={mark === 'icon' ? 'h-64 w-64 sm:h-80 sm:w-80 object-contain' : 'h-28 sm:h-40 w-auto object-contain'}
        />
      </div>
    </div>
  );
}
