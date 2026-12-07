/**
 * Bites Theory — shared library
 * Types, theme tokens, API helpers, and small utilities used by every page.
 */
import { withBrand } from './brands';

/* ───────────── config ───────────── */
export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:3001/api';
export const AVATAR_FULL = `${API_BASE}/uploads/theory-bhaiya-avatar.png`;
export const AVATAR_FACE = `${API_BASE}/uploads/theory-bhaiya-face.png`;

/* ───────────── theme ───────────── */
/* Multi-brand: every colour is a CSS variable set on <html> per brand
   (app/lib/brands.ts). The fallback is Bites Theory's colour, so a page
   rendered without the variables still looks right. Use these wherever CSS
   is accepted; canvas code needs real hex values (see brands.ts). */
export const C = {
  green: 'var(--c-green, #4CAF50)',
  greenDeep: 'var(--c-green-deep, #2e7d32)',
  dark: 'var(--c-dark, #0D3B2E)',
  darkSoft: 'var(--c-dark-soft, #13503c)',
  orange: 'var(--c-orange, #F59E0B)',
  orangeDeep: 'var(--c-orange-deep, #b76e00)',
  ink: 'var(--c-ink, #0D3B2E)',
  muted: 'var(--c-muted, #6b7d74)',
  line: 'var(--c-line, #e4ebe6)',
  bg: 'var(--c-bg, #f4f6f3)',
  greenSoft: 'var(--c-green-soft, #e8f5e9)',
  orangeSoft: 'var(--c-orange-soft, #fef3e2)',
};

/* ───────────── utils ───────────── */
export const money = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN');

export function imgUrl(src: string) {
  if (!src) return '';
  if (src.startsWith('http')) return src;
  return `${API_BASE}/uploads/${src.replace(/^\/+/, '')}`;
}

export function catEmoji(name: string): string {
  const n = (name || '').toLowerCase();
  if (/thali/.test(n)) return '🍛';
  if (/health|salad|diet/.test(n)) return '🥗';
  if (/protein|gym|muscle/.test(n)) return '💪';
  if (/break/.test(n)) return '🍳';
  if (/drink|bever|juice|shake/.test(n)) return '🥤';
  if (/snack|fast/.test(n)) return '🍔';
  if (/sweet|dessert/.test(n)) return '🍮';
  if (/roll|wrap/.test(n)) return '🌯';
  if (/pizza|pasta/.test(n)) return '🍕';
  return '🍽️';
}

/* ───────────── types ───────────── */
export interface Category {
  id: number;
  name: string;
  slug: string;
  image: string;
  emoji?: string;
  /** home-page order (lower first) */
  sortOrder?: number;
  /** featured categories get their own section at the top of the home page */
  featured?: boolean;
}

export interface Product {
  id: number;
  categoryId: number;
  name: string;
  slug: string;
  description: string;
  image: string;
  /** short dish clip (Admin → Products → Product video) */
  videoUrl?: string | null;
  price: number;
  offerPrice: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  rating: number;
  isTodaysSpecial: boolean;
  isVeg: boolean;
  specialTag: string;
  isSpinWheel: boolean;
  stockStatus?: string;
  stockQty?: number | null;
  /** the same dish on each app (their menu price); null = not listed there */
  zomatoPrice?: number | null;
  swiggyPrice?: number | null;
  toingPrice?: number | null;
  /** order inside its category */
  sortOrder?: number;
}

export interface OrderItem {
  id: number;
  name: string;
  image: string;
  price: number;
  qty: number;
  thaliConfig?: { items?: { section: string; name: string; qty: number; unitPrice: number; lineTotal: number }[]; total?: number } | null;
}

export interface Order {
  id: string;
  createdAt: number; // epoch ms
  items: OrderItem[];
  total: number;
  status: 'placed' | 'preparing' | 'on_the_way' | 'delivered';
}

/* ───────────── API ───────────── */
function normalizeProduct(p: any): Product {
  return {
    id: Number(p.id),
    categoryId: Number(p.categoryId ?? p.category_id),
    name: p.name || 'Item',
    slug: p.slug || '',
    description: p.description || '',
    image: p.image || '',
    videoUrl: p.videoUrl || p.video_url || null,
    price: Number(p.price) || 0,
    offerPrice: Number(p.offerPrice ?? p.offer_price) || 0,
    calories: Number(p.calories) || 0,
    protein: Number(p.protein) || 0,
    carbs: Number(p.carbs) || 0,
    fat: Number(p.fat) || 0,
    rating: Number(p.rating) || 0,
    isTodaysSpecial: Boolean(p.isTodaysSpecial ?? p.is_todays_special),
    isVeg: p.isVeg === undefined && p.is_veg === undefined ? true : Boolean(p.isVeg ?? p.is_veg),
    specialTag: p.specialTag || p.special_tag || '',
    isSpinWheel: Boolean(p.isSpinWheel ?? p.is_spin_wheel),
    stockStatus: p.stockStatus || p.stock_status || 'in_stock',
    stockQty: p.stockQty ?? p.stock_qty ?? null,
    zomatoPrice: optNum(p.zomatoPrice ?? p.zomato_price),
    swiggyPrice: optNum(p.swiggyPrice ?? p.swiggy_price),
    toingPrice: optNum(p.toingPrice ?? p.toing_price),
    sortOrder: Number(p.sortOrder ?? p.sort_order) || 0,
  };
}

