'use client';

/**
 * Pearl Platter dish page (phone): full-width photo, white sheet with the
 * dish, "more from this cuisine", and a sticky add-to-cart bar.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Category, Product, money, effectivePrice, fetchFavoriteIds, toggleFavorite, imgUrl } from '../../lib/bite';
import { posterOf, prefersLessMotion, videoSrc } from '../../lib/media';
import { useCart } from '../../providers/CartProvider';
import PearlStyle from './PearlStyle';
import { DishMeta, DishPhoto, DishRow, Price } from './PearlParts';

export default function PearlDish({
  product,
  products,
  categories,
  loading,
}: {
  product: Product | undefined;
  products: Product[];
  categories: Category[];
  loading: boolean;
}) {
  const router = useRouter();
  const { cart, add, sub, count, markViewed } = useCart();
  const { data: session } = useSession();
  const userId = (session?.user as { id?: string | number } | undefined)?.id;
  const uid = userId ? Number(userId) : undefined;
  const [fav, setFav] = useState(false);
  const [favBusy, setFavBusy] = useState(false);
  const heroVideo = useRef<HTMLVideoElement>(null);
  /* the dish clip plays on its own unless the phone asks for less motion */
  useEffect(() => {
    const v = heroVideo.current;
    if (v && !prefersLessMotion()) v.play().catch(() => {});
  }, [product?.videoUrl]);
  const pid = product?.id;

  useEffect(() => {
    if (pid) markViewed?.(pid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pid]);

  useEffect(() => {
    if (!uid || !pid) return;
    fetchFavoriteIds(uid).then((ids) => setFav(ids.includes(pid))).catch(() => {});
  }, [uid, pid]);

  async function onHeart() {
    if (!pid) return;
    if (!uid) { router.push(`/login?callbackUrl=/product/${pid}`); return; }
    if (favBusy) return;
    setFavBusy(true);
    setFav((f) => !f);
    try {
      const r = await toggleFavorite(uid, pid);
      setFav(r.favorited);
    } catch {
      setFav((f) => !f);
    } finally {
      setFavBusy(false);
    }
  }

  const back = () => (typeof window !== 'undefined' && window.history.length > 1 ? router.back() : router.push('/menu'));
  const cat = categories.find((c) => c.id === product?.categoryId);
  const more = useMemo(
    () => products.filter((p) => p.categoryId === product?.categoryId && p.id !== product?.id && p.stockStatus !== 'out_of_stock').slice(0, 4),
    [products, product],
  );

  if (!product) {
    return (
      <div className="pp-stage">
        <PearlStyle />
        <main className="pp-app">
          {loading ? (
            <div style={{ padding: 20 }}><div className="pp-skel" style={{ height: 320 }} /></div>
          ) : (
            <div className="pp-empty" style={{ marginTop: 80 }}>
              <h3 className="pp-serif">This dish isn’t on the menu</h3>
              <p><Link href="/menu">See the full menu</Link></p>
            </div>
          )}
        </main>
      </div>
    );
  }

  const p = product;
  const qty = cart[p.id] || 0;
  const soldOut = p.stockStatus === 'out_of_stock';
  const facts = [
    p.rating > 0 ? `★ ${p.rating.toFixed(1)}` : '',
    p.calories > 0 ? `${p.calories} kcal` : '',
    p.protein > 0 ? `${p.protein}g protein` : '',
  ].filter(Boolean);

  return (
    <div className="pp-stage">
      <PearlStyle />
      <main className="pp-app">
        <div className="pp-hero">
          {p.videoUrl ? (
            <video
              ref={heroVideo}
              src={videoSrc(p.videoUrl, 1080)}
              poster={posterOf(p.videoUrl, 1080) || (p.image ? imgUrl(p.image) : undefined)}
              muted
              loop
              playsInline
              preload="metadata"
              aria-label={`${p.name}, video`}
            />
          ) : (
            <DishPhoto p={p} iconSize={64} />
          )}
          <button type="button" className="pp-hero-btn" style={{ left: 16 }} onClick={back} aria-label="Back">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
          </button>
          <button type="button" className="pp-hero-btn" style={{ right: 16 }} onClick={onHeart} aria-pressed={fav} aria-label={fav ? 'Remove from favourites' : 'Save to favourites'}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill={fav ? '#C2410C' : 'none'} stroke={fav ? '#C2410C' : 'currentColor'} strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-9-9a4.6 4.6 0 0 1 9-2.3A4.6 4.6 0 0 1 21 11c-2 4.6-9 9-9 9z" /></svg>
          </button>
        </div>

        <section className="pp-sheet">
          <DishMeta p={p} label={cat?.name} />
          <h1 className="pp-serif">{p.name}</h1>
          <div style={{ marginTop: 10 }}><Price p={p} /></div>
          {p.description && <p className="pp-sheet-d">{p.description}</p>}
          {facts.length > 0 && (
            <div className="pp-facts">{facts.map((f) => <span key={f}>{f}</span>)}</div>
          )}
        </section>

        {more.length > 0 && (
          <>
            <div className="pp-sec-h"><h2 className="pp-serif">More {cat?.name ? `from ${cat.name}` : 'to try'}</h2></div>
            <div className="pp-rows">{more.map((m) => <DishRow key={m.id} p={m} />)}</div>
          </>
        )}

        <div className="pp-bar">
          {soldOut ? (
            <button type="button" className="pp-cta" disabled>Sold out today</button>
          ) : qty > 0 ? (
            <>
              <div className="pp-step">
                <button type="button" onClick={() => sub(p.id)} aria-label={`Remove one ${p.name}`}>−</button>
                <span aria-live="polite">{qty}</span>
                <button type="button" onClick={() => add(p.id, p.stockQty)} aria-label={`Add one more ${p.name}`}>+</button>
              </div>
              <Link href="/cart" className="pp-cta">View cart · {count} item{count === 1 ? '' : 's'}</Link>
            </>
          ) : (
            <button type="button" className="pp-cta" onClick={() => add(p.id, p.stockQty)}>
              Add to cart · {money(effectivePrice(p))}
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
