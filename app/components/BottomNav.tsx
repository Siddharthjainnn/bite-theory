'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCart } from '../providers/CartProvider';
import { useBrand } from '../providers/BrandProvider';

/* Pearl Platter: line icons in place of emoji */
const line = (d: React.ReactNode) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);
const PP_ICONS: Record<string, React.ReactNode> = {
  '/': line(<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />),
  '/menu': line(<path d="M4 6h16M4 12h16M4 18h10" />),
  '/cart': line(<><path d="M6 7h12l-1 13H7z" /><path d="M9 7a3 3 0 0 1 6 0" /></>),
  '/orders': line(<><path d="M7 3h10v18l-2.5-1.6L12 21l-2.5-1.6L7 21z" /><path d="M10 8h4M10 12h4" /></>),
  '/account/profile': line(<><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>),
};

const TABS = [
  { href: '/', icon: '🏠', label: 'Home', match: (p: string) => p === '/' },
  { href: '/menu', icon: '🍽️', label: 'Menu', match: (p: string) => p.startsWith('/menu') || p.startsWith('/product') },
  { href: '/cart', icon: '🛒', label: 'Cart', match: (p: string) => p.startsWith('/cart') },
  { href: '/orders', icon: '📋', label: 'Orders', match: (p: string) => p.startsWith('/orders') },
  { href: '/account/profile', icon: '👤', label: 'Account', match: (p: string) => p.startsWith('/account') },
];

export default function BottomNav() {
  const pathname = usePathname() || '/';
  const { count } = useCart();
  const pearl = useBrand().slug === 'pearl-platter';

  return (
    <nav className="bt-nav">
      {TABS.map((t) => {
        const on = t.match(pathname);
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`bt-nav-i ${on ? 'on' : ''}`}
          >
            <span className="bt-nav-ic">
              {pearl ? PP_ICONS[t.href] : t.icon}
              {t.href === '/cart' && count > 0 && (
                <em className="bt-nav-badge">{count}</em>
              )}
            </span>
            <span>{t.label}</span>
          </Link>
        );
      })}

    </nav>
  );
}
