'use client';

/**
 * Bites Theory building blocks: veg mark, dish photo, price with the
 * Zomato/Swiggy comparison, ADD / stepper, dish row and dish card.
 */

import { useCallback, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Category, Product, money, effectivePrice, hasOffer, imgUrl } from '../../lib/bite';
import { compareFor, useStorefront, type PriceComparison } from '../../lib/storefront';
import { useCart } from '../../providers/CartProvider';
import { posterOf, videoSrc } from '../../lib/media';

export function VegMark() {
  return (
    <svg className="bx-veg" viewBox="0 0 16 16" role="img" aria-label="Veg">
      <rect x="1" y="1" width="14" height="14" rx="2.5" fill="#fff" stroke="#2E7D32" strokeWidth="1.6" />
      <circle cx="8" cy="8" r="3.4" fill="#2E7D32" />
    </svg>
  );
}

export const Ico = {
  arrow: (s = 16) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
  ),
  back: (s = 20) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
  ),
  search: (s = 20) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
  ),
  tag: (s = 18) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12 12 20 4 12V4h8z" /><circle cx="8.5" cy="8.5" r="1.5" /></svg>
  ),
  plate: (s = 40) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5.5" /></svg>
  ),
};

/** The dish photo (or the clip's poster), else a soft green plate. Never a broken image. */
export function DishPhoto({ p, iconSize = 40 }: { p: Product; iconSize?: number }) {
  const [failed, setFailed] = useState(false);
  if (!p.image && p.videoUrl) {
    const poster = posterOf(p.videoUrl, 480);
    return poster ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img className="bx-photo" src={poster} alt="" loading="lazy" />
    ) : (
      <video className="bx-photo" src={`${videoSrc(p.videoUrl, 480)}#t=0.5`} muted playsInline preload="metadata" aria-hidden="true" />
    );
  }
  if (p.image && !failed) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="bx-photo" src={imgUrl(p.image)} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />;
  }
  return <span className="bx-ph">{Ico.plate(iconSize)}</span>;
}

export function hasPhoto(p: Product) {
  return !!p.image || !!p.videoUrl;
}

/** Zomato/Swiggy comparison for any dish (null when there's nothing honest to show). */
export function useCompare() {
  const { storefront } = useStorefront();
  return useCallback((p: Product): PriceComparison | null => compareFor(p, storefront), [storefront]);
}

/** Our price; the old price struck through only when there are no app prices to compare. */
export function Price({ p, cmp }: { p: Product; cmp: PriceComparison | null }) {
  return (
    <span className="bx-price">
      <b>{money(effectivePrice(p))}</b>
      {!cmp && hasOffer(p) ? <s>{money(p.price)}</s> : null}
    </span>
  );
}

/* app names in a darker shade of each app's colour, so they read on white */
export const APP_INK: Record<string, string> = { zomato: '#CB202D', swiggy: '#C2410C', toing: '#BE185D' };

/** "Zomato ₹139 · Swiggy ₹139 · Toing ₹129" — each app's own price, struck through. */
export function AppPrices({ cmp, dark = false }: { cmp: PriceComparison | null; dark?: boolean }) {
  if (!cmp) return null;
  return (
    <span className={`bx-apps ${dark ? 'dark' : ''}`} aria-label={`On ${cmp.apps.map((a) => `${a.name} ${money(a.price)}`).join(', ')}`}>
      {cmp.apps.map((a) => (
        <span key={a.key} className="bx-ap" aria-hidden="true">
          <i style={dark ? undefined : { color: APP_INK[a.key] }}>{a.name}</i>
          <s>{money(a.price)}</s>
        </span>
      ))}
    </span>
  );
}

export function SavePill({ cmp }: { cmp: PriceComparison | null }) {
  if (!cmp) return null;
  return <span className="bx-save">Save {money(cmp.saveUpTo)}</span>;
}

/** ADD → − n + ; "Sold out" when the kitchen marked it so. */
export function DishAction({ p }: { p: Product }) {
  const { cart, add, sub } = useCart();
  const qty = cart[p.id] || 0;
  if (p.stockStatus === 'out_of_stock') return <span className="bx-sold">Sold out</span>;
  if (qty > 0) {
    return (
      <div className="bx-step">
        <button type="button" onClick={() => sub(p.id)} aria-label={`Remove one ${p.name}`}>−</button>
        <span aria-live="polite">{qty}</span>
        <button type="button" onClick={() => add(p.id, p.stockQty)} aria-label={`Add one more ${p.name}`}>+</button>
      </div>
    );
  }
  return (
    <button type="button" className="bx-add bx-press" onClick={() => add(p.id, p.stockQty)} aria-label={`Add ${p.name} to cart`}>
      ADD
    </button>
  );
}

export function DishMeta({ p }: { p: Product }) {
  const low = p.stockStatus === 'low_stock' || p.stockStatus === 'low';
  const tag = p.specialTag || (p.isTodaysSpecial ? 'Today’s special' : '');
  return (
    <div className="bx-meta">
      {p.isVeg !== false && <VegMark />}
      {tag && <span className="bx-tag">{tag}</span>}
      {low && <span className="bx-low">Only a few left</span>}
    </div>
  );
}

function macroLine(p: Product) {
  return [p.protein > 0 ? `${p.protein}g protein` : '', p.calories > 0 ? `${p.calories} kcal` : ''].filter(Boolean).join(' · ');
}

