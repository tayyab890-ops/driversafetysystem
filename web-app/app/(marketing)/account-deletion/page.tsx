import type { Metadata } from 'next';
import Link from 'next/link';
import { GuardLine } from '@/components/marketing/GuardLine';
import { SUPPORT_EMAIL } from '@/lib/marketing';

export const metadata: Metadata = {
  title: 'Account Deletion',
  description:
    'How to delete your DriveGuard AI account from the mobile app or by contacting support.',
};

export default function AccountDeletionPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 sm:py-24 space-y-10">
      <header className="space-y-4">
        <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--gl-indigo)] font-semibold">
          Account
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-black">
          Delete your DriveGuard account
        </h1>
        <GuardLine tone="indigo" />
        <p className="text-black/60 leading-relaxed">
          You can request deletion of your DriveGuard AI account and associated personal data. The
          primary path is in the mobile app; you can also contact us if you cannot access the app.
        </p>
      </header>

      <ol className="space-y-6">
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
          <li key={step.t} className="border-2 border-black p-6 flex gap-5">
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

      <div className="border-l-4 border-[var(--gl-indigo)] pl-5 space-y-2 text-sm text-black/55">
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
  );
}
