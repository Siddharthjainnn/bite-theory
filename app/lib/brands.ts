/**
 * Brands on this one website: Bites Theory and Pearl Platter.
 *
 * The domain decides the brand (bitestheory.com / pearlplatter.com). Same
 * code, kitchen, riders and admin; each brand has its own look, menu, SEO and
 * orders. Locally: pearl.localhost:3000 opens Pearl Platter.
 *
 * Safe to import on the server and in the browser.
 */

export type BrandSlug = 'bites-theory' | 'pearl-platter';

export interface BrandColors {
  /* the token names are Bites Theory's history: "green" is the primary colour,
     "orange" the accent, "dark" the ink/header colour */
  green: string; greenDeep: string; dark: string; darkSoft: string;
  orange: string; orangeDeep: string; ink: string; muted: string;
  line: string; bg: string; greenSoft: string; orangeSoft: string;
  /* desktop stage + dark panels */
  night: string; panel: string; panelHi: string;
  /* storefront: ADD buttons and links, text, lines, soft fills */
  action: string; sfInk: string; sfMuted: string; sfLine: string; sfSoft: string;
  mint: string; addBorder: string; amberInk: string;
}

export interface BrandFeatures {
  /** Theory Bhaiya intro, Spin the Thali, macro bucket, thali builder */
  guidedIntro: boolean;
  thaliBuilder: boolean;
  tiffin: boolean;
  /** order streaks + share card */
  streak: boolean;
  /** "100% pure veg" promise on the home page */
  pureVeg: boolean;
}

export interface BrandConfig {
  id: number;
  slug: BrandSlug;
  name: string;
  short: string;
  domains: string[];
  siteUrl: string;
  logo: string;          // header logo (public/ path or URL)
  /** line-art logo for printed bills (thermal printers); falls back to logo */
  printLogo?: string;
  icon: string;          // favicon / app icon
  ogImage: string;
  colors: BrandColors;
  /** display font for headings (system fallback if it can't load) */
  displayFont: string | null;
  fontHref: string | null;
  seo: {
    title: string;
    titleTemplate: string;
    description: string;
    keywords: string[];
    cuisines: string[];
    priceRange: string;
  };
  searchHints: string[];
  footerLine: string;
  /** one line under the name on printed bills */
  tagline: string;
  features: BrandFeatures;
}

const CITY = 'Indore';
const AREAS = ['Vijay Nagar', 'Sukhliya', 'Rajwada', 'Palasia', 'Bhawarkuan', 'Dewas Naka'];

export const BRANDS: Record<BrandSlug, BrandConfig> = {
  'bites-theory': {
    id: 1,
    slug: 'bites-theory',
    name: 'Bites Theory',
    short: 'BT',
    domains: ['bitestheory.com', 'www.bitestheory.com'],
    siteUrl: 'https://www.bitestheory.com',
    logo: '/logo.jpeg',
    icon: '/icon.jpeg',
    ogImage: '/logo.jpeg',
    colors: {
      green: '#4CAF50', greenDeep: '#2e7d32', dark: '#0D3B2E', darkSoft: '#13503c',
      orange: '#F59E0B', orangeDeep: '#b76e00', ink: '#0D3B2E', muted: '#6b7d74',
      line: '#e4ebe6', bg: '#f4f6f3', greenSoft: '#e8f5e9', orangeSoft: '#fef3e2',
      night: '#04160f', panel: '#123e2e', panelHi: '#1a5240',
      action: '#1F7A3A', sfInk: '#0F1F1A', sfMuted: '#55655F', sfLine: '#E3E9E6', sfSoft: '#F6F8F7',
      mint: '#CFE3D6', addBorder: '#C9DED0', amberInk: '#8A4206',
    },
    displayFont: null,
    fontHref: 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap',
    seo: {
      title: 'Bites Theory — Healthy Meals & Protein Thali Delivery in Indore',
      titleTemplate: '%s | Bites Theory',
      description:
        `Healthy thalis and high-protein meals delivered fresh in ${CITY}, under ₹99. ` +
        `Serving ${AREAS.slice(0, 4).join(', ')} and nearby areas. Balanced nutrition, fresh ingredients, on time.`,
      keywords: [
        `healthy food delivery ${CITY}`, `protein meals ${CITY}`, `thali delivery ${CITY}`,
        ...AREAS.map((a) => `food delivery ${a} ${CITY}`), 'diet food near me', 'healthy meals under 99',
      ],
      cuisines: ['Healthy', 'North Indian', 'South Indian', 'Thali'],
      priceRange: '₹',
    },
    searchHints: ['thali', 'high-protein meals', 'paneer bowls', 'healthy snacks', 'khichdi', 'salads', 'under ₹99 combos', 'fresh juices'],
    footerLine: 'Bites Theory · Cloud kitchen, Indore',
    tagline: 'Smart Food. Better Living.',
    features: { guidedIntro: true, thaliBuilder: true, tiffin: true, streak: true, pureVeg: true },
  },
  'pearl-platter': {
    id: 2,
    slug: 'pearl-platter',
    name: 'Pearl Platter',
    short: 'PP',
    domains: ['pearlplatter.com', 'www.pearlplatter.com'],
    siteUrl: 'https://www.pearlplatter.com',
    logo: '/brands/pearl-platter/logo.svg',
    printLogo: '/brands/pearl-platter/logo-print.svg',
    icon: '/brands/pearl-platter/icon.svg',
    ogImage: '/brands/pearl-platter/og.png',
    colors: {
      /* Pearl Platter — midnight navy, sapphire and pearl white (logo: the cloche) */
      green: '#1D4E89', greenDeep: '#143A68', dark: '#0B2545', darkSoft: '#16335C',
      orange: '#5B8FD6', orangeDeep: '#1E4F95', ink: '#0B2545', muted: '#5A6B82',
      line: '#E1E7EF', bg: '#F5F8FC', greenSoft: '#E8F0FA', orangeSoft: '#EAF2FD',
      night: '#071A33', panel: '#10305A', panelHi: '#1A4071',
      action: '#1D4E89', sfInk: '#0B1F3A', sfMuted: '#5A6B82', sfLine: '#E1E7EF', sfSoft: '#F5F8FC',
      mint: '#DCE7F3', addBorder: '#BFD3EE', amberInk: '#1E4F95',
    },
    displayFont: "'Cormorant Garamond', Georgia, 'Times New Roman', serif",
    fontHref: 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,600;0,700;1,500&family=Montserrat:wght@500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap',
    seo: {
      title: `Pearl Platter — Pure Veg Indian, Italian, Mexican, Continental, Bakery & Shakes in ${CITY}`,
      titleTemplate: '%s | Pearl Platter',
      description:
        `100% pure veg cloud kitchen in ${CITY}: Indian curries, Italian pizzas and pastas, Mexican, ` +
        `continental plates, fresh cakes and bakes, thick shakes and smoothies — made fresh and delivered.`,
      keywords: [
        `pure veg food delivery ${CITY}`, `veg restaurant ${CITY}`, `pizza delivery ${CITY}`, `pasta ${CITY}`,
        `mexican food ${CITY}`, `continental food ${CITY}`, `bakery ${CITY}`, `cake delivery ${CITY}`,
        `shakes ${CITY}`, `smoothies ${CITY}`,
        `north indian food ${CITY}`,
        ...AREAS.map((a) => `veg food delivery ${a} ${CITY}`),
      ],
      cuisines: ['North Indian', 'Italian', 'Mexican', 'Continental', 'Bakery', 'Desserts', 'Beverages', 'Vegetarian'],
      priceRange: '₹₹',
    },
    searchHints: ['paneer tikka', 'pizza', 'pasta', 'cakes', 'nachos', 'brownies', 'thick shakes', 'smoothies'],
    footerLine: 'Pearl Platter · 100% pure veg cloud kitchen, Indore',
    tagline: 'Indian · Italian · Mexican · Continental · Bakery · Shakes',
    features: { guidedIntro: false, thaliBuilder: false, tiffin: false, streak: false, pureVeg: true },
  },
};

