'use client';

/**
 * Bites Theory menu (phone): title, search, filters (bestsellers,
 * under ₹100, biggest savings, high protein), sticky category tabs and
 * dish rows with the app-price comparison. Reads ?q= and ?cat=.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Category, Product, effectivePrice } from '../../lib/bite';
import { menuSections } from '../../lib/storefront';
import { useBrand } from '../../providers/BrandProvider';
import { DishRow, Ico, useCompare } from './BtParts';

const BUDGET = 100;
const PROTEIN = 15;

export default function BtMenu({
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
  const compare = useCompare();
  const [q, setQ] = useState(initialQ);
  const [searchOpen, setSearchOpen] = useState(!!initialQ);
  const [best, setBest] = useState(false);
  const [budget, setBudget] = useState(false);
  const [savings, setSavings] = useState(false);
  const [protein, setProtein] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const tabsRef = useRef<HTMLElement>(null);

  const veg = useMemo(() => products.filter((p) => p.isVeg !== false || !brand.features.pureVeg), [products, brand.features.pureVeg]);
  const hasCompare = useMemo(() => veg.some((p) => compare(p)), [veg, compare]);
  const hasProtein = useMemo(() => veg.some((p) => p.protein >= PROTEIN), [veg]);
  const topPct = useMemo(() => {
    let m = 0;
    for (const p of veg) {
      const c = compare(p);
      if (c) m = Math.max(m, c.saveUpTo / Math.max(...c.apps.map((a) => a.price)));
    }
    return Math.floor(m * 100);
  }, [veg, compare]);
  const appNames = useMemo(() => {
    const s = new Set<string>();
    veg.forEach((p) => compare(p)?.apps.forEach((a) => s.add(a.name)));
    const a = [...s];
    return a.length > 1 ? `${a.slice(0, -1).join(', ')} & ${a[a.length - 1]}` : a[0] || '';
  }, [veg, compare]);

  const list = useMemo(
    () =>
      veg.filter(
        (p) =>
          (!best || p.isTodaysSpecial || !!p.specialTag) &&
          (!budget || effectivePrice(p) < BUDGET) &&
          (!protein || p.protein >= PROTEIN) &&
          (!savings || !!compare(p)),
      ),
    [veg, best, budget, protein, savings, compare],
  );
  const sections = useMemo(() => {
    const s = menuSections(list, categories, q);
    if (!savings) return s;
    /* biggest saving first inside each section */
    return s.map((sec) => ({
      ...sec,
      items: [...sec.items].sort((a, b) => (compare(b)?.saveUpTo || 0) - (compare(a)?.saveUpTo || 0)),
    }));
  }, [list, categories, q, savings, compare]);
  const total = sections.reduce((n, s) => n + s.items.length, 0);
  const filtering = !!(q || best || budget || savings || protein);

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
      const el = document.getElementById(`bx-cat-${s.category.id}`);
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
      document.getElementById(`bx-cat-${initialCat}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => clearTimeout(t);
  }, [initialCat, loading]);

  const go = (id: number) => {
    setActive(id);
    document.getElementById(`bx-cat-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const pill = (on: boolean, set: (f: (b: boolean) => boolean) => void, label: string) => (
    <button type="button" className={`bx-pill ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => set((b) => !b)}>{label}</button>
  );

  return (
    <div className="bx-root">
      <div className="bx-mhead">
        <div className="bx-mhead-row">
          <Link href="/" className="bx-iconbtn" aria-label="Back to home">{Ico.back(20)}</Link>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1>Menu</h1>
            <div className="bx-mhead-sub">
              {loading ? 'Loading…' : `${total} dish${total === 1 ? '' : 'es'}${brand.features.pureVeg ? ' · 100% veg' : ''}`}
            </div>
          </div>
          <button
            type="button"
            className="bx-iconbtn"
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
              Ico.search(20)
            )}
          </button>
        </div>
        {searchOpen && (
          <div className="bx-msearch">
            <label>
              <span style={{ color: '#4B5563', display: 'flex' }}>{Ico.search(18)}</span>
              <span className="bx-sr">Search the menu</span>
              <input type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search dishes…" autoFocus />
            </label>
          </div>
        )}
        <div className="bx-filters">
          {pill(best, setBest, 'Bestsellers')}
          {pill(budget, setBudget, `Under ₹${BUDGET}`)}
          {hasCompare && pill(savings, setSavings, 'Biggest savings')}
          {hasProtein && pill(protein, setProtein, 'High protein')}
        </div>
      </div>

      {!loading && sections.length > 1 && (
        <nav className="bx-tabs" aria-label="Menu sections" ref={tabsRef}>
          {sections.map((s) => (
            <button
              key={s.category.id}
              type="button"
              data-tab={s.category.id}
              className={`bx-tab ${active === s.category.id ? 'on' : ''}`}
              aria-current={active === s.category.id ? 'true' : undefined}
              onClick={() => go(s.category.id)}
            >
              {s.category.name}
            </button>
          ))}
        </nav>
      )}

      {!loading && hasCompare && topPct >= 5 && !filtering && (
        <div className="bx-note bx-rise">
          <span style={{ color: '#F59E0B', display: 'flex', flex: 'none' }}>{Ico.tag(22)}</span>
          <span><b>Prices here are up to {topPct}% lower</b> than on {appNames}.</span>
        </div>
      )}

      {loading ? (
        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {[0, 1, 2, 3].map((i) => <div key={i} className="bx-skel" style={{ height: 130 }} />)}
        </div>
      ) : error ? (
        <div className="bx-empty"><h3>We couldn’t load the menu</h3><p>{error}</p></div>
      ) : !sections.length ? (
        <div className="bx-empty">
          <h3>{filtering ? 'Nothing matches' : 'Our menu is being updated'}</h3>
          <p>{q ? `No dishes match “${q}”.` : filtering ? 'Try removing a filter.' : 'Please check back in a few minutes.'}</p>
        </div>
      ) : (
        sections.map((s) => (
          <section key={s.category.id} id={`bx-cat-${s.category.id}`} data-cat={s.category.id} className="bx-msec" aria-labelledby={`bx-h-${s.category.id}`}>
            <div className="bx-msec-h">
              <h2 id={`bx-h-${s.category.id}`}>{s.category.name}</h2>
              <span>· {s.items.length} item{s.items.length === 1 ? '' : 's'}</span>
            </div>
            <div className="bx-rows">
              {s.items.map((p) => <DishRow key={p.id} p={p} cmp={compare(p)} />)}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
