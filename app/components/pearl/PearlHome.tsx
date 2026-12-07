'use client';

/**
 * Pearl Platter home (phone): greeting + search, opening-soon card,
 * cuisines, chef's signatures, pure-veg promise, most loved, full menu link.
 * Dishes, categories and the launch card all come from the backend.
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Category, Product } from '../../lib/bite';
import { useLanding } from '../../lib/useLanding';
import { useLaunch } from '../../lib/useLaunch';
import { useBrand } from '../../providers/BrandProvider';
import { useMenu } from '../MenuProvider';
import NotificationBell from '../NotificationBell';
import { DishAction, DishPhoto, DishRow, Price, VegMark, VideoMark } from './PearlParts';
import { ReelsRow } from './Reels';

const TINTS = [
  { bg: '#F6E6D3', ink: '#8A4B14' },
  { bg: '#F3E1DC', ink: '#8C2F23' },
  { bg: '#F4EBCF', ink: '#7A5A0E' },
  { bg: '#E7EEF6', ink: '#1D4E89' },
  { bg: '#EFE6F1', ink: '#6A3A78' },
  { bg: '#E3F0E6', ink: '#1F6B35' },
];

function initialsOf(s?: string | null) {
  const t = String(s || '').trim();
  return t ? t[0].toUpperCase() : 'P';
}

export function PearlHeader() {
  const brand = useBrand();
  const { content } = useLanding();
  const { openMenu } = useMenu();
  const { data: session } = useSession();
  const user = session?.user as { name?: string | null; email?: string | null; image?: string | null } | undefined;
  const city = content.city || 'Indore';
  return (
    <header className="pp-head">
      <Link href="/" className="pp-brand" aria-label={`${brand.name} home`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="pp-logo" src={brand.logo} alt="" />
        <span style={{ minWidth: 0 }}>
          <span className="pp-word">PEARL PLATTER</span>
          <span className="pp-loc">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1D4E89" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" />
            </svg>
            Delivering in {city}
          </span>
        </span>
      </Link>
      <div className="pp-head-act">
        <NotificationBell />
        <button type="button" className="pp-avatar" onClick={openMenu} aria-label="Open menu and profile">
          {user?.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.image} alt="" referrerPolicy="no-referrer" />
          ) : (
            initialsOf(user?.name || user?.email)
          )}
        </button>
      </div>
    </header>
  );
}

function LaunchCard() {
  const { l, visible, left, isOpen, day, step, phone, setPhone, err, doneText, join, onNotify } = useLaunch();
  if (!visible || isOpen) return null;
  return (
    <section className="pp-launch" aria-label="Opening soon">
      <div className="pp-launch-row">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="pp-launch-k">Grand opening{day ? ` · ${day}` : ''}</div>
          <h2 className="pp-launch-h pp-serif">Be the first to taste it</h2>
          {l.showCountdown && left && (
            <div className="pp-timer" role="timer" aria-label={`Opens in ${Number(left.days)} days ${Number(left.hrs)} hours`}>
              <span><b>{left.days}</b>d</span>
              <span><b>{left.hrs}</b>h</span>
              <span><b>{left.min}</b>m</span>
              <span><b>{left.sec}</b>s</span>
            </div>
          )}
        </div>
        {step === 'idle' && (
          <button type="button" className="pp-btn-w" onClick={onNotify}>Notify me</button>
        )}
      </div>
      {step === 'done' && (
        <div className="pp-launch-done" role="status">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9FBBE0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>
          {doneText || "You're on the list. See you there!"}
        </div>
      )}
      {(step === 'phone' || (step === 'saving' && phone)) && (
        <form className="pp-launch-form" onSubmit={(e) => { e.preventDefault(); join(phone); }}>
          <label>
            <span aria-hidden="true">+91</span>
            <span className="pp-sr">Your mobile number</span>
            <input
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={14}
              placeholder="Mobile number"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/[^\d ]/g, ''))}
              autoFocus
            />
          </label>
          <button className="pp-btn-w" type="submit" disabled={step === 'saving' || phone.replace(/\D/g, '').length < 10}>
            {step === 'saving' ? 'Saving…' : 'Notify me'}
          </button>
        </form>
      )}
      {step === 'saving' && !phone && <div className="pp-launch-done">Saving…</div>}
      {err && <div className="pp-launch-err">{err}</div>}
    </section>
  );
}

function greetingFor(h: number) {
  if (h < 5) return 'Hello';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function PearlHome({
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
  /** store-closed notice and live order card, from the page */
  extra?: ReactNode;
}) {
  const router = useRouter();
  const brand = useBrand();
  const { data: session } = useSession();
  const firstName = String(session?.user?.name || '').trim().split(/\s+/)[0] || '';
  const [hello, setHello] = useState('Hello');
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setHello(greetingFor(new Date().getHours())), 0);
    return () => clearTimeout(t);
  }, []);

  const live = useMemo(() => products.filter((p) => p.isVeg !== false || !brand.features.pureVeg), [products, brand.features.pureVeg]);
  const catName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const cuisines = useMemo(
    () =>
      [...categories]
        .filter((c) => live.some((p) => p.categoryId === c.id))
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name)),
    [categories, live],
  );
  const { signatures, loved } = useMemo(() => {
    const inStock = live.filter((p) => p.stockStatus !== 'out_of_stock');
    const byRating = (a: Product, b: Product) => (b.rating || 0) - (a.rating || 0);
    const picked = inStock.filter((p) => p.isTodaysSpecial || p.specialTag);
    const sig = [...picked, ...inStock.filter((p) => !picked.includes(p)).sort(byRating)].slice(0, 6);
    const rest = inStock.filter((p) => !sig.includes(p)).sort(byRating).slice(0, 5);
    return { signatures: sig, loved: rest };
  }, [live]);
  const reels = useMemo(() => live.filter((p) => p.videoUrl && p.stockStatus !== 'out_of_stock').slice(0, 10), [live]);

  return (
    <div className="pp-root">
      <section className="pp-hello">
        <h1 className="pp-serif">
          {hello}{firstName ? `, ${firstName}` : ','}
          <br />
          <em>what are you craving?</em>
        </h1>
        <form
          className="pp-search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            const t = q.trim();
            router.push(t ? `/menu?q=${encodeURIComponent(t)}` : '/menu');
          }}
        >
          <label>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#5A6B82" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <span className="pp-sr">Search dishes</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${brand.searchHints.slice(0, 3).join(', ')}…`} />
          </label>
          <button type="submit" aria-label="Search">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </button>
        </form>
      </section>

      <LaunchCard />
      {extra}

      {loading ? (
        <div style={{ padding: '28px 20px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="pp-skel" style={{ height: 96 }} />
          <div className="pp-skel" style={{ height: 230 }} />
          <div className="pp-skel" style={{ height: 120 }} />
        </div>
      ) : error ? (
        <div className="pp-empty"><h3 className="pp-serif">We couldn’t load the menu</h3><p>{error}</p></div>
      ) : !live.length ? (
        <div className="pp-empty">
          <h3 className="pp-serif">Our menu is almost ready</h3>
          <p>Fresh dishes are being added. Tap “Notify me” and we’ll tell you the moment we open.</p>
        </div>
      ) : (
        <>
          {cuisines.length > 0 && (
            <>
              <div className="pp-sec-h">
                <h2 className="pp-serif">Explore cuisines</h2>
                <Link href="/menu">See all</Link>
              </div>
              <div className="pp-hscroll" role="list">
                {cuisines.map((c, i) => {
                  const t = TINTS[i % TINTS.length];
                  return (
                    <Link key={c.id} href={`/menu?cat=${c.id}`} className="pp-cuisine" role="listitem">
                      <span className="pp-cuisine-ic" style={{ background: t.bg, color: t.ink }}>
                        {c.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={c.image} alt="" loading="lazy" />
                        ) : (
                          c.name.slice(0, 2)
                        )}
                      </span>
                      <span>{c.name}</span>
                    </Link>
                  );
                })}
              </div>
            </>
          )}

          <ReelsRow products={reels} />

          {signatures.length > 0 && (
            <>
              <div className="pp-sec-h">
                <h2 className="pp-serif">Chef’s signatures</h2>
                <Link href="/menu">View menu</Link>
              </div>
              <div className="pp-hscroll" role="list">
                {signatures.map((p) => (
                  <article key={p.id} className="pp-card" role="listitem">
                    <Link href={`/product/${p.id}`} className="pp-card-img" aria-label={`View ${p.name}`}>
                      <DishPhoto p={p} iconSize={44} />
                      <VideoMark p={p} />
                      {(p.specialTag || p.isTodaysSpecial) && <span className="pp-card-tag">{p.specialTag || 'Today’s special'}</span>}
                    </Link>
                    <div className="pp-card-b">
                      <div className="pp-meta">
                        <VegMark />
                        <small>{catName.get(p.categoryId) || ''}</small>
                      </div>
                      <h3 className="pp-card-name pp-serif"><Link href={`/product/${p.id}`}>{p.name}</Link></h3>
                      <div className="pp-card-f">
                        <Price p={p} />
                        <DishAction p={p} round />
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}

          {brand.features.pureVeg && (
            <div className="pp-veg-card">
              <svg width="34" height="34" viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="2.5" fill="#FFFFFF" stroke="#1F7A3A" strokeWidth="1.4" /><circle cx="8" cy="8" r="3.4" fill="#1F7A3A" /></svg>
              <div>
                <b>100% pure vegetarian</b>
                <span>Every dish on our menu, every single day.</span>
              </div>
            </div>
          )}

          {loved.length > 0 && (
            <>
              <div className="pp-sec-h">
                <h2 className="pp-serif">Most loved</h2>
              </div>
              <div className="pp-rows">
                {loved.map((p) => (
                  <DishRow key={p.id} p={p} />
                ))}
              </div>
            </>
          )}

          <Link href="/menu" className="pp-cta-out">
            Browse the full menu
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </Link>
        </>
      )}
    </div>
  );
}