/** Menu row: words on the left, photo on the right with ADD over its edge. */
export function DishRow({ p, cmp }: { p: Product; cmp: PriceComparison | null }) {
  const img = hasPhoto(p);
  const macros = macroLine(p);
  return (
    <article className={`bx-row ${p.stockStatus === 'out_of_stock' ? 'out' : ''}`}>
      <div className="bx-row-i">
        <DishMeta p={p} />
        <h3 className="bx-row-name">
          <Link href={`/product/${p.id}`}>{p.name}</Link>
        </h3>
        <div className="bx-meta">
          <Price p={p} cmp={cmp} />
          <SavePill cmp={cmp} />
        </div>
        <AppPrices cmp={cmp} />
        {macros && <span className="bx-macro">{macros}</span>}
        {p.description && <p className="bx-row-d">{p.description}</p>}
      </div>
      <div className={`bx-row-m ${img ? '' : 'noimg'}`}>
        {img && (
          <Link href={`/product/${p.id}`} className="bx-row-img" aria-label={`View ${p.name}`}>
            <DishPhoto p={p} iconSize={34} />
          </Link>
        )}
        <div className="bx-row-act">
          <DishAction p={p} />
        </div>
      </div>
    </article>
  );
}

/** Horizontal card (bestsellers). */
export function DishCard({ p, cmp }: { p: Product; cmp: PriceComparison | null }) {
  const tag = p.specialTag || (p.isTodaysSpecial ? 'Today’s special' : '');
  return (
    <article className="bx-card" role="listitem">
      <Link href={`/product/${p.id}`} className="bx-card-img" aria-label={`View ${p.name}`}>
        <DishPhoto p={p} iconSize={46} />
        {tag && <span className="bx-card-tag">{tag}</span>}
      </Link>
      <div className="bx-card-b">
        <div className="bx-meta">
          {p.isVeg !== false && <VegMark />}
          <h3 className="bx-card-name"><Link href={`/product/${p.id}`}>{p.name}</Link></h3>
        </div>
        <div className="bx-meta">
          <Price p={p} cmp={cmp} />
          <SavePill cmp={cmp} />
        </div>
        <AppPrices cmp={cmp} />
        <div className="bx-card-f"><DishAction p={p} /></div>
      </div>
    </article>
  );
}

/* ───────── category icons (line drawings by name; admin photo or initials otherwise) ───────── */

const TINTS = [
  { bg: '#FFF4DC', ink: '#B45309' },
  { bg: '#E8F5E9', ink: '#2E7D32' },
  { bg: '#FDECEA', ink: '#B42318' },
];

const svg = (d: ReactNode) => (
  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);

const CAT_ICONS: [RegExp, ReactNode][] = [
  [/thali/i, svg(<><circle cx="12" cy="12" r="9" /><circle cx="9" cy="10" r="2" /><circle cx="15" cy="10" r="2" /><path d="M8 15.5h8" /></>)],
  [/combo|meal/i, svg(<><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M12 6v13M3 12h9" /></>)],
  [/starter|fries|snack/i, svg(<><path d="M4 11h16l-1.5 8h-13z" /><path d="M8 11 7 4M12 11V3M16 11l1-7" /></>)],
  [/chinese|noodle/i, svg(<><path d="M4 12h16a8 8 0 0 1-16 0z" /><path d="M8 9c0-3 2-5 6-6M12 9c0-2 1-4 4-5" /></>)],
  [/paneer/i, svg(<><rect x="4" y="5" width="7" height="7" rx="1.5" /><rect x="13" y="5" width="7" height="7" rx="1.5" /><rect x="8.5" y="13" width="7" height="7" rx="1.5" /></>)],
  [/dal/i, svg(<><path d="M5 10h14v3a7 7 0 0 1-14 0z" /><path d="M3 10h18" /></>)],
  [/rice|biryani|pulao/i, svg(<><path d="M4 13h16l-2 7H6z" /><path d="M7 13c0-4 2-7 5-7s5 3 5 7" /></>)],
  [/bread|roti|naan|paratha/i, svg(<><ellipse cx="12" cy="12" rx="9" ry="7" /><path d="M8 10h.01M12 13h.01M15 9h.01" /></>)],
  [/dessert|sweet|side/i, svg(<><path d="M6 11h12l-1 9H7z" /><path d="M8 11a4 4 0 0 1 8 0" /></>)],
  [/beverage|drink|shake|juice|lassi/i, svg(<><path d="M7 4h10l-1.5 16h-7z" /><path d="M7.5 9h9" /></>)],
  [/main|sabzi|curry|veg/i, svg(<><path d="M3 11h18a9 9 0 0 1-18 0z" /><path d="M9 7c0-2 1-3 3-4M14 7c0-2 1-3 3-4" /></>)],
];

export function CategoryIcon({ c, i }: { c: Category; i: number }) {
  const t = TINTS[i % TINTS.length];
  const hit = CAT_ICONS.find(([re]) => re.test(c.name));
  return (
    <span className="bx-cat-ic" style={{ background: t.bg, color: t.ink }}>
      {hit ? (
        hit[1]
      ) : c.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imgUrl(c.image)} alt="" loading="lazy" />
      ) : (
        c.name.slice(0, 2)
      )}
    </span>
  );
}

/** "Starters & Fries" → "Starters"; keeps tiles to one or two short lines */
export function shortCat(name: string) {
  return name.split(/\s*[&,]\s*/)[0].replace(/\bSpecials?\b/i, '').trim() || name;
}
