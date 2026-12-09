'use client';

// session is per-user, so never statically pre-render this page
export const dynamic = 'force-dynamic';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import AppShell from '../components/AppShell';
import AppHeader from '../components/AppHeader';
import FoodImage from '../components/FoodImage';
import { useCatalog } from '../lib/useCatalog';
import { useCart } from '../providers/CartProvider';
import { Product, money, catEmoji, effectivePrice, hasOffer, C } from '../lib/bite';
import { useStoreSettings } from '../lib/useStoreSettings';
import { useFeaturedCoupon } from '../lib/useFeaturedCoupon';
import StoreClosedBanner from '../components/StoreClosedBanner';
import { compareFor, useStorefront } from '../lib/storefront';
import { useBrand } from '../providers/BrandProvider';

export default function CartPage() {
  const { products, loading } = useCatalog();
  const { cart, add, sub, remove, clear, thalis, removeThali } = useCart();
  const featuredCoupon = useFeaturedCoupon();
  const { data: session, status } = useSession();
  const router = useRouter();
  const [placing, setPlacing] = useState(false);
  const { settings, status: storeStatus } = useStoreSettings();
  const { storefront } = useStorefront();
  /* the app-price comparison is styled for Bites Theory (components/bt/BtStyle) */
  const showApps = useBrand().slug !== 'pearl-platter';

  const lines = useMemo(() => {
    return Object.entries(cart)
      .map(([id, qty]) => {
        const p = products.find((x) => x.id === Number(id));
        return p ? { p, qty } : null;
      })
      .filter(Boolean) as { p: Product; qty: number }[];
  }, [cart, products]);

  /* #88/#89/#90: an item can sell out AFTER it's added to the cart. Previously
     the customer only found out when checkout failed. Surface it here and keep
     sold-out items out of the totals. */
  const soldOutLines = useMemo(
    () => lines.filter((l) => l.p.stockStatus === 'out_of_stock'),
    [lines],
  );
  const okLines = useMemo(
    () => lines.filter((l) => l.p.stockStatus !== 'out_of_stock'),
    [lines],
  );

  /* #78: custom thalis live in a separate cart list. The cart page ignored
     them completely — a customer built a thali, opened the cart and saw
     nothing (checkout DID send them, so totals disagreed). Render + count. */
  const thaliTotal = thalis.reduce((s, t) => s + Number(t.total || 0), 0);
  const subtotal = okLines.reduce((s, l) => s + effectivePrice(l.p) * l.qty, 0) + thaliTotal;
  const savings = okLines.reduce(
    (s, l) => s + (hasOffer(l.p) ? (l.p.price - l.p.offerPrice) * l.qty : 0),
    0,
  );
  /* how much more the same dishes cost on Zomato/Swiggy (dishes with app prices only) */
  const appTop = (p: Product) => {
    const c = showApps ? compareFor(p, storefront) : null;
    return c ? Math.max(...c.apps.map((a) => a.price)) : 0;
  };
  const appSaving = okLines.reduce((s, l) => {
    const c = showApps ? compareFor(l.p, storefront) : null;
    return s + (c ? c.saveUpTo * l.qty : 0);
  }, 0);
  const appNames = [...new Set(okLines.flatMap((l) => compareFor(l.p, storefront)?.apps.map((a) => a.name) || []))];
  const freeDelivery = subtotal >= settings.freeDeliveryAbove || subtotal === 0;
  const delivery = freeDelivery ? 0 : settings.deliveryCharge;
  const total = subtotal + delivery;

  function checkout() {
    // must be logged in to place an order
    if (status !== 'authenticated') {
      router.push('/login?callbackUrl=/checkout');
      return;
    }
    // must have a phone number for delivery
    if (!(session?.user as any)?.profileComplete) {
      router.push('/complete-profile');
      return;
    }
    setPlacing(true);
    router.push('/checkout');
  }

  const empty = !loading && lines.length === 0 && thalis.length === 0; // #78

  return (
    <AppShell
      header={<AppHeader variant="page" title="Your Cart" />}
      footerExtra={
        !empty && !loading ? (
          <div className="checkout-bar">
            <div className="checkout-total">
              <b>{money(total)}</b>
              <span>{okLines.reduce((a, l) => a + l.qty, 0)} items</span>
            </div>
            <button
              className="checkout-btn"
              onClick={checkout}
              disabled={placing || soldOutLines.length > 0}
            >
              {placing
                ? 'Placing…'
                : soldOutLines.length > 0
                  ? 'Remove sold-out items'
                  : status !== 'authenticated'
                    ? 'Login to Order →'
                    : 'Place Order →'}
            </button>
          </div>
        ) : null
      }
    >
      <div className="bt-page-pad">
        {!storeStatus.open && <StoreClosedBanner status={storeStatus} />}
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="cart-item">
              <div className="cart-item-img skel" />
              <div className="cart-item-info">
                <div className="skel-txt" style={{ width: '60%' }} />
                <div className="skel-txt" style={{ width: '35%' }} />
              </div>
            </div>
          ))
        ) : empty ? (
          <div className="bt-empty" style={{ marginTop: 24 }}>
            <div style={{ fontSize: 40, marginBottom: 8 }}>🛒</div>
            Aapka cart khaali hai.
            <div style={{ marginTop: 14 }}>
              <Link
                href="/menu"
                style={{
                  background: C.green,
                  color: '#fff',
                  padding: '10px 22px',
                  borderRadius: 10,
                  fontWeight: 700,
                  fontSize: 13,
                  display: 'inline-block',
                }}
              >
                Browse Menu →
              </Link>
            </div>
          </div>
        ) : (
          <>
            {soldOutLines.length > 0 && (
              <div className="cart-soldout">
                <span aria-hidden>⚠️</span>
                <div>
                  <b>
                    {soldOutLines.length === 1
                      ? `${soldOutLines[0].p.name} just sold out`
                      : `${soldOutLines.length} items just sold out`}
                  </b>
                  <span>Remove {soldOutLines.length === 1 ? 'it' : 'them'} to continue — not included in your total.</span>
                </div>
                <button
                  onClick={() => soldOutLines.forEach((l) => remove(l.p.id))}
                  className="cart-soldout-btn"
                >
                  Remove
                </button>
              </div>
            )}

            {appSaving > 0 && (
              <div className="bx-cart-save" role="status">
                <i aria-hidden="true">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12 12 20 4 12V4h8z" /><circle cx="8.5" cy="8.5" r="1.5" /></svg>
                </i>
                <div>
                  <b>You’re saving {money(appSaving)}</b>
                  <span>vs ordering the same food on {appNames.join(' / ') || 'food apps'}</span>
                </div>
              </div>
            )}

            <div className="cart-listhead">
              <span>{lines.reduce((a, l) => a + l.qty, 0) + thalis.length} item(s) in cart</span>
              <button
                type="button"
                className="cart-clear"
                onClick={() => { if (confirm('Remove all items from your cart?')) clear(); }}
              >
                Clear cart
              </button>
            </div>

            {/* free-delivery progress — nudges basket size */}
            {settings.freeDeliveryAbove > 0 && (
              <div className={`cart-fd ${freeDelivery ? 'done' : ''}`}>
                <div className="cart-fd-top">
                  <span>
                    {freeDelivery
                      ? '🎉 You’ve unlocked free delivery!'
                      : `Add ${money(Math.max(0, settings.freeDeliveryAbove - subtotal))} more for FREE delivery`}
                  </span>
                  <span aria-hidden>🛵</span>
                </div>
                <div className="cart-fd-track">
                  <div
                    className="cart-fd-fill"
                    style={{ width: `${Math.min(100, Math.round((subtotal / settings.freeDeliveryAbove) * 100))}%` }}
                  />
                </div>
              </div>
            )}
            {/* #78: custom thalis, rendered before regular items */}
            {thalis.map((t) => (
              <div className="cart-item cart-thali" key={t.key}>
                <div className="cart-item-img cart-thali-img">🍛</div>
                <div className="cart-item-info">
                  <div className="cart-item-name">
                    {t.templateName || 'Custom Thali'}
                    <span className="cart-thali-tag">CUSTOM</span>
                  </div>
                  <div className="cart-thali-sel">
                    {Object.values(t.selections || {}).flat().join(' · ') || 'Your selection'}
                  </div>
                  <div className="cart-item-price">
                    <b>{money(Number(t.total || 0))}</b>
                  </div>
                </div>
                <button
                  className="cart-remove"
                  onClick={() => removeThali(t.key)}
                  aria-label={`Remove ${t.templateName || 'custom thali'}`}
                >
                  Remove
                </button>
              </div>
            ))}

            {lines.map(({ p, qty }) => (
              <div key={p.id} className="cart-item">
                <div className="cart-item-img">
                  <FoodImage
                    src={p.image}
                    alt={p.name}
                    emoji={catEmoji(p.name)}
                  />
                </div>
                <div className="cart-item-info">
                  <div className="cart-item-name">{p.name}</div>
                  <div className="cart-item-price">
                    <b>{money(effectivePrice(p))}</b>
                    {hasOffer(p) && !appTop(p) && (
                      <s style={{ color: '#9aa8a0', marginLeft: 6 }}>
                        {money(p.price)}
                      </s>
                    )}
                  </div>
                  {appTop(p) > 0 && (
                    <span className="bx-on-apps"><s>{money(appTop(p))}</s> on apps</span>
                  )}
                  <button
                    className="cart-remove"
                    onClick={() => remove(p.id)}
                  >
                    Remove
                  </button>
                </div>
                <div className="bt-qty">
                  <button onClick={() => sub(p.id)} aria-label="Remove one">
                    −
                  </button>
                  <span>{qty}</span>
                  {/* #88: + stops at the stock the admin set (server re-checks too) */}
                  <button onClick={() => add(p.id, p.stockQty)} aria-label="Add one">
                    +
                  </button>
                </div>
              </div>
            ))}

            {featuredCoupon && (
              <div className="coupon">
                🎟️ Apply <b>{featuredCoupon.code}</b> for {featuredCoupon.label}
              </div>
            )}

            <div className="bill">
              <div className="bill-row">
                <span>Item total</span>
                <span>{money(subtotal)}</span>
              </div>
              {savings > 0 && (
                /* Bug #96 — QA read the savings scaling with quantity as a
                   glitch. It's per-unit-offer × qty (correct maths); making
                   the per-unit rate visible removes the confusion. */
                <div className="bill-row free">
                  <span>
                    Item savings (offer prices
                    {okLines.some((l) => hasOffer(l.p))
                      ? ` — ${okLines.filter((l) => hasOffer(l.p))
                          .map((l) => `₹${(l.p.price - l.p.offerPrice).toFixed(0)}/item`)
                          .filter((v, i, a) => a.indexOf(v) === i).slice(0, 2).join(', ')}`
                      : ''})
                  </span>
                  <span>− {money(savings)}</span>
                </div>
              )}
              <div className={`bill-row ${freeDelivery ? 'free' : ''}`}>
                <span>Delivery fee</span>
                <span>{freeDelivery ? 'FREE' : money(delivery)}</span>
              </div>
              {!freeDelivery && (
                <div
                  className="bill-row"
                  style={{ fontSize: 11, color: C.muted }}
                >
                  <span>
                    Add {money(settings.freeDeliveryAbove - subtotal)} more for free
                    delivery
                  </span>
                </div>
              )}
              <hr className="bill-hr" />
              <div className="bill-total">
                <span>To pay</span>
                <span>{money(total)}</span>
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
