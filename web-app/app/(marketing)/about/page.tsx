import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Github, Linkedin, RectangleGogglesIcon, Twitter } from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { StoreButtons } from '@/components/marketing/StoreButtons';
import { GuardLine } from '@/components/marketing/GuardLine';
import { Watermark } from '@/components/marketing/Watermark';

export const metadata: Metadata = {
  title: 'About',
  description: 'About DriveGuard AI — mobile-first driver safety for personal drivers and fleets.',
};

const TEAM = [
  {
    name: 'Tayyab Khan',
    role: 'Co-builder · Engineering',
    avatar: 'https://i.pravatar.cc/320?u=tayyab-khan-driveguard',
    links: {
      linkedin: 'https://www.linkedin.com/in/example-tayyab-khan',
      github: 'https://github.com/example-tayyab',
      x: 'https://x.com/example_tayyab',
    },
  },
  {
    name: 'Ikramullah Khan',
    role: 'Co-builder · Product & systems',
    avatar: 'https://i.pravatar.cc/320?u=ikramullah-khan-driveguard',
    links: {
      linkedin: 'https://www.linkedin.com/in/example-ikramullah-khan',
      github: 'https://github.com/example-ikramullah',
      x: 'https://x.com/example_ikramullah',
    },
  },
  {
    name: 'Syed Zaighum Ali',
    role: 'Co-builder · Mobile & AI',
    avatar: 'https://i.pravatar.cc/320?u=syed-zaighum-ali-driveguard',
    links: {
      linkedin: 'https://www.linkedin.com/in/example-zaighum-ali',
      github: 'https://github.com/example-zaighum',
      x: 'https://x.com/example_zaighum',
    },
  },
] as const;

export default function AboutPage() {
  return (
    <div className="relative overflow-hidden">
      <Watermark mark="icon" color="indigo" opacity={0.04} crop="right" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24 space-y-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-5">
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--gl-indigo)] font-semibold">
              About
            </p>
            <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-black">
              Safety software that belongs in the cabin
            </h1>
            <GuardLine tone="indigo" />
            <p className="text-lg text-black/60 leading-relaxed max-w-2xl">
              DriveGuard AI is a mobile-first platform for personal drivers and fleet managers. We
              focus on fatigue, distraction, phone detection, and cabin risk candidates — with clear
              consent and human verification where it matters.
            </p>
          </div>
          <div className="lg:col-span-5 flex justify-center">
            <div className="border-2 border-black p-10 bg-white">
              <Logo variant="stacked" color="black" size="lg" />
            </div>
          </div>
        </div>

        <section id="mission" className="scroll-mt-28 space-y-8">
          <h2 className="font-display text-3xl font-extrabold tracking-tight text-black">
            Why we built it
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-0 border-2 border-black">
            {[
              {
                t: 'Mission',
                b: 'Help drivers stay alert and help fleets respond faster when cabin risk rises.',
              },
              {
                t: 'Product stance',
                b: 'Mobile is the product. The website stays marketing, legal, and platform ops only.',
              },
              {
                t: 'Honesty',
                b: 'Detections can miss or misfire. Threat hits are candidates — never automatic proof.',
              },
            ].map((card, i) => (
              <div
                key={card.t}
                className={`p-7 sm:p-8 ${i > 0 ? 'border-t-2 md:border-t-0 md:border-l-2 border-black' : ''}`}
              >
                <h3 className="font-display text-xl font-bold mb-3 text-black">{card.t}</h3>
                <p className="text-sm text-black/60 leading-relaxed">{card.b}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-6 space-y-4">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-black">
              How it protects
            </h2>
            <GuardLine tone="black" />
            <ul className="space-y-3 text-black/60 leading-relaxed">
              <li>
                <strong className="text-black">Personal drivers</strong> — monitor your own trips
                with Free (10 trips) or Pro (unlimited) via invoice unlock.
              </li>
              <li>
                <strong className="text-black">Fleet managers</strong> — enroll drivers, assign
                vehicles, and triage live safety alerts. Free starts at 3 seats; Pro scales seats.
              </li>
              <li>
                <strong className="text-black">Separate modes</strong> — Personal and Fleet stay
                separate accounts. There is no personal→fleet convert.
              </li>
            </ul>
          </div>
          <div className="lg:col-span-5 lg:col-start-8 space-y-4 border-2 border-black p-8 bg-[var(--gl-indigo)] text-white">
            <h2 className="font-display text-2xl font-bold">The mark</h2>
            <p className="text-white/80 text-sm leading-relaxed">
              The stacked lockup and shield outline are the DriveGuard mark — used on loading,
              packaging, and the Guard Line motif across this site.
            </p>
            <Logo variant="stacked" color="white" size="md" />
          </div>
        </section>

        <section id="team" className="scroll-mt-28 space-y-8">
          <div className="max-w-2xl space-y-4">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-black">Team</h2>
            <GuardLine tone="indigo" />
            <p className="text-black/60 leading-relaxed">
              Three people who built DriveGuard AI together — from cabin monitoring to the mobile
              product and this platform.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {TEAM.map((member) => (
              <article
                key={member.name}
                className="border-2 border-black bg-white p-6 flex flex-col gap-5"
              >
                <div className="relative aspect-square w-full overflow-hidden border-2 border-black bg-black/5">
                  <Image
                    src={member.avatar}
                    alt={member.name}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover"
                  />
                </div>
                <div className="space-y-1">
                  <h3 className="font-display text-xl font-bold text-black">{member.name}</h3>
                  <p className="text-sm text-black/50">{member.role}</p>
                </div>
                <div className="mt-auto flex items-center gap-3">
                  <a
                    href={member.links.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${member.name} on LinkedIn`}
                    className="inline-flex h-10 w-10 items-center justify-center border-2 border-black text-black hover:bg-[var(--gl-indigo)] hover:border-[var(--gl-indigo)] hover:text-white transition-colors"
                  >
                    <RectangleGogglesIcon size={18} />
                  </a>
                  <a
                    href={member.links.github}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${member.name} on GitHub`}
                    className="inline-flex h-10 w-10 items-center justify-center border-2 border-black text-black hover:bg-[var(--gl-indigo)] hover:border-[var(--gl-indigo)] hover:text-white transition-colors"
                  >
                    <RectangleGogglesIcon size={18} />
                  </a>
                  <a
                    href={member.links.x}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${member.name} on X`}
                    className="inline-flex h-10 w-10 items-center justify-center border-2 border-black text-black hover:bg-[var(--gl-indigo)] hover:border-[var(--gl-indigo)] hover:text-white transition-colors"
                  >
                    <RectangleGogglesIcon size={18} />
                  </a>
                </div>
              </article>
            ))}
          </div>

          <p className="text-sm text-black/45">
            Questions?{' '}
            <Link href="/contact" className="gl-link font-semibold">
              Contact us
            </Link>
            .
          </p>
        </section>

        <section className="border-2 border-black p-8 sm:p-10 flex flex-col sm:flex-row gap-8 items-start sm:items-center justify-between">
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-bold text-black">Get the app</h2>
            <p className="text-black/55 text-sm">Personal or Fleet — choose your mode after install.</p>
          </div>
          <StoreButtons size="md" />
        </section>
      </div>
    </div>
  );
}