/** a positive number, else null ("not listed on that app") */
function optNum(v: unknown): number | null {
  const n = Number(v);
  return v === null || v === undefined || v === '' || !Number.isFinite(n) || n <= 0 ? null : n;
}

function normalizeCategory(c: any): Category {
  return {
    id: Number(c.id),
    name: c.name || 'Category',
    slug: c.slug || '',
    image: c.image || '',
    emoji: catEmoji(c.name || ''),
    sortOrder: Number(c.sortOrder ?? c.sort_order) || 0,
    featured: Boolean(c.featured),
  };
}

export async function fetchCatalog(): Promise<{
  products: Product[];
  categories: Category[];
}> {
  const [pRes, cRes] = await Promise.all([
    fetch(withBrand(`${API_BASE}/products`)),
    fetch(withBrand(`${API_BASE}/categories`)),
  ]);
  if (!pRes.ok || !cRes.ok) throw new Error('load failed');
  const pRows = await pRes.json();
  const cRows = await cRes.json();
  return {
    products: (pRows as any[]).map(normalizeProduct),
    categories: (cRows as any[])
      .filter((c) => c.isActive === undefined || c.isActive || c.is_active)
      .map(normalizeCategory),
  };
}

/* price actually charged for a product (offer if valid, else base) */
export function effectivePrice(p: Product): number {
  return p.offerPrice > 0 && p.offerPrice < p.price ? p.offerPrice : p.price;
}
export function hasOffer(p: Product): boolean {
  return p.offerPrice > 0 && p.offerPrice < p.price;
}
export function offerPct(p: Product): number {
  return hasOffer(p) ? Math.round((1 - p.offerPrice / p.price) * 100) : 0;
}


/* ───────────── API orders (backend-driven, Swiggy-style) ───────────── */
export type ApiOrderStatus =
  | 'order_received' | 'order_confirmed' | 'preparing_food' | 'food_ready'
  | 'assigned_to_delivery' | 'out_for_delivery' | 'arriving_soon'
  | 'delivered' | 'cancelled';

export const STATUS_META: Record<ApiOrderStatus, { label: string; emoji: string; step: number }> = {
  order_received:       { label: 'Order received',   emoji: '🧾', step: 0 },
  order_confirmed:      { label: 'Confirmed',        emoji: '✅', step: 1 },
  preparing_food:       { label: 'Preparing food',   emoji: '👨\u200d🍳', step: 2 },
  food_ready:           { label: 'Food ready',       emoji: '🍱', step: 3 },
  assigned_to_delivery: { label: 'Rider assigned',   emoji: '🛵', step: 4 },
  out_for_delivery:     { label: 'Out for delivery', emoji: '🛣️', step: 5 },
  arriving_soon:        { label: 'Arriving soon',    emoji: '📍', step: 6 },
  delivered:            { label: 'Delivered',        emoji: '🎉', step: 7 },
  cancelled:            { label: 'Cancelled',        emoji: '❌', step: -1 },
};
export const TRACK_STEPS: ApiOrderStatus[] = [
  'order_received', 'order_confirmed', 'preparing_food', 'food_ready',
  'assigned_to_delivery', 'out_for_delivery', 'arriving_soon', 'delivered',
];
/** Takeaway: no rider, so ready → picked up. */
export const PICKUP_STEPS: ApiOrderStatus[] = [
  'order_received', 'order_confirmed', 'preparing_food', 'food_ready', 'delivered',
];
export const PICKUP_META: Partial<Record<ApiOrderStatus, { label: string; emoji: string }>> = {
  food_ready: { label: 'Ready for pickup', emoji: '🛍️' },
  delivered:  { label: 'Picked up', emoji: '🎉' },
};
/** Status label/emoji, takeaway-aware. */
export function statusMeta(status: ApiOrderStatus, pickup?: boolean) {
  const base = STATUS_META[status];
  const o = pickup ? PICKUP_META[status] : undefined;
  return base ? { ...base, ...(o || {}) } : null;
}

