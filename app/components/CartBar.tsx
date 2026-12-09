'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useCatalog } from '../lib/useCatalog';
import { useCart } from '../providers/CartProvider';
import { money } from '../lib/bite';
import { compareFor, useStorefront } from '../lib/storefront';

/**
 * Sticky cart summary bar; only renders when the cart has items.
 * Dismissible (✕) so it stops covering content — and it re-appears
 * automatically the next time the cart count changes (new item added).
 */
export default function CartBar() {
  const { products } = useCatalog();
  const { cart, count, totalFor } = useCart();
  const { storefront } = useStorefront();
  const router = useRouter();
  const [hidden, setHidden] = useState(false);

  // any change in item count brings the bar back
  useEffect(() => { setHidden(false); }, [count]);

  if (count === 0 || hidden) return null;
  const total = totalFor(products);
  /* what the same items would cost more on Zomato/Swiggy (only dishes with app prices entered) */
  const saved = Object.entries(cart).reduce((s, [id, qty]) => {
    const p = products.find((x) => x.id === Number(id));
    const c = p && p.stockStatus !== 'out_of_stock' ? compareFor(p, storefront) : null;
    return s + (c ? c.saveUpTo * Number(qty || 0) : 0);
  }, 0);

  return (
    <div className="bt-cartbar">
      <button
        className="bt-cartbar-x"
        onClick={() => setHidden(true)}
        aria-label="Hide cart bar"
      >
        ✕
      </button>
      <div>
        <div className="bt-cartbar-c">
          {count} item{count > 1 ? 's' : ''}
        </div>
        <div className="bt-cartbar-t">{money(total)}</div>
        {saved > 0 && <span className="bx-cartbar-save" style={{ display: 'block', color: '#FEF3C7', fontSize: 11, fontWeight: 800, marginTop: 1 }}>You save {money(saved)} vs apps</span>}
      </div>
      <button className="bt-cartbar-btn" onClick={() => router.push('/cart')}>
        View Cart →
      </button>
    </div>
  );
}
