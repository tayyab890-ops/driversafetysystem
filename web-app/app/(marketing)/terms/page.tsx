import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { LegalToc } from '@/components/marketing/LegalToc';
import { GuardLine } from '@/components/marketing/GuardLine';

export const metadata: Metadata = {
  title: 'Terms of Use',
  description: 'DriveGuard AI terms of use covering the marketing site, mobile app, accounts, and acceptable use.',
};

const TOC = [
  { href: '#agreement', label: '1. Agreement' },
  { href: '#service', label: '2. Service' },
  { href: '#accounts', label: '3. Accounts' },
  { href: '#acceptable-use', label: '4. Acceptable use' },
  { href: '#plans', label: '5. Plans' },
  { href: '#ai', label: '6. AI limits' },
  { href: '#ip', label: '7. IP' },
  { href: '#third-party', label: '8. Third parties' },
  { href: '#suspension', label: '9. Suspension' },
  { href: '#disclaimer', label: '10. Disclaimers' },
  { href: '#liability', label: '11. Liability' },
  { href: '#indemnity', label: '12. Indemnity' },
  { href: '#law', label: '13. Law' },
  { href: '#changes', label: '14. Changes' },
  { href: '#contact', label: '15. Contact' },
] as const;

export default function TermsPage() {
  return (
    <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
      <div
        className="pointer-events-none absolute top-24 right-4 opacity-[0.04] hidden lg:block"
        aria-hidden
      >
        <Image src="/brand/indigo/icon.png" alt="" width={280} height={280} className="object-contain" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 relative">
        <aside className="lg:col-span-3">
          <div className="lg:sticky lg:top-24">
            <LegalToc items={TOC} />
          </div>
        </aside>

        <article className="lg:col-span-8 lg:col-start-5 space-y-10 max-w-2xl">
          <header className="space-y-4 border-b-2 border-black pb-8">
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--gl-indigo)] font-semibold">
              Legal
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-black">
              Terms of Use
            </h1>
            <GuardLine tone="indigo" />
            <p className="text-sm text-black/45">Last updated: December 17, 2026</p>
            <p className="text-xs text-black/50 border-l-4 border-[var(--gl-indigo)] pl-4">
              Marked for lawyer review before public launch.
            </p>
            <p className="text-black/60 leading-relaxed">
              These Terms govern your use of the DriveGuard AI website, mobile applications, and related
              services (collectively, the “Service”). By accessing or using the Service, you agree to
              these Terms. If you do not agree, do not use the Service.
            </p>
          </header>

          <Section id="agreement" title="1. Agreement & eligibility">
            You must be legally able to enter a binding agreement. If you use DriveGuard on behalf of an
            organization, you represent that you have authority to bind that organization. Fleet Managers
            are responsible for enrolled driver accounts created under their organization.
          </Section>

          <Section id="service" title="2. Description of the Service">
            DriveGuard provides AI-assisted driver safety monitoring for personal drivers and fleet
            organizations, including fatigue and distraction signals, optional phone object detection,
            and threat candidates that require human review. The public website is limited to marketing,
            legal information, contact, and authorized platform administration. Driver and fleet
            operational dashboards are delivered through the mobile application — not through a public
            web cockpit on this site.
          </Section>

          <Section id="accounts" title="3. Accounts & modes">
            <p className="mb-3">
              You must provide accurate registration information and keep credentials confidential.
              DriveGuard offers distinct account modes:
            </p>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong className="text-black">Personal Driver</strong> — solo owner account with
                driver workspace only.
              </li>
              <li>
                <strong className="text-black">Fleet Manager</strong> — organization admin who may
                enroll drivers and manage fleet safety operations.
              </li>
              <li>
                <strong className="text-black">Enrolled Fleet Driver</strong> — created by a Fleet
                Manager; may not self-register into a fleet via public signup.
              </li>
            </ul>
            <p className="mt-3">
              Personal and Fleet accounts are separate. There is no in-product conversion path from
              Personal to Fleet. Temporary passwords shared with enrolled drivers must be rotated after
              first sign-in where required by the app.
            </p>
          </Section>

          <Section id="acceptable-use" title="4. Acceptable use">
            You agree not to: (a) misuse monitoring features to harass or unlawfully surveil others; (b)
            attempt unauthorized access to accounts, APIs, or infrastructure; (c) interfere with Service
            integrity or availability; (d) reverse engineer models beyond permitted research/fair use;
            (e) upload unlawful content; or (f) treat automated detections as conclusive proof of crime
            or policy violation without human review. Threat and object detections are candidates only.
          </Section>

          <Section id="plans" title="5. Plans, entitlements & payments">
            Free and Pro entitlements (trip limits for Personal; driver seats for Fleet) are enforced in
            product. Pro unlocks may be completed through invoice verification / Web Portal processes
            operated by DriveGuard. This marketing website does not process card payments or act as an
            app-store billing page. Fees, if any, will be described in the applicable invoice or order
            form. Unused Free quotas do not roll over unless stated otherwise in product.
          </Section>

          <Section id="ai" title="6. AI limitations & driving responsibility">
            DriveGuard is a decision-support safety aid. It does not replace attentive driving, vehicle
            safety systems, employer policies, or professional judgment. AI outputs can be delayed,
            incomplete, or incorrect due to lighting, occlusion, device performance, network conditions,
            or model limits. You remain solely responsible for operating vehicles safely and complying
            with all applicable laws.
          </Section>

          <Section id="ip" title="7. Intellectual property">
            The Service, including software, models, branding, and documentation, is owned by DriveGuard
            AI and its licensors. You receive a limited, non-exclusive, non-transferable right to use the
            Service as permitted by these Terms. DriveGuard, the DriveGuard logo, and related marks are
            trademarks of DriveGuard AI. App Store and Google Play are trademarks of their respective
            owners.
          </Section>

          <Section id="third-party" title="8. Third-party services">
            The Service may rely on third-party infrastructure (cloud hosting, email delivery, push
            notification providers, app stores). Your use of those services may be subject to their
            terms. We are not responsible for third-party outages beyond our reasonable control.
          </Section>

          <Section id="suspension" title="9. Suspension & termination">
            We may suspend or terminate access for Terms violations, security risk, non-payment where
            applicable, or to protect users and systems. You may stop using the Service and delete your
            account via the{' '}
            <Link href="/account-deletion" className="gl-link font-semibold">
              account deletion
            </Link>{' '}
            flow. Provisions that by nature should survive (including IP, disclaimers, and liability
            limits) will survive termination.
          </Section>

          <Section id="disclaimer" title="10. Disclaimers">
            THE SERVICE IS PROVIDED “AS IS” AND “AS AVAILABLE” WITHOUT WARRANTIES OF ANY KIND, WHETHER
            EXPRESS, IMPLIED, OR STATUTORY, INCLUDING MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE,
            AND NON-INFRINGEMENT, TO THE MAXIMUM EXTENT PERMITTED BY LAW. WE DO NOT WARRANT UNINTERRUPTED
            OR ERROR-FREE OPERATION, OR THAT ALERTS WILL PREVENT ACCIDENTS OR DETECT EVERY EVENT.
          </Section>

          <Section id="liability" title="11. Limitation of liability">
            TO THE MAXIMUM EXTENT PERMITTED BY LAW, DRIVEGUARD AI AND ITS CONTRIBUTORS WILL NOT BE LIABLE
            FOR INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, EXEMPLARY, OR PUNITIVE DAMAGES, OR FOR LOST
            PROFITS, DATA, OR GOODWILL, ARISING FROM YOUR USE OF THE SERVICE OR RELIANCE ON ALERTS, EVEN
            IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGES. OUR AGGREGATE LIABILITY FOR CLAIMS RELATING TO
            THE SERVICE WILL NOT EXCEED THE GREATER OF FEES YOU PAID TO US FOR THE SERVICE IN THE THREE
            (3) MONTHS BEFORE THE CLAIM OR ONE HUNDRED U.S. DOLLARS (US $100), WHERE SUCH LIMITATION IS
            ALLOWED.
          </Section>

          <Section id="indemnity" title="12. Indemnity">
            You will defend and indemnify DriveGuard AI against claims arising from your misuse of the
            Service, your violation of these Terms, or your infringement of third-party rights, except to
            the extent caused by our willful misconduct.
          </Section>

          <Section id="law" title="13. Governing law">
            These Terms are governed by the laws applicable in your primary operating jurisdiction for
            this academic / FYP deployment, without regard to conflict-of-law rules. Courts in that
            jurisdiction will have exclusive venue, except where mandatory consumer protections require
            otherwise.
          </Section>

          <Section id="changes" title="14. Changes">
            We may update these Terms by posting a revised version with a new “Last updated” date.
            Material changes may also be communicated in-app or by email where appropriate. Continued use
            after the effective date constitutes acceptance.
          </Section>

          <Section id="contact" title="15. Contact">
            Questions about these Terms:{' '}
            <Link href="/contact" className="gl-link font-semibold">
              Contact page
            </Link>{' '}
            or the support email listed in the site footer.
          </Section>
        </article>
      </div>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-28 space-y-3">
      <h2 className="font-display text-xl sm:text-2xl font-bold text-black">{title}</h2>
      <div className="text-black/60 leading-relaxed text-[15px]">{children}</div>
    </section>
  );
}
