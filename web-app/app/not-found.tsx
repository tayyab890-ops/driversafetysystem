import Link from 'next/link';
import { Logo } from '@/components/ui/Logo';

export default function NotFound() {
  return (
    <div className="guard-line min-h-screen flex flex-col items-center justify-center px-4 bg-white text-black">
      <Logo variant="icon" color="indigo" size="xl" priority />
      <p className="mt-8 text-[11px] font-mono uppercase tracking-[0.2em] text-black/40">404</p>
      <h1 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-center">
        Page not found
      </h1>
      <p className="mt-3 text-black/55 text-center max-w-sm leading-relaxed">
        That route doesn’t exist on the DriveGuard marketing site.
      </p>
      <Link href="/" className="gl-btn-primary mt-8">
        Back home
      </Link>
    </div>
  );
}
