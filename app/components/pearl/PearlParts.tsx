'use client';

/** Pearl Platter building blocks: veg mark, dish photo, ADD / stepper, dish row. */

import { useState } from 'react';
import Link from 'next/link';
import { Product, money, effectivePrice, hasOffer, imgUrl } from '../../lib/bite';
import { useCart } from '../../providers/CartProvider';
import { posterOf, videoSrc } from '../../lib/media';

export function VegMark() {
  return (
    <svg className="pp-veg" viewBox="0 0 16 16" role="img" aria-label="Veg">
      <rect x="1" y="1" width="14" height="14" rx="2" fill="none" stroke="#1F7A3A" strokeWidth="1.6" />
      <circle cx="8" cy="8" r="3.4" fill="#1F7A3A" />
    </svg>
  );
}

export function Cloche({ size = 40, color = '#0B2545', opacity = 0.28 }: { size?: number; color?: string; opacity?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" style={{ opacity }}>
      <path d="M22 82 A38 38 0 0 1 98 82" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" />
      <path d="M12 87 H108" stroke={color} strokeWidth="5.5" strokeLinecap="round" />
      <path d="M60 44 V41" stroke={color} strokeWidth="4" strokeLinecap="round" />
      <circle cx="60" cy="32" r="9" fill={color} />
    </svg>
  );
}

/** The dish photo, or a quiet pearl placeholder (never a broken image). */
export function DishPhoto({ p, iconSize = 40 }: { p: Product; iconSize?: number }) {
  const [failed, setFailed] = useState(false);
  if (!p.image && p.videoUrl) {
    const poster = posterOf(p.videoUrl, 480);
    return poster ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img className="pp-photo" src={poster} alt="" loading="lazy" />
    ) : (
      <video className="pp-photo" src={`${videoSrc(p.videoUrl, 480)}#t=0.5`} muted playsInline preload="metadata" aria-hidden="true" />
    );
  }
  if (p.image && !failed) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="pp-photo" src={imgUrl(p.image)} alt="" loading="lazy" onError={() => setFailed(true)} />;
  }
  return (
    <span className="pp-ph">
      <Cloche size={iconSize} />
    </span>
  );
}

export function hasPhoto(p: Product) {
  return !!p.image || !!p.videoUrl;
}

/** small ▶ mark on a dish photo when the dish has a clip */
export function VideoMark({ p }: { p: Product }) {
  if (!p.videoUrl) return null;
  return (
    <span className="pp-has-video" aria-hidden="true">
      <svg width="10" height="10" viewBox="0 0 24 24" fill="#fff"><path d="M7 4v16l13-8z" /></svg>
    </span>
  );
}

export function Price({ p }: { p: Product }) {
  return (
    <span className="pp-price">
      {money(effectivePrice(p))}
      {hasOffer(p) && <s>{money(p.price)}</s>}
    </span>
  );
}

/** ADD → − n + ; "Sold out" when the kitchen marked it so. */
export function DishAction({ p, round = false }: { p: Product; round?: boolean }) {
  const { cart, add, sub } = useCart();
  const qty = cart[p.id] || 0;
  if (p.stockStatus === 'out_of_stock') return <span className="pp-sold">Sold out</span>;
  if (qty > 0) {
    return (
      <div className="pp-step">
        <button type="button" onClick={() => sub(p.id)} aria-label={`Remove one ${p.name}`}>−</button>
        <span aria-live="polite">{qty}</span>
        <button type="button" onClick={() => add(p.id, p.stockQty)} aria-label={`Add one more ${p.name}`}>+</button>
      </div>
    );
  }
  return (
    <button
      type="button"
      className={`pp-add ${round ? 'round' : ''}`}
      onClick={() => add(p.id, p.stockQty)}
      aria-label={`Add ${p.name} to cart`}
    >
      {round ? '+' : 'ADD'}
    </button>
  );
}

export function DishMeta({ p, label }: { p: Product; label?: string }) {
  const low = p.stockStatus === 'low_stock' || p.stockStatus === 'low';
  return (
    <div className="pp-meta">
      {p.isVeg !== false && <VegMark />}
      {p.specialTag ? <span className="pp-best">{p.specialTag}</span> : label ? <small>{label}</small> : null}
      {hasOffer(p) && <span className="pp-best">{Math.round((1 - p.offerPrice / p.price) * 100)}% off</span>}
      {low && p.stockStatus !== 'out_of_stock' && <span className="pp-low">Only a few left</span>}
    </div>
  );
}

/** Menu row: words on the left, photo on the right with ADD over its edge. */
export function DishRow({ p }: { p: Product }) {
  const img = hasPhoto(p);
  return (
    <article className={`pp-row ${p.stockStatus === 'out_of_stock' ? 'out' : ''}`}>
      <div className="pp-row-i">
        <DishMeta p={p} />
        <h3 className="pp-row-name pp-serif">
          <Link href={`/product/${p.id}`}>{p.name}</Link>
        </h3>
        <Price p={p} />
        {p.description && <p className="pp-row-d">{p.description}</p>}
      </div>
      <div className={`pp-row-m ${img ? '' : 'noimg'}`}>
        {img && (
          <Link href={`/product/${p.id}`} className="pp-row-img" aria-label={`View ${p.name}`}>
            <DishPhoto p={p} iconSize={34} />
            <VideoMark p={p} />
          </Link>
        )}
        <div className="pp-row-act">
          <DishAction p={p} />
        </div>
      </div>
    </article>
  );
}
