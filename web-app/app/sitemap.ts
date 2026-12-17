import type { MetadataRoute } from 'next';

const BASE = process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://driveguard.ai';

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    '',
    '/about',
    '/contact',
    '/pricing',
    '/privacy',
    '/terms',
    '/account-deletion',
  ];

  return paths.map((path) => ({
    url: `${BASE}${path}`,
    lastModified: new Date('2026-12-17'),
    changeFrequency: path === '' ? 'weekly' : 'monthly',
    priority: path === '' ? 1 : 0.6,
  }));
}