export interface ApiOrderItem {
  id: number; productId: number; productName: string;
  unitPrice: number; quantity: number; lineTotal: number;
  thaliConfig?: { items?: { section: string; name: string; qty: number; unitPrice: number; lineTotal: number }[]; total?: number } | null;
}
export interface ApiOrder {
  id: number; orderNumber: string; userId: number;
  subtotal: number; discount: number; deliveryCharge: number;
  walletUsed: number; total: number;
  status: ApiOrderStatus;
  placedAt: string;
  deliveryAddress?: string | null;
  deliveryLat?: number | null; deliveryLng?: number | null;
  etaMinutes?: number | null;
  items?: ApiOrderItem[];
  history?: { status: string; note?: string; createdAt: string }[];
  partner?: {
    id: number; name: string; mobile: string; vehicleNo?: string;
    photo?: string; lat?: number | null; lng?: number | null;
    locationUpdatedAt?: string | null;
  } | null;
  store?: { lat: number; lng: number; address?: string | null } | null;
  /** Set when the kitchen booked a Porter instead of a house rider. */
  courier?: {
    provider: string; label: string; riderName: string | null;
    riderPhone: string | null; trackingUrl: string | null;
  } | null;
  deliveryOtp?: string | null;
  /** The promise made at checkout: the high end of the range shown then. */
  promisedAt?: string | null;
  promisedMin?: number | null;
  promisedMax?: number | null;
  /** Shared trip: drops the rider makes before this one. */
  stopsBefore?: number;
  /** Live ETA is past the promise. */
  runningLate?: boolean;
  /** takeaway: the customer collects from pickupOutlet (no rider) */
  fulfillment?: 'delivery' | 'pickup';
  pickupOutletId?: number | null;
  /** rider Accept / Reject: null = the assigned rider has not answered yet */
  riderAcceptedAt?: string | null;
  /** "Ramesh rejected: bike puncture", until another rider is assigned */
  riderRejectedNote?: string | null;
  pickupOutlet?: {
    id: number; name: string; address: string | null; phone: string | null;
    mapsUrl: string | null; note: string | null; lat: number | null; lng: number | null;
  } | null;
  prepVideoUrl?: string | null;
  cookingNote?: string | null;
  deliveryInstructions?: string | null;
  tip?: number | null;
  paymentMethod?: string | null;
}

export interface SavedAddress {
  id: number; userId: number; label?: string; fullAddress: string;
  landmark?: string; pincode?: string; city?: string; state?: string;
  isDefault?: boolean; latitude?: number | null; longitude?: number | null;
}

async function jsonOrThrow(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.message?.toString?.() || data?.message || 'Request failed');
  return data;
}

/* ── user token: proves to the backend that this browser is user X ──
   Minted by /api/user-token (Next server, session-based), verified by the
   NestJS UserAuthGuard. Cached ~25 min (token itself lasts 30). */
