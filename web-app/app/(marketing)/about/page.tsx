import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Logo } from '@/components/ui/Logo';
import { StoreButtons } from '@/components/marketing/StoreButtons';
import { GuardLine } from '@/components/marketing/GuardLine';
import { PageHero } from '@/components/marketing/PageHero';
import { Watermark } from '@/components/marketing/Watermark';

export const metadata: Metadata = {
  title: 'About',
  description: 'About DriveGuard AI — mobile-first driver safety for personal drivers and fleets.',
};

const SOCIAL_ICONS = [
  { key: 'linkedin', src: '/linkedin.png', label: 'LinkedIn' },
  { key: 'github', src: '/github.png', label: 'GitHub' },
  { key: 'instagram', src: '/instagram.png', label: 'Instagram' },
] as const;

const TEAM = [
  {
    name: 'Tayyab Khan',
    role: 'Co-builder · Engineering',
    avatar: 'https://i.pravatar.cc/320?u=tayyab-khan-driveguard',
    links: {
      linkedin: 'https://www.linkedin.com/in/example-tayyab-khan',
      github: 'https://github.com/example-tayyab',
      instagram: 'https://www.instagram.com/example_tayyab',
    },
  },
  {
    name: 'Ikramullah Khan',
    role: 'Co-builder · Product & systems',
    avatar: 'https://i.pravatar.cc/320?u=ikramullah-khan-driveguard',
    links: {
      linkedin: 'https://www.linkedin.com/in/example-ikramullah-khan',
      github: 'https://github.com/example-ikramullah',
      instagram: 'https://www.instagram.com/example_ikramullah',
    },
  },
  {
    name: 'Syed Zaighum Ali',
    role: 'Co-builder · Mobile & AI',
    avatar: 'https://i.pravatar.cc/320?u=syed-zaighum-ali-driveguard',
    links: {
      linkedin: 'https://www.linkedin.com/in/example-zaighum-ali',
      github: 'https://github.com/example-zaighum',
      instagram: 'https://www.instagram.com/example_zaighum',
    },
  },
] as const;

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="About"
        title="Safety software that belongs in the cabin"
        lede="DriveGuard AI is a mobile-first platform for personal drivers and fleet managers — fatigue, distraction, phone detection, and cabin risk candidates with clear consent and human verification."
      />

      <div className="relative gl-band-mist overflow-hidden">
        <Watermark mark="icon" color="indigo" opacity={0.04} crop="right" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-20 space-y-20">
          <section id="mission" className="scroll-mt-28 space-y-8">
            <div className="max-w-2xl space-y-4">
              <h2 className="font-display text-3xl font-extrabold tracking-tight text-black">
                Why we built it
              </h2>
              <GuardLine tone="indigo" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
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
              ].map((card) => (
                <div key={card.t} className="gl-surface p-7 sm:p-8">
                  <h3 className="font-display text-xl font-bold mb-3 text-black">{card.t}</h3>
                  <p className="text-sm text-black/60 leading-relaxed">{card.b}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-6 space-y-4 gl-surface p-8">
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
            <div className="lg:col-span-5 lg:col-start-8 gl-surface-indigo p-8 space-y-4">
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

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {TEAM.map((member) => (
                <article key={member.name} className="gl-surface p-6 flex flex-col gap-5">
                  <div className="relative aspect-square w-full overflow-hidden rounded-[1rem] bg-black/5">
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
                    {SOCIAL_ICONS.map((icon) => (
                      <a
                        key={icon.key}
                        href={member.links[icon.key]}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${member.name} on ${icon.label}`}
                        className="gl-icon-btn rounded-full !p-0 overflow-hidden bg-black hover:bg-black"
                      >
                        <Image
                          src={icon.src}
                          alt=""
                          width={20}
                          height={20}
                          className="h-6 p-[0.5] w-6 object-cover"
                        />
                      </a>
                    ))}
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

          <section className="gl-surface p-8 sm:p-10 flex flex-col sm:flex-row gap-8 items-start sm:items-center justify-between">
            <div className="space-y-2">
              <h2 className="font-display text-2xl font-bold text-black">Get the app</h2>
              <p className="text-black/55 text-sm">Personal or Fleet — choose your mode after install.</p>
            </div>
            <StoreButtons size="md" />
          </section>
        </div>
      </div>
    </>
  );
}
