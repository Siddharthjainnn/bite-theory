'use client';

/**
 * Bites Theory dish page (phone): full-width photo or clip, sheet with
 * the dish, our price vs Zomato/Swiggy, nutrition, ratings & reviews,
 * more from the category, and a sticky add-to-cart bar.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import {
  Category,
  Product,
  ProductReview,
  money,
  effectivePrice,
  hasOffer,
  imgUrl,
  fetchFavoriteIds,
  toggleFavorite,
  fetchProductReviews,
  postReview,
} from '../../lib/bite';
import { posterOf, prefersLessMotion, videoSrc } from '../../lib/media';
import { useCart } from '../../providers/CartProvider';
import { useBrand } from '../../providers/BrandProvider';
import BtStyle from './BtStyle';
import { APP_INK, DishMeta, DishPhoto, DishRow, Ico, useCompare } from './BtParts';

const stars = (n: number) => '★'.repeat(Math.max(0, Math.min(5, n))) + '☆'.repeat(5 - Math.max(0, Math.min(5, n)));

export default function BtDish({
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
  const compare = useCompare();
  const brandName = useBrand().name;
  const { cart, add, sub, count, markViewed } = useCart();
  const { data: session } = useSession();
  const rawId = (session?.user as { id?: string | number } | undefined)?.id;
  const uid = rawId ? Number(rawId) : undefined;
  const pid = product?.id;

  /* favourite */
  const [fav, setFav] = useState(false);
  const [favBusy, setFavBusy] = useState(false);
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

  /* share (native sheet where there is one, else copy the link) */
  const [copied, setCopied] = useState(false);
  async function onShare() {
    if (!product) return;
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: product.name, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    } catch {}
  }

  /* the dish clip plays on its own unless the phone asks for less motion */
  const heroVideo = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = heroVideo.current;
    if (v && !prefersLessMotion()) v.play().catch(() => {});
  }, [product?.videoUrl]);

  useEffect(() => {
    if (pid) markViewed?.(pid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pid]);

  /* reviews */
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [revLoading, setRevLoading] = useState(true);
  const [myRating, setMyRating] = useState(0);
  const [myComment, setMyComment] = useState('');
  const [revBusy, setRevBusy] = useState(false);
  const [revError, setRevError] = useState('');
  const [revDone, setRevDone] = useState(false);
  function loadReviews(id: number) {
    fetchProductReviews(id)
      .then(setReviews)
      .catch(() => {})
      .finally(() => setRevLoading(false));
  }
  useEffect(() => {
    if (pid) loadReviews(pid);
  }, [pid]);
  const avg = useMemo(
    () => (reviews.length ? reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / reviews.length : 0),
    [reviews],
  );
  async function submitReview() {
    if (!pid) return;
    if (!uid) { router.push(`/login?callbackUrl=/product/${pid}`); return; }
    if (!myRating) { setRevError('Please pick a star rating'); return; }
    setRevBusy(true);
    setRevError('');
    try {
      await postReview({ userId: uid, productId: pid, rating: myRating, comment: myComment.trim() || undefined });
      setMyRating(0);
      setMyComment('');
      setRevDone(true);
      loadReviews(pid);
      setTimeout(() => setRevDone(false), 2500);
    } catch (e) {
      setRevError((e as Error)?.message || 'Could not post review');
    } finally {
      setRevBusy(false);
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
      <div className="bx-stage">
        <BtStyle />
        <main className="bx-app">
          {loading ? (
            <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="bx-skel" style={{ height: 320 }} />
              <div className="bx-skel" style={{ height: 120 }} />
            </div>
          ) : (
            <div className="bx-empty" style={{ marginTop: 80 }}>
              <h3>This dish isn’t on the menu</h3>
              <p><Link href="/menu" style={{ color: '#2E7D32', fontWeight: 800 }}>See the full menu</Link></p>
            </div>
          )}
        </main>
      </div>
    );
  }

  const p = product;
  const cmp = compare(p);
  const qty = cart[p.id] || 0;
  const soldOut = p.stockStatus === 'out_of_stock';
  const macros = p.calories > 0 || p.protein > 0 || p.carbs > 0 || p.fat > 0;
  const rating = avg || p.rating;

  return (
    <div className="bx-stage">
      <BtStyle />
      <main className="bx-app">
        <div className="bx-hero-img">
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
            <DishPhoto p={p} iconSize={72} />
          )}
          <button type="button" className="bx-hero-btn bx-press" style={{ left: 16 }} onClick={back} aria-label="Back">
            {Ico.back(20)}
          </button>
          <button type="button" className="bx-hero-btn bx-press" style={{ right: 70 }} onClick={onShare} aria-label={copied ? 'Link copied' : 'Share this dish'}>
            {copied ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2E7D32" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></svg>
            )}
          </button>
          <button type="button" className="bx-hero-btn bx-press" style={{ right: 16, opacity: favBusy ? 0.7 : 1 }} onClick={onHeart} aria-pressed={fav} aria-label={fav ? 'Remove from favourites' : 'Save to favourites'}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill={fav ? '#DC2626' : 'none'} stroke={fav ? '#DC2626' : 'currentColor'} strokeWidth="2.1" strokeLinejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-9-9a4.6 4.6 0 0 1 9-2.3A4.6 4.6 0 0 1 21 11c-2 4.6-9 9-9 9z" /></svg>
          </button>
        </div>

        <section className="bx-sheet">
          <div className="bx-meta">
            <DishMeta p={p} />
            {cat && <span style={{ fontSize: 12, fontWeight: 700, color: '#2E7D32' }}>{cat.name}</span>}
          </div>
          <h1>{p.name}</h1>
          {rating > 0 && (
            <span className="bx-rating">
              <span style={{ color: '#B45309' }} aria-hidden="true">★</span> {rating.toFixed(1)}
              {reviews.length > 0 && <span style={{ color: '#4B5563', fontWeight: 600 }}>· {reviews.length} review{reviews.length === 1 ? '' : 's'}</span>}
            </span>
          )}
          {p.description && <p className="bx-sheet-d">{p.description}</p>}

          {cmp ? (
            <div className="bx-cmp bx-rise">
              <div
                className="bx-cmp-row"
                role="group"
                aria-label={`${cmp.apps.map((a) => `${a.name} ${money(a.price)}`).join(', ')}, ${brandName} ${money(effectivePrice(p))}`}
                style={{ gridTemplateColumns: `repeat(${cmp.apps.length + 1}, minmax(0, 1fr))` }}
              >
                {cmp.apps.map((a) => (
                  <div key={a.key} aria-hidden="true">
                    <small style={{ color: APP_INK[a.key] }}>{a.name}</small>
                    <s>{money(a.price)}</s>
                  </div>
                ))}
                <div className="ours" aria-hidden="true">
                  <small>Order here</small>
                  <b>{money(effectivePrice(p))}</b>
                </div>
              </div>
              <div className="bx-cmp-save">{Ico.tag(16)} You save {money(cmp.saveUpTo)} by ordering direct</div>
            </div>
          ) : (
            <div className="bx-price" style={{ marginTop: 12 }}>
              <b style={{ fontSize: 24 }}>{money(effectivePrice(p))}</b>
              {hasOffer(p) && <s style={{ fontSize: 15 }}>{money(p.price)}</s>}
              {hasOffer(p) && <span className="bx-save">Save {money(p.price - p.offerPrice)}</span>}
            </div>
          )}

          {macros && (
            <>
              <h2 className="bx-h3">Nutrition per serving</h2>
              <div className="bx-macros">
                <div><b>{p.calories}</b><span>kcal</span></div>
                <div className="hi"><b>{p.protein}g</b><span>Protein</span></div>
                <div><b>{p.carbs}g</b><span>Carbs</span></div>
                <div><b>{p.fat}g</b><span>Fat</span></div>
              </div>
            </>
          )}

          <h2 className="bx-h3">Ratings &amp; reviews</h2>
          <div className="bx-rate">
            <div style={{ fontSize: 13.5, fontWeight: 800 }}>Rate this dish</div>
            <div style={{ display: 'flex', gap: 2, margin: '8px 0 10px' }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" className={`bx-star-btn ${n <= myRating ? 'on' : ''}`} onClick={() => setMyRating(n)} aria-label={`${n} star${n === 1 ? '' : 's'}`} aria-pressed={n <= myRating}>★</button>
              ))}
            </div>
            <label className="bx-sr" htmlFor="bx-rev">Your review</label>
            <textarea id="bx-rev" rows={2} value={myComment} onChange={(e) => setMyComment(e.target.value)} placeholder="Share a few words (optional)…" />
            {revError && <div style={{ color: '#B42318', fontSize: 12.5, marginTop: 6 }} role="alert">{revError}</div>}
            {revDone && <div style={{ color: '#1B5E20', fontSize: 12.5, marginTop: 6, fontWeight: 800 }} role="status">Thanks for your review!</div>}
            <button type="button" className="bx-btn bx-press" style={{ marginTop: 10 }} onClick={submitReview} disabled={revBusy}>
              {revBusy ? 'Posting…' : 'Submit review'}
            </button>
          </div>
          {revLoading ? (
            <div style={{ color: '#4B5563', fontSize: 13, marginTop: 10 }}>Loading reviews…</div>
          ) : reviews.length === 0 ? (
            <div style={{ color: '#4B5563', fontSize: 13, marginTop: 10 }}>No reviews yet. Be the first!</div>
          ) : (
            reviews.slice(0, 6).map((r) => (
              <div key={r.id} className="bx-review">
                <div className="bx-stars" aria-label={`${Number(r.rating) || 0} out of 5`}>{stars(Number(r.rating) || 0)}</div>
                {r.comment && <div style={{ fontSize: 13.5, marginTop: 4, lineHeight: 1.5 }}>{r.comment}</div>}
                {r.createdAt && (
                  <div style={{ fontSize: 11.5, color: '#6B7280', marginTop: 4 }}>
                    {new Date(r.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </div>
                )}
              </div>
            ))
          )}
        </section>

        {more.length > 0 && (
          <>
            <div className="bx-sec-h"><h2>More {cat?.name ? `from ${cat.name}` : 'to try'}</h2></div>
            <div className="bx-rows">{more.map((m) => <DishRow key={m.id} p={m} cmp={compare(m)} />)}</div>
          </>
        )}

        <div className="bx-bar">
          {soldOut ? (
            <button type="button" className="bx-cta" disabled>Sold out today</button>
          ) : qty > 0 ? (
            <>
              <div className="bx-step">
                <button type="button" onClick={() => sub(p.id)} aria-label={`Remove one ${p.name}`}>−</button>
                <span aria-live="polite">{qty}</span>
                <button type="button" onClick={() => add(p.id, p.stockQty)} aria-label={`Add one more ${p.name}`}>+</button>
              </div>
              <Link href="/cart" className="bx-cta bx-press">View cart · {count} item{count === 1 ? '' : 's'} {Ico.arrow(16)}</Link>
            </>
          ) : (
            <button type="button" className="bx-cta bx-press" onClick={() => add(p.id, p.stockQty)}>
              Add to cart · {money(effectivePrice(p))}
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