let _userToken: { value: string | null; exp: number } | null = null;
async function getUserToken(): Promise<string | null> {
  if (_userToken && Date.now() < _userToken.exp) return _userToken.value;
  try {
    const res = await fetch('/api/user-token', { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    _userToken = { value: data?.token || null, exp: Date.now() + 25 * 60 * 1000 };
    return _userToken.value;
  } catch {
    return null;
  }
}
async function authHeaders(): Promise<Record<string, string>> {
  const token = await getUserToken();
  return token
    ? { 'Content-Type': 'application/json', 'x-user-token': token }
    : { 'Content-Type': 'application/json' };
}

export async function fetchMyOrders(userId: number): Promise<ApiOrder[]> {
  // token proves ownership — backend rejects reading other users' orders
  const res = await fetch(`${API_BASE}/orders?userId=${userId}`,
    { cache: 'no-store', headers: await authHeaders() });
  return jsonOrThrow(res);
}
/** My healthy-day streak (self-only on the server now). */
export async function fetchStreak(userId: number): Promise<{ streak: number }> {
  const res = await fetch(`${API_BASE}/orders/streak/${userId}`,
    { cache: 'no-store', headers: await authHeaders() });
  return jsonOrThrow(res);
}
export async function fetchOrderTrack(orderId: number | string): Promise<ApiOrder> {
  const res = await fetch(`${API_BASE}/orders/${orderId}/track`,
    { cache: 'no-store', headers: await authHeaders() });
  return jsonOrThrow(res);
}
export interface DeliveryQuote {
  deliveryCharge: number;
  distanceKm: number | null;
  etaMinutes: number;
  zone: string;
  pincode: string | null;
  freeAbove: number;
  deliverable: boolean;
  reason: 'ok' | 'no_pin' | 'out_of_range';
  /** Honest range from the kitchen's time model ("30-40 min"); null on older servers. */
  etaMin?: number | null;
  etaMax?: number | null;
}

export async function fetchDeliveryQuote(args: {
  addressId?: number; deliveryLat?: number; deliveryLng?: number; subtotal: number;
  /** cart lines: lets the server size the prep time (one chai ≠ six thalis) */
  items?: { productId: number; quantity: number }[];
}): Promise<DeliveryQuote | null> {
  try {
    const res = await fetch(`${API_BASE}/orders/delivery-quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function fetchAddresses(userId: number): Promise<SavedAddress[]> {
  const res = await fetch(`${API_BASE}/addresses?userId=${userId}`, { cache: 'no-store', headers: await authHeaders() });
  return jsonOrThrow(res);
}
export async function createAddress(a: Partial<SavedAddress>): Promise<SavedAddress> {
  const res = await fetch(`${API_BASE}/addresses`, {
    method: 'POST', headers: await authHeaders(), body: JSON.stringify(a),
  });
  return jsonOrThrow(res);
}
export async function validateCoupon(code: string, subtotal: number, userId?: number):
  Promise<{ valid: boolean; discount: number; message: string; couponId: number | null }> {
  const res = await fetch(withBrand(`${API_BASE}/coupons/validate`), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, subtotal, userId }),
  });
  return res.json();
}
export interface CheckoutPayload {
  thaliItems?: { templateId: number; selections: { optionId: number; qty: number }[] }[];
  userId: number;
  items: { productId: number; quantity: number }[];
  addressId?: number;
  deliveryAddress?: string; deliveryLat?: number; deliveryLng?: number;
  couponCode?: string; useWallet?: boolean;
  paymentMethod?: 'cod' | 'online';
  tipAmount?: number;
  deliveryInstructions?: string;
  cookingNote?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  /** takeaway: collect at an outlet instead of delivery */
  fulfillment?: Fulfillment;
  pickupOutletId?: number;
}
export type Fulfillment = 'delivery' | 'pickup';

/** An outlet as the customer sees it (GET /storefront/outlets). */
export interface PublicOutlet {
  id: number; name: string; address: string | null; phone: string | null;
  mapsUrl: string | null; note: string | null; lat: number | null; lng: number | null;
  /** listed as a takeaway option */
  pickup: boolean;
  /** cooks the delivery orders */
  cooksDelivery: boolean;
  /** takeaway start date (YYYY-MM-DD) — shown as "Opening …" until then */
  opensOn: string | null;
  /** takeaway can be ordered today */
  pickupOpen: boolean;
}
export async function fetchOutlets(): Promise<PublicOutlet[]> {
  const res = await fetch(`${API_BASE}/storefront/outlets`, { cache: 'no-store' });
  if (!res.ok) return [];
  return res.json();
}
/** Directions link: the outlet's own Maps link, else its pin, else its address. */
export function outletDirections(o: Pick<PublicOutlet, 'mapsUrl' | 'lat' | 'lng' | 'address' | 'name'>): string {
  if (o.mapsUrl) return o.mapsUrl;
  if (o.lat != null && o.lng != null) return `https://www.google.com/maps/dir/?api=1&destination=${o.lat},${o.lng}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${o.name}, ${o.address || 'Indore'}`)}`;
}

export async function checkoutOrder(payload: CheckoutPayload): Promise<ApiOrder & { pointsEarned?: number }> {
  const res = await fetch(`${API_BASE}/orders/checkout`, {
    method: 'POST', headers: await authHeaders(), body: JSON.stringify(payload),
  });
  return jsonOrThrow(res);
}

/** Customer cancels their own order (allowed until the kitchen starts cooking). */
export async function cancelOrder(
  orderId: number | string, userId: number,
  refundTo?: 'original' | 'wallet',           // #99: refund destination
): Promise<ApiOrder> {
  const res = await fetch(`${API_BASE}/orders/${orderId}/cancel`, {
    method: 'POST', headers: await authHeaders(),
    body: JSON.stringify({ userId, ...(refundTo ? { refundTo } : {}) }),
  });
  return jsonOrThrow(res);
}

/** Online pay step 1: ask the backend to open a Razorpay order. */
export interface PaymentOrder {
  razorpayOrderId: string; amount: number; currency: string;
  keyId: string; payable: number; subtotal: number; discount: number;
  deliveryCharge: number; walletUsed: number;
}
export async function createPaymentOrder(payload: {
  userId: number; items: { productId: number; quantity: number }[];
  thaliItems?: { templateId: number; selections: { optionId: number; qty: number }[] }[];
  addressId?: number; couponCode?: string; useWallet?: boolean;
  // full destination + extras are snapshotted server-side so the Razorpay
  // webhook can finish the order even if this tab dies after paying
  deliveryAddress?: string; deliveryLat?: number; deliveryLng?: number;
  tipAmount?: number; deliveryInstructions?: string; cookingNote?: string;
  fulfillment?: Fulfillment; pickupOutletId?: number;
}): Promise<PaymentOrder> {
  const res = await fetch(`${API_BASE}/orders/create-payment`, {
    method: 'POST', headers: await authHeaders(), body: JSON.stringify(payload),
  });
  return jsonOrThrow(res);
}


/* ───────────── banners ───────────── */
export interface Banner {
  id: number; title: string; imageUrl: string; linkUrl: string;
  position: string; sortOrder: number;
}
export async function fetchBanners(): Promise<Banner[]> {
  try {
    const res = await fetch(withBrand(`${API_BASE}/banners`), { cache: 'no-store' });
    if (!res.ok) return [];
    const rows = await res.json();
    return (rows as any[])
      .filter((b) => b.isActive ?? b.is_active ?? true)
      .map((b) => ({
        id: Number(b.id), title: b.title || '',
        imageUrl: b.imageUrl || b.image_url || '',
        linkUrl: b.linkUrl || b.link_url || '',
        position: b.position || 'hero',
        sortOrder: Number(b.sortOrder ?? b.sort_order) || 0,
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch { return []; }
}

/* ───────────── account: wallet / favorites / reviews / addresses ───────────── */
export interface WalletTxn {
  id: number; userId: number; type: 'credit' | 'debit' | string;
  amount: number; reason?: string | null; orderId?: number | null;
  createdAt?: string | null;
}
export interface WalletSummary {
  balance: number; totalCredited: number; totalDebited: number;
}
export interface FavoriteRow {
  id: number; productId: number; createdAt?: string;
  name: string; image: string; price: number; offerPrice: number;
  rating: number; isVeg?: boolean; status?: string; slug?: string;
}
export interface MyReview {
  id: number; productId: number; orderId?: number | null;
  rating: number; comment?: string | null; createdAt?: string;
  image1?: string | null; image2?: string | null; image3?: string | null;
  productName?: string; productImage?: string;
}

export async function fetchWalletTransactions(userId: number): Promise<WalletTxn[]> {
  const res = await fetch(`${API_BASE}/wallet-transactions?userId=${userId}`, { cache: 'no-store', headers: await authHeaders() });
  return jsonOrThrow(res);
}
export async function fetchWalletSummary(userId: number): Promise<WalletSummary> {
  const res = await fetch(`${API_BASE}/wallet-transactions/summary?userId=${userId}`, { cache: 'no-store', headers: await authHeaders() });
  return jsonOrThrow(res);
}
export async function fetchFavorites(userId: number): Promise<FavoriteRow[]> {
  const res = await fetch(`${API_BASE}/favorites?userId=${userId}`, { cache: 'no-store', headers: await authHeaders() });
  return jsonOrThrow(res);
}
export async function fetchFavoriteIds(userId: number): Promise<number[]> {
  const res = await fetch(`${API_BASE}/favorites/ids?userId=${userId}`, { cache: 'no-store', headers: await authHeaders() });
  return jsonOrThrow(res);
}
export async function toggleFavorite(userId: number, productId: number):
  Promise<{ favorited: boolean; productId: number }> {
  const res = await fetch(`${API_BASE}/favorites/toggle`, {
    method: 'POST', headers: await authHeaders(),
    body: JSON.stringify({ userId, productId }),
  });
  return jsonOrThrow(res);
}
export async function fetchMyReviews(userId: number): Promise<MyReview[]> {
  const res = await fetch(`${API_BASE}/reviews?userId=${userId}`, { cache: 'no-store', headers: await authHeaders() });
  return jsonOrThrow(res);
}

/** Reviews for a single product, to show on the product page. */
export interface ProductReview {
  id: number; userId: number; productId: number;
  rating: number; comment?: string | null; createdAt?: string;
}
export async function fetchProductReviews(productId: number): Promise<ProductReview[]> {
  const res = await fetch(`${API_BASE}/reviews?productId=${productId}`, { cache: 'no-store' });
  return jsonOrThrow(res);
}
export async function postReview(r: {
  userId: number; productId: number; rating: number; comment?: string; orderId?: number;
}): Promise<ProductReview> {
  const res = await fetch(`${API_BASE}/reviews`, {
    method: 'POST', headers: await authHeaders(),
    body: JSON.stringify(r),
  });
  return jsonOrThrow(res);
}

/** Delete my review (ownership enforced server-side via x-user-token). */
export async function deleteReview(id: number): Promise<{ deleted: boolean; id: number }> {
  const res = await fetch(`${API_BASE}/reviews/${id}`, {
    method: 'DELETE', headers: await authHeaders(),
  });
  return jsonOrThrow(res);
}

/** Loyalty balance + tier progress for the logged-in user. */
export interface LoyaltySummary {
  points: number; tier: string; nextTier: string | null; pointsToNext: number;
}
export interface PointsEntry {
  id: number; points: number; type: 'earn' | 'redeem' | string;
  reason?: string | null; orderId?: number | null; createdAt?: string;
}
export async function fetchLoyaltySummary(userId: number): Promise<LoyaltySummary> {
  const res = await fetch(`${API_BASE}/loyalty-points/summary?userId=${userId}`, { cache: 'no-store', headers: await authHeaders() });
  return jsonOrThrow(res);
}
export async function fetchPointsHistory(userId: number): Promise<PointsEntry[]> {
  const res = await fetch(`${API_BASE}/loyalty-points?userId=${userId}`, { cache: 'no-store', headers: await authHeaders() });
  return jsonOrThrow(res);
}
export async function updateAddress(id: number, patch: Partial<SavedAddress>): Promise<SavedAddress> {
  const res = await fetch(`${API_BASE}/addresses/${id}`, {
    method: 'PATCH', headers: await authHeaders(), body: JSON.stringify(patch),
  });
  return jsonOrThrow(res);
}
export async function deleteAddress(id: number): Promise<{ deleted: boolean; id: number }> {
  const res = await fetch(`${API_BASE}/addresses/${id}`, { method: 'DELETE', headers: await authHeaders() });
  return jsonOrThrow(res);
}

/* ───────────── notifications ───────────── */
export interface AppNotification {
  id: number; userId: number | null; orderId: number | null;
  title: string | null; body: string | null; createdAt: string | null;
}
export async function fetchNotifications(userId: number): Promise<AppNotification[]> {
  const res = await fetch(`${API_BASE}/notifications?userId=${userId}`, { cache: 'no-store', headers: await authHeaders() });
  return jsonOrThrow(res);
}

/* ───────────── referrals ───────────── */
export interface ReferralRow {
  id: number; referrerId: number; referredUserId: number;
  referralCode: string | null; rewardAmount: number | null;
  isConverted: boolean | null; rewarded: boolean | null; createdAt: string | null;
}
export async function fetchMyReferrals(userId: number): Promise<ReferralRow[]> {
  const res = await fetch(`${API_BASE}/referrals?referrerId=${userId}`, { cache: 'no-store', headers: await authHeaders() });
  return jsonOrThrow(res);
}
export async function claimReferral(userId: number, code: string):
  Promise<{ ok: boolean; message: string }> {
  const res = await fetch(`${API_BASE}/referrals/claim`, {
    method: 'POST', headers: await authHeaders(),
    body: JSON.stringify({ userId, code }),
  });
  return jsonOrThrow(res);
}

/* ───────────── customizable invoice / bill layout ───────────── */
export interface InvoiceConfig {
  brandName: string; logoUrl: string; tagline: string; addressLine: string;
  phone: string; gstin: string; fssai: string;
  accentColor: string; paper: 'thermal58' | 'thermal80' | 'a4';
  showLogo: boolean; showGstin: boolean; showFssai: boolean; showCustomer: boolean;
  showItemsTable: boolean;
  columns: { qty: boolean; unitPrice: boolean; lineTotal: boolean };
  showTaxBreakup: boolean; showPaymentMethod: boolean; showQrNote: boolean;
  headerNote: string; footerNote: string; thankYouNote: string;
  chefTicketTitle: string; chefShowNotes: boolean;
  autoPrintOnReady: boolean;
  websiteUrl: string; showReorderQr: boolean;
  instagramHandle: string; instagramUrl: string; showInstaQr: boolean;
  /* WhatsApp direct-ordering line printed on the customer bill */
  whatsappNumber: string; showWhatsappLine: boolean;
  /* personalized thank-you line — auto-fills the customer's first name.
     {name} in each template is replaced at print time; a line is picked so
     repeat customers don't always get the same wording. */
  showPersonalGreeting: boolean; personalGreetings: string[];
}

export const DEFAULT_INVOICE_CONFIG: InvoiceConfig = {
  brandName: 'Bites Theory', logoUrl: '', tagline: 'Smart Food. Better Living.',
  addressLine: 'Indore, Madhya Pradesh', phone: '+91 90000 00000', gstin: '', fssai: '',
  accentColor: '#2e7d32', paper: 'thermal80',
  showLogo: true, showGstin: false, showFssai: false, showCustomer: true,
  showItemsTable: true, columns: { qty: true, unitPrice: true, lineTotal: true },
  showTaxBreakup: true, showPaymentMethod: true, showQrNote: false,
  headerNote: '', footerNote: 'Thank you for ordering with us!', thankYouNote: 'See you again soon 🍱',
  chefTicketTitle: 'KITCHEN TICKET', chefShowNotes: true, autoPrintOnReady: false,
  websiteUrl: 'https://www.bitestheory.com/', showReorderQr: true,
  instagramHandle: '@bitestheoryofficial', instagramUrl: 'https://instagram.com/bitestheoryofficial', showInstaQr: false,
  whatsappNumber: '', showWhatsappLine: true,
  showPersonalGreeting: true,
  personalGreetings: [
    '{name}, thank you for ordering and trusting us! 🙏',
    'Thanks a ton, {name}! Hope you love every bite. 🍱',
    '{name}, your order means the world to us. See you again soon!',
    'Made with care for you, {name}. Thank you for choosing us! ❤️',
  ],
};

/** "Notify me on opening day". Signed in → the profile mobile is used when no phone is given. */
export async function subscribeLaunch(phone?: string): Promise<{ ok: true; phone: string; already: boolean }> {
  const res = await fetch(withBrand(`${API_BASE}/storefront/launch/notify`), {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(phone ? { phone } : {}),
  });
  return jsonOrThrow(res);
}

/** Public settings read — includes invoiceConfig once migration is applied. */
export async function fetchStoreSettings(): Promise<any> {
  const res = await fetch(`${API_BASE}/settings`, { cache: 'no-store' });
  return jsonOrThrow(res);
}

/* ───────────── offers (timed campaigns) ───────────── */
export interface LiveOffer {
  id: number;
  title: string;
  subtitle?: string | null;
  offerType: 'flat' | 'percentage' | 'free_item' | 'free_delivery';
  rewardValue: number;
  maxDiscount?: number | null;
  minOrder: number;
  /** absolute ISO end time — the client counts down FROM this, never from a
   *  server-sent "secondsLeft", so a wrong device clock can't show an expired
   *  offer as live. */
  endsAt: string;
  secondsLeft: number;
  imageUrl?: string | null;
  badge?: string | null;
  accent?: string | null;
  freeProductId?: number | null;
  freeProductName?: string | null;
  freeProductImage?: string | null;
  freeProductPrice?: number | null;
  usedByYou: number;
  exhausted: boolean;
  /** null = unlimited; a number only when it's genuinely limited */
  remaining: number | null;
}

/** Offers live right now. Sends the user token so `usedByYou` is accurate. */
export async function fetchOffers(): Promise<LiveOffer[]> {
  try {
    const res = await fetch(withBrand(`${API_BASE}/offers`), {
      cache: 'no-store', headers: await authHeaders(),
    });
    if (!res.ok) return [];
    return await res.json();
  } catch { return []; }
}

/** Check an offer against the current cart before applying it. */
export async function checkOffer(
  id: number, subtotal: number, deliveryCharge: number,
): Promise<{ valid: boolean; discount: number; freeProductId?: number | null; freeDelivery?: boolean; message?: string }> {
  try {
    const res = await fetch(
      `${API_BASE}/offers/${id}/check?subtotal=${subtotal}&deliveryCharge=${deliveryCharge}`,
      { cache: 'no-store', headers: await authHeaders() });
    if (!res.ok) return { valid: false, discount: 0, message: 'Could not check this offer.' };
    return await res.json();
  } catch { return { valid: false, discount: 0, message: 'Could not check this offer.' }; }
}

/* ───────────── help centre (FAQ) ───────────── */
export interface FaqArticle {
  id: number; question: string; answer: string;
  actionLabel?: string | null; actionUrl?: string | null;
}
export interface FaqCategory {
  id: number; name: string; slug: string; icon?: string;
  description?: string; articles: FaqArticle[];
}

/** Whole help centre, admin-managed. Optional search term. */
export async function fetchFaq(q = ''): Promise<FaqCategory[]> {
  try {
    const res = await fetch(`${API_BASE}/faq?q=${encodeURIComponent(q)}`, { cache: 'no-store' });
    if (!res.ok) return [];
    return await res.json();
  } catch { return []; }
}

/** Fire-and-forget: tells the admin which answers people actually open. */
export function trackFaqView(id: number): void {
  fetch(`${API_BASE}/faq/${id}/view`, { method: 'POST' }).catch(() => {});
}

/** "Was this helpful?" — signed-in votes are deduped server-side. */
export async function sendFaqFeedback(id: number, helpful: boolean, comment?: string) {
  try {
    await fetch(`${API_BASE}/faq/${id}/feedback`, {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ helpful, comment }),
    });
  } catch { /* feedback must never block the user */ }
}

/* ───────────── prep video (admin) ───────────── */
export async function setOrderPrepVideo(
  orderId: number | string, prepVideoUrl: string | null,
  adminHeaders: Record<string, string>,
): Promise<any> {
  const res = await fetch(`${API_BASE}/orders/${orderId}/prep-video`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...adminHeaders },
    body: JSON.stringify({ prepVideoUrl }),
  });
  return jsonOrThrow(res);
}

/* ───────────── admin-assigned coupons ───────────── */
export interface CouponAssignmentRow {
  id: number; couponId: number; userId: number; note?: string | null;
  isUsed: boolean; orderId?: number | null; createdAt: string;
  usedAt?: string | null; couponCode?: string; userEmail?: string; userName?: string;
}
export async function fetchCouponAssignments(
  adminHeaders: Record<string, string>, userId?: number,
): Promise<CouponAssignmentRow[]> {
  const q = userId ? `?userId=${userId}` : '';
  const res = await fetch(`${API_BASE}/coupon-assignments${q}`, {
    headers: adminHeaders, cache: 'no-store',
  });
  return jsonOrThrow(res);
}
export async function assignCoupon(
  couponId: number, userId: number, note: string | undefined,
  adminHeaders: Record<string, string>,
  sendEmail = false,
): Promise<CouponAssignmentRow & {
  /* null when the admin didn't tick "email it"; otherwise reports whether the
     send worked, so the UI can say so without a second request. */
  mail?: { emailed: boolean; to?: string; reason?: string } | null;
}> {
  const res = await fetch(`${API_BASE}/coupon-assignments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...adminHeaders },
    body: JSON.stringify({ couponId, userId, note, sendEmail }),
  });
  return jsonOrThrow(res);
}
export async function deleteCouponAssignment(
  id: number, adminHeaders: Record<string, string>,
): Promise<{ deleted: boolean; id: number }> {
  const res = await fetch(`${API_BASE}/coupon-assignments/${id}`, {
    method: 'DELETE', headers: adminHeaders,
  });
  return jsonOrThrow(res);
}
/** Customer: unused coupons gifted to me. */
export async function fetchMyGiftedCoupons(userId: number): Promise<any[]> {
  try {
    const res = await fetch(`${API_BASE}/coupon-assignments?userId=${userId}&mine=1`, { cache: 'no-store', headers: await authHeaders() });
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
}

/* ───────────── admin auth ───────────── */
export async function adminLogin(email: string, password: string):
  Promise<{ ok: boolean; adminKey: string; token?: string; admin: { id: number; name: string; email: string; role?: string; roleId?: number | null } }> {
  const res = await fetch(`${API_BASE}/admin-users/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return jsonOrThrow(res);
}

/* ───────────── support tickets (#27 / #53) ───────────── */
export interface SupportTicket {
  id: number; userId?: number; orderId?: number;
  subject?: string; message?: string; status?: string;
  createdAt?: string; updatedAt?: string;
}
/** Customer raises a support ticket. */
export async function createSupportTicket(payload: {
  userId: number; subject: string; message: string; orderId?: number;
}): Promise<SupportTicket> {
  const res = await fetch(`${API_BASE}/support-tickets`, {
    method: 'POST', headers: await authHeaders(), body: JSON.stringify(payload),
  });
  return jsonOrThrow(res);
}
/** Customer's own tickets. */
export async function fetchMySupportTickets(userId: number): Promise<SupportTicket[]> {
  const res = await fetch(`${API_BASE}/support-tickets?userId=${userId}`,
    { cache: 'no-store', headers: await authHeaders() });
  return jsonOrThrow(res);
}

/* ───────────── Tiffin / daily-meal enrolment ─────────────
   Public funnel for the Meta ad campaign. Deliberately does NOT send auth
   headers: a visitor arriving from an ad has no account yet, and forcing a
   login before we even know what they want kills the conversion. */

export type TiffinDay = {
  day: 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
  enabled: boolean;
  address: string;
  landmark?: string;
  slot: string;
  /* Captured when the customer picks a Google Places suggestion. Absent when
     they typed a free-text address, so riders must still read the text. */
  lat?: number;
  lng?: number;
  placeId?: string;
};

export type TiffinLeadPayload = {
  name: string;
  phone: string;
  email?: string;
  area?: string;
  planKey?: string;
  planLabel?: string;
  planPrice?: number;
  schedule: TiffinDay[];
  notes?: string;
  source?: string;
};

export async function submitTiffinLead(
  payload: TiffinLeadPayload,
): Promise<{ id: number; status: string }> {
  const res = await fetch(`${API_BASE}/tiffin/leads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    // Surface Nest's validation message ("Enter a valid 10-digit ...") to the
    // form instead of a generic failure, so the user can actually fix it.
    const err = await res.json().catch(() => null);
    const msg = Array.isArray(err?.message) ? err.message[0] : err?.message;
    throw new Error(msg || 'Could not submit. Please try again.');
  }
  return res.json();
}
