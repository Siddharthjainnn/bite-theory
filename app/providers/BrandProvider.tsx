'use client';

/**
 * The brand of this site (from the domain, decided on the server in the root
 * layout). `useBrand()` gives name, logo, features and SEO bits to any client
 * component; API helpers read the slug from <html data-brand> directly.
 */
import { createContext, useContext, type ReactNode } from 'react';
import { BRANDS, type BrandConfig, type BrandSlug, DEFAULT_BRAND } from '../lib/brands';

const Ctx = createContext<BrandConfig>(BRANDS[DEFAULT_BRAND]);

export default function BrandProvider({ slug, children }: { slug: BrandSlug; children: ReactNode }) {
  return <Ctx.Provider value={BRANDS[slug] || BRANDS[DEFAULT_BRAND]}>{children}</Ctx.Provider>;
}

export function useBrand(): BrandConfig {
  return useContext(Ctx);
}
