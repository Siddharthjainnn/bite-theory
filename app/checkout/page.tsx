'use client';

/**
 * /checkout — Swiggy-style checkout.
 * 0. Delivery or Takeaway. Takeaway: pick the outlet (Vijay Nagar cloud
 *    kitchen, Bhawarkua …); no address, no delivery fee, no rider tip.
 * 1. Deliver-to: saved addresses (from API) or add-new via MapPicker.
 * 2. Coupon: validated server-side against subtotal.
 * 3. Wallet toggle (balance from session).
 * 4. Payment: COD now, online placeholder.
 * 5. Place order → POST /orders/checkout → /orders/[id] live tracking.
 */
import { useFlashDeal } from '../components/FlashDealBar';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import AppShell from '../components/AppShell';
import AppHeader from '../components/AppHeader';
import MapPicker, { PickedLocation } from '../components/MapPicker';
import { useCart } from '../providers/CartProvider';
import { useCatalog } from '../lib/useCatalog';
import {
  C, money, effectivePrice,
  SavedAddress, fetchAddresses, createAddress, validateCoupon, checkoutOrder, createPaymentOrder,
  fetchDeliveryQuote, DeliveryQuote,
  fetchOutlets, outletDirections, type PublicOutlet, type Fulfillment,
} from '../lib/bite';

