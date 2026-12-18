import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { StoreButtons } from '@/components/marketing/StoreButtons';
import { PricingCards } from '@/components/marketing/PricingCards';
import { PhoneFrame } from '@/components/marketing/PhoneFrame';
import { Watermark } from '@/components/marketing/Watermark';
import { GuardLine } from '@/components/marketing/GuardLine';
import { Logo } from '@/components/ui/Logo';

const FEATURES = [
  {
    title: 'Drowsiness & microsleep',
    body: 'Eye-closure timing and fatigue cues prompt the driver before attention collapses.',
    wide: true,
  },
  {
    title: 'Distraction & head pose',
    body: 'Flags looking aside or down from a calibrated forward pose during active trips.',
    wide: false,
  },
  {
    title: 'Phone object detection',
    body: 'Optional YOLO phone detector for handset-in-frame events when model weights are present.',
    wide: false,
  },
  {
    title: 'Threat candidates',
    body: 'Cabin risk candidates always require human verification — never treated as automatic proof.',
    wide: true,
  },
  {
    title: 'Fleet enroll & triage',
    body: 'Fleet Managers enroll drivers, assign vehicles, and review live safety alerts in-app.',
    wide: false,
  },
  {
    title: 'Consent-first camera use',
    body: 'Biometric camera monitoring starts only after explicit consent in the mobile app.',
    wide: false,
  },
];

const STEPS = [
  {
    n: '01',
    title: 'Download DriveGuard',
    body: 'Install from the App Store, Google Play, or the Android APK fallback for demos.',
  },
  {
    n: '02',
    title: 'Choose Personal or Fleet',
    body: 'Solo drivers get a Personal account. Managers create a Fleet org and enroll drivers.',
  },
  {
    n: '03',
    title: 'Start a monitored trip',
    body: 'Grant camera consent, begin a session, and receive in-cabin prompts when risk rises.',
  },
  {
    n: '04',
    title: 'Review & unlock Pro',
    body: 'Trip history and alerts stay in the app. Pro seats/trips unlock via invoice verification.',
  },
];

const FAQ = [
  {
    q: 'Is there a driver or fleet web dashboard?',
    a: 'No. Driving and fleet operations run in the mobile app. This website is marketing, legal pages, and platform Superadmin only.',
  },
  {
    q: 'What’s Free vs Pro?',
    a: 'Personal Free includes 10 trips; Personal Pro is unlimited. Fleet Free includes 3 driver seats; Fleet Pro expands to 25 seats.',
  },
  {
    q: 'Can I convert Personal to Fleet?',
    a: 'No. Account types stay separate. Create two accounts if you need both modes.',
  },
  {
    q: 'How do fleet drivers sign in?',
    a: 'Fleet Managers enroll drivers and share email + temporary password. Drivers do not self-join a fleet from public signup.',
  },
  {
    q: 'How do I unlock Pro?',
    a: 'Pro is unlocked through DriveGuard’s invoice / Web Portal verification flow — not card checkout on this marketing site.',
  },
];

