import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { brandFromHost } from './lib/brands';

/* Let Google crawl public pages; keep private/transactional ones out of the
   index (they have no SEO value and can leak into results). */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const h = await headers();
  const SITE_URL = brandFromHost(h.get('x-forwarded-host') || h.get('host')).siteUrl;
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/rider', '/account', '/checkout', '/cart', '/complete-profile', '/orders', '/merchant', '/t/'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
