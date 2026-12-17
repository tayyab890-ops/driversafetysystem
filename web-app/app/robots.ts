import type { MetadataRoute } from 'next';

const BASE = process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://driveguard.ai';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/superadmin', '/superadmin/'],
    },
    sitemap: `${BASE}/sitemap.xml`,
  };
}
