'use client';

/**
 * useLanding — fetches the admin-editable desktop landing content plus the
 * store's map coordinates/address, both from GET /settings (public route).
 * Falls back to sensible defaults so the page never renders blank.
 */

import { useEffect, useState } from 'react';
import { API_BASE } from './bite';
import { useBrand } from '../providers/BrandProvider';

export interface LandingFeature { icon: string; title: string; subtitle: string }
export interface LandingContent {
  logoUrl: string; brandName: string; city: string;
  tagline1: string; tagline2: string; heroSubtitle: string; heroBadge: string;
  stat1Value: string; stat1Label: string;
  stat2Value: string; stat2Label: string;
  stat3Value: string; stat3Label: string;
  features: LandingFeature[];
  phone: string; hoursLine: string; mapEmbedUrl: string;
  ctaHeading: string; ctaSubtitle: string;
}
export interface StoreLocation {
  storeAddress: string | null;
  storeLat: number | null;
  storeLng: number | null;
  deliveryRadiusKm: number;
}

const DEFAULT_LANDING: LandingContent = {
  logoUrl: '',
  brandName: 'Bites Theory',
  city: 'Indore',
  tagline1: 'Smart Food.',
  tagline2: 'Better Living.',
  heroSubtitle:
    'Fresh, healthy, homestyle food made in Indore — served with that unmistakable Malwa warmth. From poha mornings to protein-packed thalis.',
  heroBadge: '100% PURE VEG · INDORE KA APNA',
  stat1Value: '4.8★', stat1Label: '1,200+ ratings',
  stat2Value: '25 min', stat2Label: 'avg delivery',
  stat3Value: '100%', stat3Label: 'pure veg',
  features: [
    { icon: '🏆', title: '#1 in Indore', subtitle: 'most-loved veg kitchen' },
    { icon: '🛵', title: 'Free Delivery', subtitle: 'within 5 km, over ₹199' },
    { icon: '🌱', title: 'Farm Fresh', subtitle: 'sourced daily, Malwa region' },
    { icon: '💚', title: '50k+ Orders', subtitle: 'served with love' },
  ],
  phone: '+91 90000 00000',
  hoursLine: 'Open 8:00 AM – 11:00 PM · all days',
  mapEmbedUrl: '',
  ctaHeading: 'Bhookh lagi? Order kar do 😋',
  ctaSubtitle: 'Fresh, hot and homestyle — delivered to your door in Indore.',
};

/* Pearl Platter (and any later brand): its own words; no numbers until real ones exist. */
const BRAND_LANDING: Partial<Record<string, LandingContent>> = {
  'pearl-platter': {
    logoUrl: '',
    brandName: 'Pearl Platter',
    city: 'Indore',
    tagline1: 'Every craving,',
    tagline2: 'one platter.',
    heroSubtitle:
      'Rich Indian curries, Italian pizzas and pastas, Mexican favourites, continental plates, fresh cakes and bakes, thick shakes and smoothies. 100% pure veg, made fresh in Indore.',
    heroBadge: '100% PURE VEG · INDIAN · ITALIAN · MEXICAN · BAKERY',
    stat1Value: '', stat1Label: '',
    stat2Value: '', stat2Label: '',
    stat3Value: '', stat3Label: '',
    features: [
      { icon: '🍛', title: 'Indian', subtitle: 'curries, paneer, breads' },
      { icon: '🍕', title: 'Italian', subtitle: 'pizzas, pastas, garlic breads' },
      { icon: '🌮', title: 'Mexican & Continental', subtitle: 'tacos, nachos, sizzlers' },
      { icon: '🎂', title: 'Bakery', subtitle: 'cakes, brownies, fresh bakes' },
      { icon: '🥤', title: 'Shakes & smoothies', subtitle: 'thick, fresh, chilled' },
    ],
    phone: '',
    hoursLine: '',
    mapEmbedUrl: '',
    ctaHeading: 'Hungry? Your platter is a tap away.',
    ctaSubtitle: 'Pure veg, made fresh and delivered across Indore.',
  },
};

export function useLanding() {
  const brand = useBrand().slug;
  const own = BRAND_LANDING[brand];
  const [content, setContent] = useState<LandingContent>(own || DEFAULT_LANDING);
  const [location, setLocation] = useState<StoreLocation>({
    storeAddress: null, storeLat: null, storeLng: null, deliveryRadiusKm: 8,
  });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/settings`, { cache: 'no-store' });
        if (!alive) return;
        if (res.ok) {
          const s = await res.json();
          /* the admin's landing content is Bites Theory's */
          if (s.landingContent && !own) {
            setContent({ ...DEFAULT_LANDING, ...s.landingContent });
          }
          setLocation({
            storeAddress: s.storeAddress ?? null,
            storeLat: s.storeLat != null ? Number(s.storeLat) : null,
            storeLng: s.storeLng != null ? Number(s.storeLng) : null,
            deliveryRadiusKm: Number(s.deliveryRadiusKm ?? 8),
          });
        }
      } catch {
        /* keep defaults */
      } finally {
        if (alive) setLoaded(true);
      }
    })();
    return () => { alive = false; };
  }, []);

  return { content, location, loaded };
}
