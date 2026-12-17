/** Marketing site constants and store / contact helpers */

export const SUPPORT_EMAIL =
  process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || 'support@driveguard.ai';

export const STORE_LINKS = {
  appStore: process.env.NEXT_PUBLIC_APP_STORE_URL?.trim() || 'https://apps.apple.com/pk/app/gatetak/id6812723416',
  playStore: process.env.NEXT_PUBLIC_PLAY_STORE_URL?.trim() || 'https://apps.apple.com/pk/app/gatetak/id6812723416',
  androidApk: process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() || 'https://apps.apple.com/pk/app/gatetak/id6812723416',
};

export function hasStoreLink(url: string): boolean {
  return Boolean(url && url !== '#' && !url.includes('example.com'));
}

export const PRICING = {
  personal: {
    free: {
      name: 'Personal Free',
      price: '$0',
      period: 'forever',
      blurb: 'Solo driver monitoring on your phone.',
      features: [
        'Driver workspace only',
        '10 monitored trips',
        'Fatigue & distraction alerts',
        'On-device / edge-friendly monitoring',
      ],
    },
    pro: {
      name: 'Personal Pro',
      price: 'Contact',
      period: 'Monthly',
      blurb: 'Unlimited trips for serious personal use.',
      features: [
        'Unlimited trips',
        'All Personal Free features',
        'Priority alert history',
        'Invoice unlock (no in-app store checkout)',
      ],
    },
  },
  fleet: {
    free: {
      name: 'Fleet Free',
      price: '$0',
      period: 'forever',
      blurb: 'Start a small fleet from the mobile app.',
      features: [
        'Fleet Manager console in the app',
        'Up to 3 driver seats',
        'Enroll drivers & assign vehicles',
        'Live safety alerts for your org',
      ],
    },
    pro: {
      name: 'Fleet Pro',
      price: 'Contact',
      period: 'Monthly',
      blurb: 'Scale seats for growing fleets.',
      features: [
        'Up to 25 driver seats',
        'All Fleet Free features',
        'Org-wide triage & analytics',
        'Invoice unlock (no in-app store checkout)',
      ],
    },
  },
} as const;

export function buildMailto(subject: string, body: string): string {
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