export default function LandingPage() {
  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden gl-band-black">
        <div
          className="absolute inset-0 opacity-90"
          style={{
            background:
              'radial-gradient(ellipse 70% 60% at 85% 20%, rgba(79,70,229,0.55), transparent 55%), linear-gradient(135deg, #000 0%, #0F172A 55%, #4F46E5 140%)',
          }}
          aria-hidden
        />
        <Watermark mark="icon" color="white" opacity={0.05} crop="right" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pb-16 sm:pb-24 lg:pb-28 pt-24 sm:pt-32 lg:pt-36">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
            <div className="lg:col-span-7 space-y-7">
              <Logo variant="horizontal" color="white" size="lg" priority className="gl-rise" />
              <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold text-white leading-[1.05] max-w-xl gl-rise gl-rise-delay-1">
                Cabin safety that stays on your phone.
              </h1>
              <p className="text-lg text-white/70 max-w-lg leading-relaxed gl-rise gl-rise-delay-2">
                DriveGuard AI watches for fatigue, distraction, and cabin risk while you drive —
                Personal for solo drivers, Fleet for managers. No web cockpit required.
              </p>
              <div className="flex flex-wrap gap-3 gl-rise gl-rise-delay-3">
                <Link href="/#download" className="gl-btn-primary">
                  Get the App <ArrowRight size={16} />
                </Link>
                <Link href="/pricing" className="gl-btn-ghost text-white">
                  View pricing
                </Link>
              </div>
              <div className="h-1.5 w-28 bg-[var(--gl-indigo)] gl-line-animate" aria-hidden />
            </div>

            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <PhoneFrame label="Live trip monitoring" tone="indigo" className="gl-rise gl-rise-delay-2" />
            </div>
          </div>
        </div>
      </section>

      {/* PROBLEM */}
      <section id="product" className="relative scroll-mt-24 bg-white py-20 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--gl-indigo)] font-semibold">
                The problem
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-black">
                Attention drops. Fleets find out too late.
              </h2>
              <GuardLine tone="indigo" />
            </div>
            <div className="lg:col-span-6 lg:col-start-7 space-y-5 text-black/65 text-lg leading-relaxed">
              <p>
                Fatigue and distraction still cause real crashes. Desktop dashboards don’t help
                when the risk is in the cabin — right now.
              </p>
              <p>
                DriveGuard puts monitoring on the phone the driver already has: Personal mode for
                solo trips, Fleet mode for managers who enroll drivers and triage alerts. Two
                separate account types — no silent conversion between them.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="scroll-mt-24 gl-band-indigo py-20 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-xl mb-12 space-y-4">
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-white/70 font-semibold">
              How it works
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">
              Four steps from download to protected trips.
            </h2>
            <GuardLine tone="white" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-12">
            {STEPS.map((step, i) => (
              <div
                key={step.n}
                className={`space-y-3 ${i % 2 === 1 ? 'md:mt-10' : ''}`}
              >
                <p className="font-display text-5xl font-extrabold text-white/25 leading-none">
                  {step.n}
                </p>
                <h3 className="font-display text-xl font-bold">{step.title}</h3>
                <p className="text-white/75 leading-relaxed max-w-md">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" className="scroll-mt-24 relative bg-white py-20 sm:py-24 overflow-hidden">
        <Watermark mark="icon" color="indigo" opacity={0.04} crop="left" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-xl mb-12 space-y-4">
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--gl-indigo)] font-semibold">
              Safety modules
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-black">
              What DriveGuard actually monitors.
            </h2>
            <GuardLine tone="black" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className={`border-2 border-black p-7 sm:p-8 ${
                  f.wide ? 'md:col-span-7' : 'md:col-span-5'
                }`}
              >
                <div className="h-1 w-10 bg-[var(--gl-indigo)] mb-5" aria-hidden />
                <h3 className="font-display text-xl font-bold text-black mb-3">{f.title}</h3>
                <p className="text-black/60 leading-relaxed">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* APP PREVIEW */}
      <section className="relative overflow-hidden gl-band-black py-20 sm:py-24">
        <Watermark mark="icon" color="white" opacity={0.05} crop="right" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-xl mb-14 space-y-4">
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-white/50 font-semibold">
              App preview
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">
              Built for the phone in the cabin.
            </h2>
            <GuardLine tone="indigo" />
          </div>
          <div className="flex flex-wrap justify-center gap-8 sm:gap-12">
            <PhoneFrame label="Personal trip view" tone="dark" />
            <PhoneFrame label="Fleet alert triage" tone="indigo" className="sm:mt-12" />
            <PhoneFrame label="Consent & session" tone="light" className="hidden lg:block sm:mt-6" />
          </div>
        </div>
      </section>

      {/* PRICING */}
      <section id="pricing" className="scroll-mt-24 bg-white py-20 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-xl mb-12 space-y-4">
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--gl-indigo)] font-semibold">
              Pricing
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-black">
              Free to start. Pro by invoice.
            </h2>
            <GuardLine tone="black" />
          </div>
          <PricingCards variant="preview" />
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-24 border-t-2 border-black bg-white py-20 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-4 space-y-4">
              <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--gl-indigo)] font-semibold">
                FAQ
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-tight text-black">
                Straight answers.
              </h2>
            </div>
            <div className="lg:col-span-8 divide-y-2 divide-black/10">
              {FAQ.map((item) => (
                <details key={item.q} className="group py-5">
                  <summary className="cursor-pointer list-none font-display text-lg font-bold text-black flex items-start justify-between gap-4">
                    <span>{item.q}</span>
                    <span className="text-[var(--gl-indigo)] group-open:rotate-45 transition-transform text-2xl leading-none">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-black/60 leading-relaxed pr-8">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* DOWNLOAD CTA */}
      <section id="download" className="scroll-mt-24 gl-band-indigo py-20 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-end">
            <div className="lg:col-span-7 space-y-5">
              <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight">
                Download DriveGuard AI
              </h2>
              <p className="text-white/80 text-lg max-w-lg leading-relaxed">
                Personal Driver or Fleet Manager — pick your mode in the app. Store links go live
                when listings are published; APK remains available for demos.
              </p>
              <GuardLine tone="white" />
            </div>
            <div className="lg:col-span-5">
              <StoreButtons size="lg" />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