export const DEFAULT_BRAND: BrandSlug = 'bites-theory';

/** Which brand a host serves: exact domain, else a local "pearl.localhost" style subdomain. */
export function brandFromHost(host: string | null | undefined): BrandConfig {
  const h = String(host || '').toLowerCase().split(':')[0];
  for (const b of Object.values(BRANDS)) {
    if (b.domains.includes(h)) return b;
  }
  const sub = h.split('.')[0];
  if (sub && sub !== 'www' && (h.endsWith('localhost') || h.endsWith('.vercel.app'))) {
    const hit = Object.values(BRANDS).find((b) => b.slug.startsWith(sub) || b.slug === sub);
    if (hit) return hit;
  }
  return BRANDS[DEFAULT_BRAND];
}

export function brandBySlug(slug: string | null | undefined): BrandConfig {
  return (BRANDS as Record<string, BrandConfig>)[String(slug || '')] || BRANDS[DEFAULT_BRAND];
}

/** CSS variables for one brand, set on <html> by the root layout. */
/** Brand by numeric id (orders carry brandId). Unknown → Bites Theory. */
export function brandById(id: number | null | undefined): BrandConfig {
  return Object.values(BRANDS).find((b) => b.id === Number(id || 1)) || BRANDS[DEFAULT_BRAND];
}

export function brandCssVars(b: BrandConfig): Record<string, string> {
  const c = b.colors;
  return {
    '--c-green': c.green, '--c-green-deep': c.greenDeep, '--c-dark': c.dark, '--c-dark-soft': c.darkSoft,
    '--c-orange': c.orange, '--c-orange-deep': c.orangeDeep, '--c-ink': c.ink, '--c-muted': c.muted,
    '--c-line': c.line, '--c-bg': c.bg, '--c-green-soft': c.greenSoft, '--c-orange-soft': c.orangeSoft,
    '--c-night': c.night, '--c-panel': c.panel, '--c-panel-hi': c.panelHi,
    '--c-action': c.action, '--c-sf-ink': c.sfInk, '--c-sf-muted': c.sfMuted, '--c-sf-line': c.sfLine,
    '--c-sf-soft': c.sfSoft, '--c-mint': c.mint, '--c-add-border': c.addBorder, '--c-amber-ink': c.amberInk,
    '--font-display': b.displayFont || 'inherit',
  };
}

/**
 * The brand of the page running in this browser (from <html data-brand>).
 * Every storefront API call sends it as ?brand=, so the backend never has to guess.
 */
export function currentBrandSlug(): BrandSlug {
  if (typeof document === 'undefined') return DEFAULT_BRAND;
  const s = document.documentElement.dataset.brand as BrandSlug | undefined;
  return s && s in BRANDS ? s : DEFAULT_BRAND;
}

export function currentBrand(): BrandConfig {
  return BRANDS[currentBrandSlug()];
}

/** `${API_BASE}/products` → `${API_BASE}/products?brand=pearl-platter` */
export function withBrand(url: string, slug: BrandSlug = currentBrandSlug()): string {
  return `${url}${url.includes('?') ? '&' : '?'}brand=${slug}`;
}
