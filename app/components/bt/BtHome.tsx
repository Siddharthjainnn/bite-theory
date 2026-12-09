'use client';

/**
 * Bites Theory home (phone): greeting + search (with voice), "order direct"
 * savings hero, categories, bestsellers, trust strip, meals under ₹100,
 * full-menu link. Dishes, prices and app prices all come from the backend;
 * the hero only shows when the owner has entered app prices.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Category, Product, money, effectivePrice } from '../../lib/bite';
import { useLanding } from '../../lib/useLanding';
import { useBrand } from '../../providers/BrandProvider';
import { useMenu } from '../MenuProvider';
import NotificationBell from '../NotificationBell';
import { CategoryIcon, DishCard, DishRow, Ico, shortCat, useCompare } from './BtParts';

const BUDGET = 100;
const MEAL_MIN = 50;

function initialsOf(s?: string | null) {
  const t = String(s || '').trim();
  return t ? t[0].toUpperCase() : 'B';
}

export function BtHeader({ onMenu }: { onMenu?: () => void }) {
  const brand = useBrand();
  const { content } = useLanding();
  const { openMenu } = useMenu();
  const { data: session } = useSession();
  const user = session?.user as { name?: string | null; email?: string | null; image?: string | null } | undefined;
  const city = content.city || 'Indore';
  const logo = content.logoUrl || brand.logo;
  return (
    <header className="bx-head">
      <Link href="/" aria-label={`${content.brandName || brand.name} home`} style={{ flex: 'none' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="bx-logo" src={logo} alt="" />
      </Link>
      <div className="bx-loc">
        <small>DELIVERING IN</small>
        <b>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#2E7D32" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" />
          </svg>
          {city}
        </b>
      </div>
      <NotificationBell />
      <button type="button" className="bx-iconbtn" onClick={onMenu || openMenu} aria-label="Open menu and profile">
        {user?.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.image} alt="" referrerPolicy="no-referrer" />
        ) : (
          initialsOf(user?.name || user?.email)
        )}
      </button>
    </header>
  );
}

function greetingFor(h: number) {
  if (h < 5) return 'Hello';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

type SR = { lang: string; interimResults: boolean; maxAlternatives: number; start(): void; stop(): void; onresult: ((e: { results: { 0: { 0: { transcript: string } } } }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
function speechCtor(): (new () => SR) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function SearchBox({ hint }: { hint: string }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [micOk, setMicOk] = useState(false);
  const [listening, setListening] = useState(false);
  const rec = useRef<SR | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setMicOk(!!speechCtor()), 0);
    return () => clearTimeout(t);
  }, []);
  const go = (term: string) => router.push(term ? `/menu?q=${encodeURIComponent(term)}` : '/menu');
  function mic() {
    const Ctor = speechCtor();
    if (!Ctor) return;
    if (listening) {
      try { rec.current?.stop(); } catch {}
      setListening(false);
      return;
    }
    const r = new Ctor();
    r.lang = 'en-IN';
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      const t = e?.results?.[0]?.[0]?.transcript || '';
      setListening(false);
      if (t) { setQ(t); go(t); }
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    try { r.start(); } catch { setListening(false); }
  }
  return (
    <form className="bx-search" role="search" onSubmit={(e) => { e.preventDefault(); go(q.trim()); }}>
      <span style={{ color: '#4B5563', display: 'flex' }}>{Ico.search(19)}</span>
      <label className="bx-sr" htmlFor="bx-q">Search dishes</label>
      <input id="bx-q" type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={listening ? 'Listening…' : hint} />
      {micOk && (
        <>
          <hr />
          <button type="button" className={`bx-mic ${listening ? 'on' : ''}`} onClick={mic} aria-pressed={listening} aria-label={listening ? 'Stop voice search' : 'Search by voice'}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
          </button>
        </>
      )}
    </form>
  );
}

const rise = (i: number, cls = '') => ({ className: `${cls} bx-rise`.trim(), style: { animationDelay: `${Math.min(i, 8) * 60}ms` } });

export default function BtHome({
  products,
  categories,
  loading,
  error,
  extra,
}: {
  products: Product[];
  categories: Category[];
  loading: boolean;
  error?: string;
  /** launch card, store-closed notice and live order card, from the page */
  extra?: ReactNode;
}) {
  const brand = useBrand();
  const compare = useCompare();
  const { data: session } = useSession();
  const firstName = String(session?.user?.name || '').trim().split(/\s+/)[0] || '';
  const [hello, setHello] = useState('Hello');
  useEffect(() => {
    const t = setTimeout(() => setHello(greetingFor(new Date().getHours())), 0);
    return () => clearTimeout(t);
  }, []);

  const live = useMemo(() => products.filter((p) => p.isVeg !== false || !brand.features.pureVeg), [products, brand.features.pureVeg]);
  const inStock = useMemo(() => live.filter((p) => p.stockStatus !== 'out_of_stock'), [live]);

  const cats = useMemo(
    () =>
      [...categories]
        .filter((c) => live.some((p) => p.categoryId === c.id))
        .sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name))
        .slice(0, 8),
    [categories, live],
  );

  const { hero, pct, apps, bestsellers, value } = useMemo(() => {
    const withCmp = inStock.map((p) => ({ p, c: compare(p) }));
    const pctOf = (x: (typeof withCmp)[number]) =>
      x.c ? x.c.saveUpTo / Math.max(...x.c.apps.map((a) => a.price)) : 0;
    const compared = withCmp.filter((x) => x.c);
    const picked = (p: Product) => p.isTodaysSpecial || !!p.specialTag;
    const heroPick = [...compared].sort((a, b) => Number(picked(b.p)) - Number(picked(a.p)) || pctOf(b) - pctOf(a))[0] || null;
    const appNames = [...new Set(compared.flatMap((x) => x.c!.apps.map((a) => a.name)))];
    const best = [...withCmp]
      .sort((a, b) => Number(picked(b.p)) - Number(picked(a.p)) || (b.p.rating || 0) - (a.p.rating || 0) || pctOf(b) - pctOf(a))
      .slice(0, 8)
      .map((x) => x.p);
    /* a proper meal under ₹100 (not a roti or a side): biggest saving first */
    const val = withCmp
      .filter((x) => effectivePrice(x.p) < BUDGET && effectivePrice(x.p) >= MEAL_MIN && !best.includes(x.p))
      .sort((a, b) => (b.c?.saveUpTo || 0) - (a.c?.saveUpTo || 0) || effectivePrice(a.p) - effectivePrice(b.p))
      .slice(0, 4)
      .map((x) => x.p);
    return {
      hero: heroPick,
      pct: compared.length ? Math.floor(Math.max(...compared.map(pctOf)) * 100) : 0,
      apps: appNames,
      bestsellers: best,
      value: val,
    };
  }, [inStock, compare]);

  const appsText = apps.length > 1 ? `${apps.slice(0, -1).join(', ')} & ${apps[apps.length - 1]}` : apps[0] || 'food apps';

  return (
    <div className="bx-root">
      <section {...rise(0, 'bx-hello')}>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: '#4B5563', marginBottom: 4 }}>
          {hello}{firstName ? `, ${firstName}` : ''}
        </div>
        <h1>Ghar jaisa khana, <em>apps se sasta.</em></h1>
        <SearchBox hint={`Search ${cats.slice(0, 3).map((c) => shortCat(c.name).toLowerCase()).join(', ') || 'dishes'}…`} />
      </section>

      {extra}

      {loading ? (
        <div style={{ padding: '22px 20px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="bx-skel" style={{ height: 190 }} />
          <div className="bx-skel" style={{ height: 160 }} />
          <div className="bx-skel" style={{ height: 250 }} />
        </div>
      ) : error ? (
        <div className="bx-empty"><h3>We couldn’t load the menu</h3><p>{error}</p></div>
      ) : !live.length ? (
        <div className="bx-empty"><h3>Our menu is being updated</h3><p>Please check back in a few minutes.</p></div>
      ) : (
        <>
          {hero && hero.c && (
            <section {...rise(1, 'bx-hero')} aria-label="Order direct and save">
              <span className="bx-hero-glow" aria-hidden="true" />
              <span className="bx-kick">ORDER DIRECT</span>
              <h2>Same food. {pct >= 5 ? `Up to ${pct}% less` : 'Less'} than on {appsText}.</h2>
              <Link href={`/product/${hero.p.id}`} className="bx-hero-deal bx-press">
                <span style={{ flex: 1, minWidth: 0 }}>
                  <small>{hero.p.name}</small>
                  <span><b>{money(effectivePrice(hero.p))}</b><s>{money(Math.max(...hero.c.apps.map((a) => a.price)))} on apps</s></span>
                </span>
                <span className="bx-hero-cta">Order now {Ico.arrow(14)}</span>
              </Link>
            </section>
          )}

          {cats.length > 0 && (
            <div {...rise(2)}>
              <div className="bx-sec-h">
                <h2>What’s on the menu</h2>
                <Link href="/menu">See all</Link>
              </div>
              <nav className="bx-cats" aria-label="Menu categories">
                {cats.map((c, i) => (
                  <Link key={c.id} href={`/menu?cat=${c.id}`} className="bx-cat">
                    <CategoryIcon c={c} i={i} />
                    <span>{shortCat(c.name)}</span>
                  </Link>
                ))}
              </nav>
            </div>
          )}

          {bestsellers.length > 0 && (
            <div {...rise(3)}>
              <div className="bx-sec-h">
                <h2>Bestsellers</h2>
                <Link href="/menu">View menu</Link>
              </div>
              <div className="bx-hscroll" role="list">
                {bestsellers.map((p) => <DishCard key={p.id} p={p} cmp={compare(p)} />)}
              </div>
            </div>
          )}

          <div {...rise(4, 'bx-trust')}>
            <div>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2E7D32" strokeWidth="1.9" strokeLinejoin="round" aria-hidden="true"><path d="M3 11 12 4l9 7v9H3z" /><path d="M9 20v-6h6v6" /></svg>
              Our own kitchen
            </div>
            <div>
              <span style={{ color: '#2E7D32' }}>{Ico.tag(22)}</span>
              {apps.length ? 'No app markup' : 'Fair prices'}
            </div>
            <div>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2E7D32" strokeWidth="1.9" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s7-6 7-12a7 7 0 0 0-14 0c0 6 7 12 7 12z" /><circle cx="12" cy="9" r="2.5" /></svg>
              Live tracking
            </div>
          </div>

          {value.length > 0 && (
            <div {...rise(5)}>
              <div className="bx-sec-h"><h2>Meals under ₹{BUDGET}</h2></div>
              <div className="bx-rows">
                {value.map((p) => <DishRow key={p.id} p={p} cmp={compare(p)} />)}
              </div>
            </div>
          )}

          <Link href="/menu" className="bx-cta-out bx-press">
            Browse the full menu · {live.length} dishes
            {Ico.arrow(16)}
          </Link>
        </>
      )}
    </div>
  );
}
