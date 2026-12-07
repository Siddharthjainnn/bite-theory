'use client';

/**
 * Pearl Platter menu (phone): back, title, search, filters (pure veg,
 * bestsellers, under ₹250), sticky cuisine tabs and dish rows.
 * Reads ?q= and ?cat= like the Bites Theory menu.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Category, Product, effectivePrice } from '../../lib/bite';
import { menuSections } from '../../lib/storefront';
import { useBrand } from '../../providers/BrandProvider';
import { DishRow } from './PearlParts';

const BUDGET = 250;

export default function PearlMenu({
  products,
  categories,
  loading,
  error,
  initialQ = '',
  initialCat = null,
}: {
  products: Product[];
  categories: Category[];
  loading: boolean;
  error?: string;
  initialQ?: string;
  initialCat?: number | null;
}) {
  const brand = useBrand();
  const [q, setQ] = useState(initialQ);
  const [searchOpen, setSearchOpen] = useState(!!initialQ);
  const [best, setBest] = useState(false);
  const [budget, setBudget] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const tabsRef = useRef<HTMLDivElement>(null);

  const list = useMemo(
    () =>
      products.filter(
        (p) =>
          (p.isVeg !== false || !brand.features.pureVeg) &&
          (!best || p.isTodaysSpecial || !!p.specialTag) &&
          (!budget || effectivePrice(p) < BUDGET),
      ),
    [products, best, budget, brand.features.pureVeg],
  );
  const sections = useMemo(() => menuSections(list, categories, q), [list, categories, q]);
  const total = sections.reduce((n, s) => n + s.items.length, 0);

  /* highlight the tab of the section on screen */
  useEffect(() => {
    if (!sections.length || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(Number((vis[0].target as HTMLElement).dataset.cat));
      },
      { rootMargin: '-60px 0px -65% 0px' },
    );
    sections.forEach((s) => {
      const el = document.getElementById(`pp-cat-${s.category.id}`);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [sections]);

  /* keep the active tab in view (scroll the tab row only) */
  useEffect(() => {
    const row = tabsRef.current;
    const el = row?.querySelector<HTMLElement>(`[data-tab="${active}"]`);
    if (!row || !el) return;
    row.scrollTo({ left: el.offsetLeft - row.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
  }, [active]);

  /* deep link: /menu?cat=ID */
  useEffect(() => {
    if (!initialCat || loading) return;
    const t = setTimeout(() => {
      setActive(initialCat);
      document.getElementById(`pp-cat-${initialCat}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => clearTimeout(t);
  }, [initialCat, loading]);

  const go = (id: number) => {
    setActive(id);
    document.getElementById(`pp-cat-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="pp-root">
      <div className="pp-mhead">
        <div className="pp-mhead-row">
          <Link href="/" className="pp-iconbtn" aria-label="Back to home">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
          </Link>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 className="pp-serif">Our menu</h1>
            <div className="pp-mhead-sub">
              {loading ? 'Loading…' : `${total} dish${total === 1 ? '' : 'es'}${brand.features.pureVeg ? ' · 100% pure veg' : ''}`}
            </div>
          </div>
          <button
            type="button"
            className="pp-iconbtn"
            aria-label={searchOpen ? 'Close search' : 'Search the menu'}
            aria-expanded={searchOpen}
            onClick={() => {
              if (searchOpen) setQ('');
              setSearchOpen((o) => !o);
            }}
          >
            {searchOpen ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            )}
          </button>
        </div>
        {searchOpen && (
          <div className="pp-msearch">
            <label>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5A6B82" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              <span className="pp-sr">Search the menu</span>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search dishes…" autoFocus />
            </label>
          </div>
        )}
        <div className="pp-filters" style={{ paddingBottom: 12 }}>
          {brand.features.pureVeg && (
            <span className="pp-pill veg">
              <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="2" fill="none" stroke="#1F7A3A" strokeWidth="1.8" /><circle cx="8" cy="8" r="3.4" fill="#1F7A3A" /></svg>
              Pure veg
            </span>
          )}
          <button type="button" className={`pp-pill ${best ? 'on' : ''}`} aria-pressed={best} onClick={() => setBest((b) => !b)}>Bestsellers</button>
          <button type="button" className={`pp-pill ${budget ? 'on' : ''}`} aria-pressed={budget} onClick={() => setBudget((b) => !b)}>Under ₹{BUDGET}</button>
        </div>
      </div>

      {!loading && sections.length > 1 && (
        <nav className="pp-tabs" aria-label="Menu sections" ref={tabsRef}>
          {sections.map((s) => (
            <button
              key={s.category.id}
              type="button"
              data-tab={s.category.id}
              className={`pp-tab ${active === s.category.id ? 'on' : ''}`}
              aria-current={active === s.category.id ? 'true' : undefined}
              onClick={() => go(s.category.id)}
            >
              {s.category.name}
            </button>
          ))}
        </nav>
      )}

      {loading ? (
        <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {[0, 1, 2, 3].map((i) => <div key={i} className="pp-skel" style={{ height: 130 }} />)}
        </div>
      ) : error ? (
        <div className="pp-empty"><h3 className="pp-serif">We couldn’t load the menu</h3><p>{error}</p></div>
      ) : !sections.length ? (
        <div className="pp-empty">
          <h3 className="pp-serif">{q || best || budget ? 'Nothing matches' : 'Our menu is almost ready'}</h3>
          <p>{q ? `No dishes match “${q}”.` : best || budget ? 'Try removing a filter.' : 'Fresh dishes are being added. Please check back soon.'}</p>
        </div>
      ) : (
        sections.map((s) => (
          <section key={s.category.id} id={`pp-cat-${s.category.id}`} data-cat={s.category.id} className="pp-msec" aria-labelledby={`pp-h-${s.category.id}`}>
            <div className="pp-msec-h">
              <h2 id={`pp-h-${s.category.id}`} className="pp-serif">{s.category.name}</h2>
              <span>{s.items.length} dish{s.items.length === 1 ? '' : 'es'}</span>
            </div>
            <div className="pp-rows">
              {s.items.map((p) => <DishRow key={p.id} p={p} />)}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
