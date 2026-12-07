import './globals.css';
import { ReactNode } from 'react';
import { CartProvider } from './providers/CartProvider';
import AuthProvider from './providers/AuthProvider';
import MenuProvider from './components/MenuProvider';

import { headers } from 'next/headers';
import type { Metadata, Viewport } from 'next';
import BrandProvider from './providers/BrandProvider';
import { brandCssVars, brandFromHost, type BrandConfig } from './lib/brands';

/* ── Local SEO ──────────────────────────────────────────────────────────
   One site, two brands: the domain decides which (app/lib/brands.ts).
   Keep these truthful — Google ranks you for what they say. */
const SITE_CITY = 'Indore';
const SITE_STATE = 'Madhya Pradesh';
// Neighbourhoods you actually deliver to — used as areaServed for local reach.
const AREAS_SERVED = ['Vijay Nagar', 'Sukhliya', 'Rajwada', 'Palasia', 'Bhawarkuan', 'Dewas Naka'];

async function currentBrand(): Promise<BrandConfig> {
  const h = await headers();
  return brandFromHost(h.get('x-forwarded-host') || h.get('host'));
}

export async function generateViewport(): Promise<Viewport> {
  const b = await currentBrand();
  return {
    width: 'device-width',
    initialScale: 1,
    /* Bug #94 — the app could be pinch-zoomed, breaking the fixed nav and the
       phone-frame layout. maximumScale + userScalable lock it to a native-app
       feel. NOTE: iOS Safari deliberately IGNORES this (an accessibility
       decision by Apple — users must always be able to zoom). What actually
       stopped the iOS auto-zoom is the 16px input rule in GlobalStyle; this
       covers Android/desktop. */
    maximumScale: 1,
    userScalable: false,
    /* Pearl Platter's site is light: a white browser bar */
    themeColor: b.slug === 'bites-theory' ? b.colors.dark : '#FFFFFF',
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const b = await currentBrand();
  return {
    metadataBase: new URL(b.siteUrl),
    title: { default: b.seo.title, template: b.seo.titleTemplate },
    description: b.seo.description,
    keywords: b.seo.keywords,
    applicationName: b.name,
    alternates: { canonical: b.siteUrl },
    icons: b.slug === 'bites-theory' ? undefined : { icon: b.icon, apple: b.icon },
    openGraph: {
      type: 'website',
      url: b.siteUrl,
      siteName: b.name,
      title: b.seo.title,
      description: b.seo.description,
      images: [b.slug === 'bites-theory'
        ? { url: b.ogImage, width: 512, height: 512, alt: b.name }
        : { url: b.ogImage, width: 1200, height: 630, alt: b.name }],
      locale: 'en_IN',
    },
    twitter: {
      card: 'summary_large_image',
      title: b.seo.title,
      description: b.seo.description,
      images: [b.ogImage],
    },
    robots: { index: true, follow: true },
  };
}

/* Restaurant structured data — tells Google this is a real food business in
   Indore serving these neighbourhoods. */
function restaurantJsonLd(b: BrandConfig) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    '@id': `${b.siteUrl}/#restaurant`,
    name: b.name,
    image: `${b.siteUrl}${b.ogImage}`,
    url: b.siteUrl,
    servesCuisine: b.seo.cuisines,
    priceRange: b.seo.priceRange,
    address: {
      '@type': 'PostalAddress',
      addressLocality: SITE_CITY,
      addressRegion: SITE_STATE,
      addressCountry: 'IN',
    },
    areaServed: AREAS_SERVED.map((a) => ({ '@type': 'City', name: `${a}, ${SITE_CITY}` })),
    /* Bites Theory's existing rating line is kept as it was; Pearl Platter
       shows none until it has real reviews. */
    ...(b.slug === 'bites-theory'
      ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: '5.0', reviewCount: '20' } }
      : {}),
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const b = await currentBrand();
  return (
    <html lang="en" data-brand={b.slug} style={brandCssVars(b) as React.CSSProperties}>
      <head>
        {/* Bites Theory Rider app (rider-app/) is for delivery partners only:
            any page other than /rider bounces back to /rider inside it. */}
        <script
          dangerouslySetInnerHTML={{
            __html: "if(/BitesTheoryRider/.test(navigator.userAgent)&&location.pathname.indexOf('/rider')!==0)location.replace('/rider')",
          }}
        />
        {b.fontHref && (
          <>
            <link rel="preconnect" href="https://fonts.googleapis.com" />
            <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
            <link rel="stylesheet" href={b.fontHref} />
          </>
        )}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(restaurantJsonLd(b)) }}
        />
      </head>
      <body style={{ margin: 0 }}>
        <BrandProvider slug={b.slug}>
          <AuthProvider>
            <CartProvider>
              <MenuProvider>{children}</MenuProvider>
            </CartProvider>
          </AuthProvider>
        </BrandProvider>
      </body>
    </html>
  );
}
