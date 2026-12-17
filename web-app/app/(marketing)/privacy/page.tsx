import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { LegalToc } from '@/components/marketing/LegalToc';
import { GuardLine } from '@/components/marketing/GuardLine';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'DriveGuard AI privacy policy covering account data, camera biometric monitoring, fleet tenancy, retention, and rights.',
};

const TOC = [
  { href: '#controller', label: '1. Who we are' },
  { href: '#scope', label: '2. Scope' },
  { href: '#data', label: '3. Data we process' },
  { href: '#biometric', label: '4. Camera / biometric' },
  { href: '#purposes', label: '5. Purposes' },
  { href: '#fleet', label: '6. Fleet' },
  { href: '#sharing', label: '7. Sharing' },
  { href: '#retention', label: '8. Retention' },
  { href: '#security', label: '9. Security' },
  { href: '#rights', label: '10. Rights' },
  { href: '#children', label: '11. Children' },
  { href: '#international', label: '12. Transfers' },
  { href: '#cookies', label: '13. Cookies' },
  { href: '#changes', label: '14. Changes' },
  { href: '#contact', label: '15. Contact' },
] as const;

export default function PrivacyPage() {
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
              Privacy Policy
            </h1>
            <GuardLine tone="indigo" />
            <p className="text-sm text-black/45">Last updated: December 17, 2026</p>
            <p className="text-xs text-black/50 border-l-4 border-[var(--gl-indigo)] pl-4">
              Marked for lawyer review before public launch.
            </p>
            <p className="text-black/60 leading-relaxed">
              This Privacy Policy explains how DriveGuard AI (“we”, “us”) collects, uses, shares, and
              protects information when you use our website, mobile apps, and related services (the
              “Service”).
            </p>
          </header>

          <Section id="controller" title="1. Who we are">
            DriveGuard AI operates a mobile-first driver safety platform. For privacy questions, use the{' '}
            <Link href="/contact" className="gl-link font-semibold">
              Contact page
            </Link>{' '}
            or the support email in the site footer.
          </Section>

          <Section id="scope" title="2. Scope">
            This Policy covers the marketing website, mobile applications, authentication, trip
            monitoring features, fleet organization tools, billing/entitlement status, and platform
            Superadmin operations. It does not cover third-party websites linked from the Service.
          </Section>

          <Section id="data" title="3. Information we process">
            <p className="mb-3">Depending on how you use DriveGuard, we may process:</p>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong className="text-black">Account data</strong> — name, email, phone (optional),
                role, organization membership, password hashes, OAuth identifiers.
              </li>
              <li>
                <strong className="text-black">Trip & safety data</strong> — session start/end,
                duration, safety scores, alert categories/severity, triage notes, limited telemetry
                summaries.
              </li>
              <li>
                <strong className="text-black">Device data</strong> — device IDs for session
                management, push tokens, app version, basic diagnostics.
              </li>
              <li>
                <strong className="text-black">Plan data</strong> — Free/Pro entitlement state, trip
                usage counters, fleet seat usage.
              </li>
              <li>
                <strong className="text-black">Consent records</strong> — policy version, consent
                type (e.g. biometric camera), timestamp.
              </li>
              <li>
                <strong className="text-black">Contact messages</strong> — name, email, and message
                content submitted via the website contact form.
              </li>
            </ul>
          </Section>

          <Section id="biometric" title="4. Camera & biometric-related processing">
            When you start a monitored trip and grant permission, the app may process camera frames to
            derive facial geometry signals (for example eye aspect / head pose) and, when enabled, run
            object/threat detectors. We require explicit in-app consent before biometric camera
            monitoring. Processing may occur on-device and/or on configured servers depending on your
            deployment settings. We do not sell biometric data. You can stop monitoring by ending the
            trip and withdraw future use by declining consent or deleting your account.
          </Section>

          <Section id="purposes" title="5. How we use information">
            We use information to: provide and secure the Service; authenticate users; deliver safety
            prompts and alerts; enable fleet managers to enroll drivers and triage events; enforce plan
            limits; improve reliability; respond to support requests; and comply with legal obligations.
            We do not use cabin camera streams for unrelated advertising.
          </Section>

          <Section id="fleet" title="6. Fleet organizations">
            If you are enrolled by a Fleet Manager, administrators in that organization can view trip and
            alert information scoped to their organization for safety operations. Organization owners are
            responsible for providing any workplace notices required by local law.
          </Section>

          <Section id="sharing" title="7. Sharing">
            We may share data with: infrastructure providers (hosting, email/SMTP, push delivery) under
            contracts; professional advisors; and authorities when required by law. We do not sell
            personal information. Platform Superadmins may access tenant metadata for operations,
            abuse prevention, and support — separately from fleet end-user sessions.
          </Section>

          <Section id="retention" title="8. Retention">
            We retain account and trip records while your account is active and for a limited period
            afterward as needed for security, disputes, backups, and legal compliance. Contact form
            messages are retained as needed to respond and for audit. You may request deletion via the{' '}
            <Link href="/account-deletion" className="gl-link font-semibold">
              account deletion
            </Link>{' '}
            flow or by contacting us.
          </Section>

          <Section id="security" title="9. Security">
            We use access controls, hashed passwords, token-based sessions, and organization scoping to
            protect data. No method of transmission or storage is perfectly secure. Please use strong
            passwords and protect temporary credentials shared with enrolled drivers.
          </Section>

          <Section id="rights" title="10. Your rights">
            Depending on your region, you may have rights to access, correct, export, restrict, or delete
            personal data, and to withdraw consent. Use in-app export/delete where available, or contact
            us. You may also lodge a complaint with a supervisory authority where applicable.
          </Section>

          <Section id="children" title="11. Children">
            The Service is not directed to children under 16 (or the minimum age required in your
            jurisdiction). We do not knowingly collect personal information from children.
          </Section>

          <Section id="international" title="12. International transfers">
            If you access the Service from another country, your information may be processed in
            locations where our providers operate. We take steps appropriate to the deployment context
            to protect transferred data.
          </Section>

          <Section id="cookies" title="13. Website cookies & local storage">
            The marketing site may use essential local storage. We do not run third-party advertising
            trackers on the marketing pages by default. Mobile apps may store tokens and preferences
            locally on device for authentication and settings.
          </Section>

          <Section id="changes" title="14. Changes to this Policy">
            We may update this Policy by posting a revised version with a new “Last updated” date.
            Material changes may also be highlighted in-app or by email where appropriate.
          </Section>

          <Section id="contact" title="15. Contact">
            Privacy requests:{' '}
            <Link href="/contact" className="gl-link font-semibold">
              Contact page
            </Link>
            .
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
