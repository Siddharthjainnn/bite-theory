import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { brandFromHost } from './lib/brands';

/* Public, indexable pages only, for the brand this domain serves. Private
   routes (admin, rider, account, checkout, orders) are in robots disallow. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const h = await headers();
  const b = brandFromHost(h.get('x-forwarded-host') || h.get('host'));
  const now = new Date();
  const routes = ['', '/menu', '/coupons', '/info', '/login'];
  return routes.map((path) => ({
    url: `${b.siteUrl}${path}`,
    lastModified: now,
    changeFrequency: path === '' || path === '/menu' ? 'daily' : 'weekly',
    priority: path === '' ? 1 : path === '/menu' ? 0.9 : 0.6,
  }));
}
