import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHero } from '@/components/marketing/PageHero';
import { SUPPORT_EMAIL } from '@/lib/marketing';

export const metadata: Metadata = {
  title: 'Account Deletion',
  description:
    'How to delete your DriveGuard AI account from the mobile app or by contacting support.',
};

export default function AccountDeletionPage() {
  return (
    <>
      <PageHero
        eyebrow="Account"
        title="Delete your DriveGuard account"
        lede="You can request deletion of your DriveGuard AI account and associated personal data. The primary path is in the mobile app; you can also contact us if you cannot access the app."
        tone="dusk"
      />

      <section className="gl-band-mist py-16 sm:py-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-8">
          <ol className="space-y-5">
            {[
              {
                t: 'Open DriveGuard on your phone',
                b: 'Sign in with the Personal or Fleet account you want to remove.',
              },
              {
                t: 'Go to account settings',
                b: 'Open Profile / Settings and look for Delete account (or equivalent). Confirm the prompts carefully — this cannot be undone.',
              },
              {
                t: 'If you cannot use the app',
                b: `Email ${SUPPORT_EMAIL} from the address on the account, or use the Contact page, and request deletion. Include your full name and whether the account is Personal or Fleet.`,
              },
            ].map((step, i) => (
              <li key={step.t} className="gl-surface p-6 flex gap-5">
                <span className="font-display text-3xl font-extrabold text-[var(--gl-indigo)] leading-none">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <div className="space-y-2">
                  <h2 className="font-display text-xl font-bold text-black">{step.t}</h2>
                  <p className="text-black/60 leading-relaxed text-sm">{step.b}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="gl-surface-muted p-6 space-y-2 text-sm text-black/55">
            <p>
              Fleet Managers who delete an org owner account may affect enrolled drivers — coordinate
              with your organization before deleting.
            </p>
            <p>
              See the{' '}
              <Link href="/privacy" className="gl-link font-semibold">
                Privacy Policy
              </Link>{' '}
              for retention and rights details.
            </p>
          </div>

          <Link href="/contact" className="gl-btn-primary inline-flex">
            Contact support
          </Link>
        </div>
      </section>
    </>
  );
}
