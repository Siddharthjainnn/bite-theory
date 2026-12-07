import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { brandFromHost } from './lib/brands';

/** "Add to home screen" for the brand this domain serves. */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const h = await headers();
  const b = brandFromHost(h.get('x-forwarded-host') || h.get('host'));
  return {
    name: b.name,
    short_name: b.name,
    description: b.seo.description,
    start_url: '/',
    display: 'standalone',
    background_color: b.colors.bg,
    theme_color: b.colors.dark,
    icons: [{ src: b.icon, sizes: 'any', type: b.icon.endsWith('.svg') ? 'image/svg+xml' : 'image/jpeg' }],
  };
}