const FULFILL_KEY = 'bt_fulfillment';
const PICKUP_KEY = 'bt_pickup_outlet';
function readLocal(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeLocal(key: string, v: string) {
  try { localStorage.setItem(key, v); } catch { /* private mode */ }
}
const opensLabel = (ymd: string) =>
  new Date(ymd + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
import { openRazorpay } from '../lib/razorpay';
import { useStoreSettings } from '../lib/useStoreSettings';
import StoreClosedBanner from '../components/StoreClosedBanner';
import { currentBrand } from '../lib/brands';

export default function CheckoutPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const { cart, thalis, removeThali, clear } = useCart();
  const { products, loading: catLoading } = useCatalog();

  const user = session?.user as any;
  const userId: number | undefined = user?.id ? Number(user.id) : undefined;
  const walletBalance: number = Number(user?.walletBalance || 0);

  /* ── cart lines ── */
  const lines = useMemo(
    () =>
      Object.entries(cart)
        .map(([id, qty]) => {
          const p = products.find((x) => x.id === Number(id));
          return p ? { p, qty } : null;
        })
        .filter(Boolean) as { p: (typeof products)[number]; qty: number }[],
    [cart, products],
  );
  const subtotal = lines.reduce((s, l) => s + effectivePrice(l.p) * l.qty, 0)
    + thalis.reduce((s, t) => s + t.total, 0);

  /* ── delivery or takeaway ── */
  const [fulfillment, setFulfillmentState] = useState<Fulfillment>(
    () => (readLocal(FULFILL_KEY) === 'pickup' ? 'pickup' : 'delivery'));
  const [outlets, setOutlets] = useState<PublicOutlet[]>([]);
  const [pickupId, setPickupId] = useState<number | null>(() => Number(readLocal(PICKUP_KEY)) || null);
  useEffect(() => {
    let alive = true;
    fetchOutlets().then((o) => { if (alive) setOutlets(o.filter((x) => x.pickup)); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const openOutlets = outlets.filter((o) => o.pickupOpen);
  /* takeaway only when an outlet can take it today; a remembered outlet that
     closed falls back to the first open one */
  const pickup = fulfillment === 'pickup' && openOutlets.length > 0;
  const pickupOutlet = openOutlets.find((o) => o.id === pickupId) || openOutlets[0] || null;
  const setFulfillment = (f: Fulfillment) => { setFulfillmentState(f); writeLocal(FULFILL_KEY, f); };
  const choosePickup = (id: number) => { setPickupId(id); writeLocal(PICKUP_KEY, String(id)); };

  /* ── addresses ── */
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddr, setSelectedAddr] = useState<number | null>(null);
  const [quote, setQuote] = useState<DeliveryQuote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [addingNew, setAddingNew] = useState(false);
  const [picked, setPicked] = useState<PickedLocation | null>(null);
  const [newAddr, setNewAddr] = useState({ label: 'Home', fullAddress: '', landmark: '' });
  const [savingAddr, setSavingAddr] = useState(false);

  useEffect(() => {
    if (!userId) return;
    fetchAddresses(userId)
      .then((rows) => {
        setAddresses(rows);
        const def = rows.find((a) => a.isDefault) || rows[0];
        if (def) setSelectedAddr(Number(def.id));
        else setAddingNew(true);
      })
      .catch(() => setAddingNew(true));
  }, [userId]);

  /* keep manual address text synced with map pick until user edits */
  useEffect(() => {
    if (picked) setNewAddr((f) => ({ ...f, fullAddress: picked.address }));
  }, [picked]);

  /* Live delivery quote — refetch whenever the address or cart value changes,
     so the charge shown is exactly what the server will charge. */
  useEffect(() => {
    const hasDest = selectedAddr || (picked?.lat != null && picked?.lng != null);
    if (pickup || !hasDest || subtotal === 0) { setQuote(null); return; }
    let alive = true;
    setQuoting(true);
    fetchDeliveryQuote({
      addressId: selectedAddr && !addingNew ? selectedAddr : undefined,
      deliveryLat: addingNew ? picked?.lat : undefined,
      deliveryLng: addingNew ? picked?.lng : undefined,
      subtotal,
      items: lines.map((l) => ({ productId: l.p.id, quantity: l.qty })),
    })
      .then((q) => { if (alive) setQuote(q); })
      .finally(() => { if (alive) setQuoting(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `lines` is a fresh array each render; subtotal tracks cart changes
  }, [selectedAddr, addingNew, picked?.lat, picked?.lng, subtotal, pickup]);

  async function saveNewAddress() {
    if (!userId) return;
    if (!newAddr.fullAddress.trim()) { alert('Please enter your full address'); return; }
    /* C3: an address with no coordinates can't be checked against the delivery
       zone — the customer could pay for a place we don't serve. Require a map
       pin so lat/lng are always present. */
    if (picked?.lat == null || picked?.lng == null) {
      alert('Please drop a pin on the map so we can confirm we deliver to your location.');
      return;
    }
    setSavingAddr(true);
    try {
      const saved = await createAddress({
        userId,
        label: newAddr.label,
        fullAddress: newAddr.fullAddress.trim(),
        landmark: newAddr.landmark.trim() || undefined,
        pincode: picked?.pincode,
        city: picked?.city,
        state: picked?.state,
        latitude: picked?.lat,
        longitude: picked?.lng,
      });
      setAddresses((a) => [saved, ...a]);
      setSelectedAddr(Number(saved.id));
      setAddingNew(false);
    } catch (e: any) {
      alert(e.message || 'Could not save address');
    } finally {
      setSavingAddr(false);
    }
  }

  /* ── coupon ── */
  const [couponInput, setCouponInput] = useState('');
  const [coupon, setCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponMsg, setCouponMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  async function applyCoupon() {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setCheckingCoupon(true);
    try {
      const r = await validateCoupon(code, subtotal, userId);
      if (r.valid) {
        setCoupon({ code, discount: r.discount });
        setCouponMsg({ ok: true, text: r.message });
      } else {
        setCoupon(null);
        setCouponMsg({ ok: false, text: r.message });
      }
    } catch {
      setCouponMsg({ ok: false, text: 'Could not validate coupon' });
    } finally {
      setCheckingCoupon(false);
    }
  }

  /* ── extras: rider tip, delivery instructions, cooking note ── */
  const [tip, setTip] = useState(0);
  const [instructions, setInstructions] = useState('');
  const [cookingNote, setCookingNote] = useState('');

  /* ── bill math (display; server recomputes authoritatively) ── */
  const { settings, status: storeStatus } = useStoreSettings();
  const flashDeal = useFlashDeal();
  const flashOff = flashDeal ? Math.round(subtotal * Number(flashDeal.discountPct)) / 100 : 0;
  const discount = (coupon?.discount || 0) + flashOff;

  // Live delivery charge: prefer the server quote (real distance-based amount so
  // the number never jumps at checkout). Fall back to flat rate only while the
  // quote is loading or unavailable.
  const netSubtotal = subtotal - discount;
  // Use the distance-based free threshold from the live quote when we have it,
  // so the "free delivery" logic matches the backend's per-distance tiers.
  const freeThreshold = quote?.freeAbove ?? settings.freeDeliveryAbove;
  const freeByCart = netSubtotal >= freeThreshold || subtotal === 0;
  const delivery = pickup || freeByCart
    ? 0
    : (quote ? quote.deliveryCharge : settings.deliveryCharge);
  const tipToPay = pickup ? 0 : tip;
  const belowMin = subtotal > 0 && subtotal < settings.minOrderAmount;
  const aboveMax = settings.maxOrderAmount > 0 && subtotal > settings.maxOrderAmount;
  const beforeWallet = Math.max(0, subtotal - discount + delivery);
  const [useWallet, setUseWallet] = useState(false);
  const walletUsed = useWallet ? Math.min(walletBalance, beforeWallet + tipToPay) : 0;
  const payable = beforeWallet + tipToPay - walletUsed;

  const [payMethod, setPayMethod] = useState<'cod' | 'online'>('cod');
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState('');
  const [paidButStuck, setPaidButStuck] = useState(false); // paid ok, order create failed


  async function placeOrder() {
    // Don't bounce to Google while the session is still hydrating — this was
    // sending already-logged-in users back to the login screen.
    if (status === 'loading') return;
    if (!userId) { router.push('/login?callbackUrl=/checkout'); return; }
    if (!user?.mobile) { router.push('/complete-profile?callbackUrl=/checkout'); return; }
    if (!lines.length && !thalis.length) return;
    if (pickup && !pickupOutlet) { setError('Please choose where you will collect from'); return; }
    if (!pickup && !selectedAddr && !(addingNew && newAddr.fullAddress.trim())) {
      setError('Please select or add a delivery address'); return;
    }
    setPlacing(true); setError('');

    const items = lines.map((l) => ({ productId: l.p.id, quantity: l.qty }));
    const thaliItems = thalis.map((t) => ({ templateId: t.templateId, selections: t.portions }));
    const destination = pickup
      ? { fulfillment: 'pickup' as const, pickupOutletId: pickupOutlet!.id }
      : selectedAddr
      ? { fulfillment: 'delivery' as const, addressId: selectedAddr }
      : {
          fulfillment: 'delivery' as const,
          deliveryAddress: newAddr.fullAddress.trim(),
          deliveryLat: picked?.lat,
          deliveryLng: picked?.lng,
        };

    const extras = {
      tipAmount: tipToPay || undefined,
      deliveryInstructions: pickup ? undefined : (instructions.trim() || undefined),
      cookingNote: cookingNote.trim() || undefined,
    };

    try {
      // ── ONLINE: open Razorpay, verify, then create the order ──
      if (payMethod === 'online') {
        /* Bug #58: if a coupon/wallet brought the payable to ₹0, there's
           nothing to charge — placing an online order would hit the backend's
           "no online payment needed" error. Just place it directly. */
        if (payable < 1) {
          const order = await checkoutOrder({
            userId, items, thaliItems, ...destination,
            couponCode: coupon?.code, useWallet, paymentMethod: 'cod', ...extras,
          });
          clear();
          router.push(`/orders/${order.id}?placed=1`);
          return;
        }
        const pay = await createPaymentOrder({
          userId,
          items,
          thaliItems,
          ...destination, // snapshot destination server-side for webhook recovery
          couponCode: coupon?.code,
          useWallet,
          ...extras,
        });

        const result = await openRazorpay({
          keyId: pay.keyId,
          amount: pay.amount,
          currency: pay.currency,
          orderId: pay.razorpayOrderId,
          name: currentBrand().name,
          description: 'Order payment',
          prefill: {
            name: user?.name || undefined,
            email: user?.email || undefined,
            contact: user?.mobile || undefined,
          },
        });

        // Payment succeeded — now create the order. If this call fails
        // (flaky network etc.), retry twice; the backend is idempotent and
        // the Razorpay webhook will finish the order server-side anyway,
        // so the customer's money is never lost.
        let order: any = null;
        let lastErr: any = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            order = await checkoutOrder({
              userId,
              items,
              thaliItems,
              ...destination,
              couponCode: coupon?.code,
              useWallet,
              paymentMethod: 'online',
              ...extras,
              razorpayOrderId: result.razorpay_order_id,
              razorpayPaymentId: result.razorpay_payment_id,
              razorpaySignature: result.razorpay_signature,
            });
            break;
          } catch (err: any) {
            lastErr = err;
            await new Promise((r) => setTimeout(r, 1200));
          }
        }
        if (order) {
          clear();
          router.push(`/orders/${order.id}?placed=1`);
        } else {
          // Money is safe: the webhook will create the order automatically.
          clear();
          setPaidButStuck(true);
          setPlacing(false);
          console.error(lastErr);
        }
        return;
      }

      // ── COD: place the order directly ──
      const order = await checkoutOrder({
        userId,
        items,
        thaliItems,
        ...destination,
        couponCode: coupon?.code,
        useWallet,
        paymentMethod: 'cod',
        ...extras,
      });
      clear();
      router.push(`/orders/${order.id}?placed=1`);
    } catch (e: any) {
      // "Payment cancelled" isn't a real error — just let them retry
      const msg = e.message === 'Payment cancelled'
        ? ''
        : `${e.message || 'Could not place order'} — you were not charged. Tap Place Order to try again.`;
      setError(msg);
      setPlacing(false);
    }
  }

  /* ── guards ── */
  useEffect(() => {
    if (status === 'unauthenticated') router.replace('/login?callbackUrl=/checkout');
  }, [status, router]);

  const card: React.CSSProperties = {
    background: '#fff', border: '1px solid rgba(13,59,46,.06)', borderRadius: 20,
    padding: 16, marginBottom: 14,
    boxShadow: '0 6px 18px rgba(13,59,46,.06)',
  };
  const h: React.CSSProperties = {
    fontWeight: 850, fontSize: 15, color: C.ink, marginBottom: 12, letterSpacing: '-0.2px',
  };
  const input: React.CSSProperties = {
    width: '100%', border: '1px solid rgba(13,59,46,.12)', borderRadius: 12,
    padding: '12px 14px', fontSize: 13.5, outline: 'none', background: '#fff',
    transition: 'border-color .18s, box-shadow .18s',
  };

  return (
    <AppShell
      header={<AppHeader variant="page" title="Checkout" />}
      footerExtra={
        lines.length + thalis.length > 0 ? (
          <div className="checkout-bar">
            <div className="checkout-total">
              <b>{money(payable)}</b>
              <span>{payMethod === 'cod' ? (pickup ? 'Pay at the counter' : 'Pay on delivery') : 'Pay online'}</span>
            </div>
            <button
              className="checkout-btn"
              onClick={placeOrder}
              disabled={placing || !storeStatus.open || belowMin || aboveMax || (pickup && !pickupOutlet)}
            >
              {!storeStatus.open
                ? 'Kitchen closed'
                : belowMin
                ? `Min order ${money(settings.minOrderAmount)}`
                : aboveMax
                ? `Max order ${money(settings.maxOrderAmount)}`
                : placing ? 'Placing…' : pickup ? 'Place Takeaway Order' : 'Place Order'}
            </button>
          </div>
        ) : undefined
      }
    >
      <div className="bt-page-pad">
        <style>{CHECKOUT_CSS}</style>
        {!storeStatus.open && <StoreClosedBanner status={storeStatus} />}
        {catLoading ? (
          <div style={{ padding: 40, textAlign: 'center', color: C.muted }}>Loading…</div>
        ) : !(lines.length + thalis.length) ? (
          <div style={{ padding: 40, textAlign: 'center', color: C.muted }}>
            Your cart is empty. <a href="/menu" style={{ color: C.greenDeep, fontWeight: 700 }}>Browse the menu →</a>
          </div>
        ) : (
          <>
            {/* ── DELIVERY OR TAKEAWAY ── */}
            {outlets.length > 0 && (
              <div className="ck-mode" role="radiogroup" aria-label="Delivery or takeaway">
                {([
                  ['delivery', '🛵', 'Delivery', 'To your door'],
                  ['pickup', '🛍️', 'Takeaway', openOutlets.length ? 'Collect it, no delivery fee' : 'Opening soon'],
                ] as const).map(([val, icon, label, sub]) => {
                  const on = (val === 'pickup') === pickup;
                  const off = val === 'pickup' && !openOutlets.length;
                  return (
                    <button key={val} role="radio" aria-checked={on} disabled={off}
                      className={`ck-mode-btn ${on ? 'on' : ''}`}
                      onClick={() => setFulfillment(val)}>
                      <span className="ck-mode-ic" aria-hidden>{icon}</span>
                      <span><b>{label}</b><small>{sub}</small></span>
                    </button>
                  );
                })}
              </div>
            )}

            {pickup && (
              <div style={card}>
                <div style={h}>🛍️ Collect from</div>
                <div style={{ display: 'grid', gap: 8 }}>
                  {outlets.map((o) => {
                    const on = o.pickupOpen && pickupOutlet?.id === o.id;
                    return (
                      <label key={o.id} className={`ck-outlet ${on ? 'on' : ''} ${o.pickupOpen ? '' : 'soon'}`}>
                        <input type="radio" name="outlet" checked={on} disabled={!o.pickupOpen}
                          onChange={() => choosePickup(o.id)} />
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <span className="ck-outlet-name">
                            {o.name}
                            {!o.pickupOpen && o.opensOn && <em>Opening {opensLabel(o.opensOn)}</em>}
                          </span>
                          {o.address && <span className="ck-outlet-sub">{o.address}</span>}
                          {on && o.note && <span className="ck-outlet-note">{o.note}</span>}
                        </span>
                        <a href={outletDirections(o)} target="_blank" rel="noopener noreferrer"
                          className="ck-dir" onClick={(e) => e.stopPropagation()}>Directions ↗</a>
                      </label>
                    );
                  })}
                </div>
                <div style={{ fontSize: 12, color: C.muted, marginTop: 10 }}>
                  We&apos;ll let you know the moment it&apos;s ready. Show your pickup code at the counter.
                </div>
              </div>
            )}

            {/* ── DELIVER TO ── */}
            {!pickup && (
            <div style={card}>
              <div style={h}>📍 Deliver to</div>
              {addresses.map((a) => (
                <label
                  key={a.id}
                  style={{
                    display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 8px',
                    borderRadius: 10, cursor: 'pointer', marginBottom: 6,
                    background: selectedAddr === Number(a.id) && !addingNew ? C.greenSoft : 'transparent',
                    border: `1px solid ${selectedAddr === Number(a.id) && !addingNew ? C.green : 'transparent'}`,
                  }}
                >
                  <input
                    type="radio"
                    name="addr"
                    checked={selectedAddr === Number(a.id) && !addingNew}
                    onChange={() => { setSelectedAddr(Number(a.id)); setAddingNew(false); }}
                    style={{ marginTop: 3 }}
                  />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>
                      {a.label || 'Address'}{a.isDefault ? ' · Default' : ''}
                    </div>
                    <div style={{ fontSize: 12, color: C.muted }}>
                      {a.fullAddress}{a.landmark ? `, ${a.landmark}` : ''}
                    </div>
                  </div>
                </label>
              ))}

              {!addingNew ? (
                <button
                  onClick={() => setAddingNew(true)}
                  style={{
                    background: 'none', border: `1px dashed ${C.green}`, color: C.greenDeep,
                    borderRadius: 10, padding: '10px 14px', fontSize: 13, fontWeight: 700,
                    width: '100%', cursor: 'pointer', marginTop: 4,
                  }}
                >
                  ＋ Add new address (pick on map)
                </button>
              ) : (
                <div style={{ marginTop: 10 }}>
                  <MapPicker onPick={setPicked} />
                  <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {(['Home', 'Work', 'Other'] as const).map((l) => (
                        <button
                          key={l}
                          onClick={() => setNewAddr((f) => ({ ...f, label: l }))}
                          style={{
                            padding: '6px 14px', borderRadius: 999, fontSize: 12, fontWeight: 700,
                            cursor: 'pointer',
                            border: `1px solid ${newAddr.label === l ? C.green : C.line}`,
                            background: newAddr.label === l ? C.greenSoft : '#fff',
                            color: newAddr.label === l ? C.greenDeep : C.muted,
                          }}
                        >
                          {l}
                        </button>
                      ))}
                    </div>
                    <textarea
                      style={{ ...input, minHeight: 60, resize: 'vertical' }}
                      placeholder="Full address (house no, street, area)"
                      value={newAddr.fullAddress}
                      onChange={(e) => setNewAddr((f) => ({ ...f, fullAddress: e.target.value }))}
                    />
                    <input
                      style={input}
                      placeholder="Landmark (optional)"
                      value={newAddr.landmark}
                      onChange={(e) => setNewAddr((f) => ({ ...f, landmark: e.target.value }))}
                    />
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        onClick={saveNewAddress}
                        disabled={savingAddr}
                        style={{
                          flex: 1, background: C.green, color: '#fff', border: 'none',
                          borderRadius: 10, padding: '11px', fontWeight: 800, fontSize: 13, cursor: 'pointer',
                        }}
                      >
                        {savingAddr ? 'Saving…' : 'Save & deliver here'}
                      </button>
                      {addresses.length > 0 && (
                        <button
                          onClick={() => setAddingNew(false)}
                          style={{
                            background: '#fff', border: `1px solid ${C.line}`, borderRadius: 10,
                            padding: '11px 16px', fontSize: 13, cursor: 'pointer', color: C.muted,
                          }}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
            )}

            {/* ── ITEMS ── */}
            <div style={card}>
              <div style={h}>🛒 Your items</div>
              {lines.map(({ p, qty }) => (
                <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '5px 0' }}>
                  <span>{p.name} × {qty}</span>
                  <b>{money(effectivePrice(p) * qty)}</b>
                </div>
              ))}
              {thalis.map((t) => (
                <div key={t.key} style={{ padding: '6px 0', borderTop: `1px dashed ${C.line}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span>🍛 {t.templateName} (Custom)</span>
                    <b>{money(t.total)}</b>
                  </div>
                  <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>
                    {Object.entries(t.selections)
                      .map(([sec, names]) => `${sec}: ${names.join(', ')}`)
                      .join(' · ')}
                  </div>
                  <button
                    onClick={() => removeThali(t.key)}
                    style={{ background: 'none', border: 'none', color: '#b3261e', fontSize: 11, fontWeight: 700, cursor: 'pointer', padding: 0, marginTop: 3 }}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            {/* ── COUPON ── */}
            <div style={card}>
              <div style={h}>🏷️ Apply coupon</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  style={{ ...input, textTransform: 'uppercase' }}
                  placeholder="Enter coupon code"
                  value={couponInput}
                  onChange={(e) => { setCouponInput(e.target.value); setCouponMsg(null); }}
                />
                <button
                  onClick={coupon ? () => { setCoupon(null); setCouponInput(''); setCouponMsg(null); } : applyCoupon}
                  disabled={checkingCoupon}
                  style={{
                    background: coupon ? '#fff' : C.orange, color: coupon ? C.orangeDeep : '#fff',
                    border: coupon ? `1px solid ${C.orange}` : 'none',
                    borderRadius: 10, padding: '0 18px', fontWeight: 800, fontSize: 13, cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {checkingCoupon ? '…' : coupon ? 'Remove' : 'Apply'}
                </button>
              </div>
              {couponMsg && (
                <div style={{ fontSize: 12, marginTop: 8, fontWeight: 600, color: couponMsg.ok ? C.greenDeep : '#c0392b' }}>
                  {couponMsg.text}
                </div>
              )}
            </div>

            {/* ── WALLET ── */}
            {walletBalance > 0 && (
              <div style={card}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                  <input type="checkbox" checked={useWallet} onChange={(e) => setUseWallet(e.target.checked)} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>💰 Use wallet balance</div>
                    <div style={{ fontSize: 12, color: C.muted }}>
                      Available: {money(walletBalance)}{useWallet ? ` · Using ${money(walletUsed)}` : ''}
                    </div>
                  </div>
                </label>
              </div>
            )}

            {/* ── INSTRUCTIONS + TIP ── */}
            <div style={card}>
              <div style={h}>📝 Anything we should know?</div>
              <div style={{ display: 'grid', gap: 8 }}>
                {!pickup && (
                  <input
                    style={input}
                    placeholder="Delivery instructions (e.g. leave at door, call on arrival)"
                    value={instructions}
                    maxLength={300}
                    onChange={(e) => setInstructions(e.target.value)}
                  />
                )}
                <input
                  style={input}
                  placeholder="Cooking note (e.g. less spicy, no onion)"
                  value={cookingNote}
                  maxLength={300}
                  onChange={(e) => setCookingNote(e.target.value)}
                />
              </div>
              {!pickup && (<>
              <div style={{ fontSize: 13, fontWeight: 700, marginTop: 12, marginBottom: 6 }}>
                🛵 Tip your rider <span style={{ color: C.muted, fontWeight: 500 }}>(100% goes to them)</span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {[0, 10, 20, 30, 50].map((t) => (
                  <button
                    key={t}
                    onClick={() => setTip(t)}
                    style={{
                      padding: '7px 14px', borderRadius: 999, fontSize: 12.5, fontWeight: 700,
                      cursor: 'pointer',
                      border: `1px solid ${tip === t ? C.green : C.line}`,
                      background: tip === t ? C.greenSoft : '#fff',
                      color: tip === t ? C.greenDeep : C.muted,
                    }}
                  >
                    {t === 0 ? 'No tip' : `₹${t}`}
                  </button>
                ))}
              </div>
              </>)}
            </div>

            {/* ── PAYMENT ── */}
            <div style={card}>
              <div style={h}>💳 Payment method</div>
              {((pickup
                ? [['cod', 'Pay at the counter', 'Cash or UPI when you collect'],
                   ['online', 'Pay Online', 'UPI / Card / Netbanking via Razorpay']]
                : [['cod', 'Cash on Delivery', 'Pay when your food arrives'],
                   ['online', 'Pay Online', 'UPI / Card / Netbanking via Razorpay']]) as [('cod' | 'online'), string, string][]).map(([val, label, sub]) => (
                <label
                  key={val}
                  style={{
                    display: 'flex', gap: 11, alignItems: 'center', padding: '12px 12px',
                    borderRadius: 13, cursor: 'pointer', marginBottom: 7,
                    background: payMethod === val ? C.greenSoft : '#fff',
                    border: `1.5px solid ${payMethod === val ? C.green : 'rgba(13,59,46,.08)'}`,
                    boxShadow: payMethod === val ? '0 3px 10px rgba(76,175,80,.15)' : 'none',
                    transition: 'all .18s',
                  }}
                >
                  <input
                    type="radio" name="pay" checked={payMethod === val}
                    onChange={() => setPayMethod(val)}
                  />
                  <div>
                    <div style={{ fontWeight: 750, fontSize: 13.5 }}>{label}</div>
                    <div style={{ fontSize: 11.5, color: C.muted }}>{sub}</div>
                  </div>
                </label>
              ))}
            </div>

            {/* ── BILL ── */}
            <div style={card}>
              <div style={h}>🧾 Bill details</div>
              {[
                ['Item total', money(subtotal)],
                /* Bug #68 — a live flash deal was lumped into one "Coupon
                   discount" line, so a discount appeared with NO coupon
                   applied and looked like a glitch. Each source is now its
                   own clearly-labelled row. */
                ...(coupon && coupon.discount > 0
                  ? [[`Coupon ${coupon.code}`, `− ${money(coupon.discount)}`]] : []),
                ...(flashOff > 0
                  ? [[`Flash deal (${Number(flashDeal?.discountPct || 0)}% OFF)`, `− ${money(flashOff)}`]] : []),
                pickup
                  ? ['Takeaway · no delivery fee', 'FREE']
                  : [
                      quoting
                        ? 'Delivery fee (calculating…)'
                        : (quote?.distanceKm != null ? `Delivery fee (${quote.distanceKm} km)` : 'Delivery fee'),
                      delivery === 0 ? 'FREE' : money(delivery),
                    ],
                ...(tipToPay > 0 ? [['Rider tip', money(tipToPay)]] : []),
                ...(walletUsed > 0 ? [['Wallet used', `− ${money(walletUsed)}`]] : []),
              ].map(([k, v]) => (
                <div key={k as string} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '4px 0', color: C.muted }}>
                  <span>{k}</span><span style={{ color: (v as string).startsWith('−') || v === 'FREE' ? C.greenDeep : C.ink }}>{v}</span>
                </div>
              ))}
              <div style={{ borderTop: `1px dashed ${C.line}`, marginTop: 8, paddingTop: 8, display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 15 }}>
                <span>To pay</span><span>{money(payable)}</span>
              </div>
              {delivery > 0 && (
                <div style={{ fontSize: 11.5, color: C.orangeDeep, marginTop: 6 }}>
                  Add {money(freeThreshold - (subtotal - discount))} more for FREE delivery
                </div>
              )}
              {pickup && pickupOutlet && (
                <div style={{ fontSize: 11.5, color: C.muted, marginTop: 6 }}>
                  🛍️ Collect from <b style={{ color: C.ink }}>{pickupOutlet.name}</b>
                </div>
              )}
              {!pickup && quote && quote.deliverable && (
                <div style={{ fontSize: 11.5, color: C.muted, marginTop: 6 }}>
                  📍 {quote.zone}
                  {quote.etaMin && quote.etaMax
                    ? <> · arrives in <b style={{ color: C.ink }}>{quote.etaMin}–{quote.etaMax} min</b></>
                    : quote.etaMinutes ? ` · approx ${quote.etaMinutes} min` : ''}
                </div>
              )}
              {/* WhatsApp policy: tell customers before messaging them, and how to stop. */}
              {settings.whatsappUpdates && (
                <div style={{ fontSize: 11.5, color: C.muted, marginTop: 6 }}>
                  💬 We&apos;ll send order updates on WhatsApp to your mobile number. Reply STOP anytime to turn them off.
                </div>
              )}
              {!pickup && quote && !quote.deliverable && (
                <div style={{ fontSize: 12, color: '#C0392B', marginTop: 8, fontWeight: 700 }}>
                  {quote.reason === 'out_of_range'
                    ? '⚠️ This address is outside our delivery area.'
                    : '⚠️ Please drop a pin on the map so we can calculate delivery.'}
                </div>
              )}
            </div>

            {paidButStuck && (
              <div style={{ background: C.greenSoft, border: `1px solid ${C.green}`, borderRadius: 12, padding: '12px 14px', fontSize: 13, marginBottom: 14 }}>
                <b style={{ color: C.greenDeep }}>✅ Payment received — your money is safe.</b>{' '}
                We hit a snag confirming the order in this tab, but our server will finish it
                automatically within a minute.{' '}
                <a href="/orders" style={{ color: C.greenDeep, fontWeight: 800 }}>Check your orders →</a>
              </div>
            )}
            {error && (
              <div style={{ background: '#fdecea', border: '1px solid #f5c6cb', color: '#c0392b', borderRadius: 12, padding: '10px 14px', fontSize: 13, marginBottom: 90 }}>
                {error}
              </div>
            )}
            <div style={{ height: 80 }} />
          </>
        )}
      </div>
    </AppShell>
  );
}

const CHECKOUT_CSS = `
.ck-mode { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:14px; }
.ck-mode-btn { display:flex; align-items:center; gap:10px; text-align:left; padding:13px 14px; border-radius:18px;
  border:1.5px solid rgba(13,59,46,.10); background:#fff; cursor:pointer; font:inherit; color:${C.ink};
  box-shadow:0 6px 18px rgba(13,59,46,.06); transition:border-color .18s, background .18s, transform .1s; }
.ck-mode-btn:active { transform:scale(.98); }
.ck-mode-btn.on { border-color:${C.green}; background:${C.greenSoft}; box-shadow:0 6px 18px rgba(76,175,80,.18); }
.ck-mode-btn:disabled { opacity:.55; cursor:not-allowed; }
.ck-mode-ic { font-size:22px; line-height:1; }
.ck-mode-btn b { display:block; font-size:14.5px; font-weight:850; }
.ck-mode-btn small { display:block; font-size:11.5px; color:${C.muted}; margin-top:1px; }
.ck-outlet { display:flex; gap:10px; align-items:flex-start; padding:11px 12px; border-radius:13px; cursor:pointer;
  border:1.5px solid rgba(13,59,46,.08); transition:border-color .18s, background .18s; }
.ck-outlet input { margin-top:3px; accent-color:${C.green}; }
.ck-outlet.on { border-color:${C.green}; background:${C.greenSoft}; }
.ck-outlet.soon { cursor:default; opacity:.7; }
.ck-outlet-name { display:flex; flex-wrap:wrap; gap:6px; align-items:center; font-weight:800; font-size:13.5px; }
.ck-outlet-name em { font-style:normal; font-size:10.5px; font-weight:800; color:${C.orangeDeep}; background:${C.orangeSoft};
  border-radius:99px; padding:2px 8px; }
.ck-outlet-sub { display:block; font-size:12px; color:${C.muted}; margin-top:2px; }
.ck-outlet-note { display:block; font-size:11.5px; color:${C.greenDeep}; margin-top:4px; font-weight:600; }
.ck-dir { font-size:12px; font-weight:800; color:${C.greenDeep}; text-decoration:none; white-space:nowrap; padding-top:1px; }
`;
