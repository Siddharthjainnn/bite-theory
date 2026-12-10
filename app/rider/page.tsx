'use client';

/**
 * /rider — Delivery partner portal (mobile-first).
 * Login by registered mobile → see unclaimed "ready" orders → Accept
 * (atomic, first-come-first-served) → phone auto-pings GPS every 15s
 * while a delivery is active (this is what moves the customer's map)
 * → Navigate via Google Maps → Picked up → Delivered.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { C, money, API_BASE, ApiOrder } from '../lib/bite';
import RiderTripPanel, { type RiderTrip } from '../components/RiderTripPanel';
import RiderIncentives from '../components/RiderIncentives';
import RiderWallet from '../components/RiderWallet';
import BrandBadge, { brandIdOfName } from '../components/BrandBadge';
import { brandById } from '../lib/brands';
import { R, RIDER_CSS, Icon, Scooter, Stat, SectionHead, TabBar, type Tab } from './RiderUI';
import {
  askNotificationPermission, hasTracker, inRiderApp, nativeSend, openAppSettings,
  startNativeGps, startTracker, stopTracker, trackerStatus,
} from '../lib/riderNative';

/* Owner decision (cost control): 15s pings — the original cadence, reverted
   from 5s. Fewer requests; the customer map still glides the marker between
   pings, and the billable Directions API is hard-capped separately. */
const PING_MS = 15000;
const REFRESH_MS = 12000;
const LS_RIDER = 'bt_rider_v1';

/** approximate ROAD km between two points, one decimal: the straight line
 *  × the city's detour factor (1.4, same as the server) — riders drive roads */
function kmFrom(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371, rad = (d: number) => (d * Math.PI) / 180;
  const x = Math.sin(rad(b.lat - a.lat) / 2) ** 2
    + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(x)) * 1.4 * 10) / 10;
}
/* Google Play: riders must see and accept the location disclosure once,
   before the app asks Android for location. */
const LS_LOC_OK = 'bt_rider_loc_disclosure_v1';
/* App v1.0.3+ tracks for the whole shift, a wider use than v1's "during
   deliveries", so riders see (and accept) the new wording once. */
const LS_LOC_OK_DUTY = 'bt_rider_loc_disclosure_duty_v1';
const locKey = () => (hasTracker() ? LS_LOC_OK_DUTY : LS_LOC_OK);
function locDisclosureAccepted(): boolean {
  try { return localStorage.getItem(locKey()) === '1'; } catch { return false; }
}

interface Rider {
  id: number; name: string; mobile: string; vehicleNo?: string; isAvailable?: boolean;
}

interface RiderEarnings {
  /* amount includes incentive bonuses (Phase 2); bonus = that part */
  today: { amount: number; deliveries: number; bonus?: number };
  week: { amount: number; deliveries: number; bonus?: number };
  cashInHand: number; codCollected: number; codDeposited: number;
  cashCap?: number; cashCapReached?: boolean; cashHeadroom?: number;
  /* daily pay: unpaid pay is netted against cash; the limit applies to what is still owed */
  unpaidPay?: number; cashOwed?: number;
  history: { orderId: number; orderNumber?: string; baseFare: number;
    distancePay: number; tip: number; total: number; createdAt: string;
    batchBonus?: number; bonus?: number;
    orderValue?: number; walletUsed?: number; paymentMethod?: string; cashToCollect?: number }[];
}

/** Rider session token, minted by POST /delivery-partners/login. */
function riderToken(): string {
  try {
    const raw = localStorage.getItem(LS_RIDER);
    return raw ? (JSON.parse(raw)?.token || '') : '';
  } catch { return ''; }
}

async function api(path: string, init?: RequestInit) {
  const token = riderToken();
  const res = await fetch(`${API_BASE}${path}`, {
    cache: 'no-store',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      /* P0-1/P0-3: the backend now derives the rider id from THIS token, not
         from an id in the body or the URL. */
      ...(token ? { 'x-rider-token': token } : {}),
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    /* BUGFIX — riders were being kicked out mid-shift.
       Two problems with the old code:
       1) It wiped the session on ANY 401, including a server-side config
          problem (missing RIDER_JWT_SECRET) that re-logging-in can never fix —
          the rider just looped: log in, get kicked, log in, get kicked.
       2) It hid the backend's actual message.
       Now: only clear the stored session when the token is genuinely bad, and
       always surface the real reason. */
    const msg = Array.isArray(data?.message) ? data.message[0] : data?.message;
    const configProblem = /not configured|RIDER_JWT_SECRET/i.test(String(msg || ''));
    if (!configProblem) localStorage.removeItem(LS_RIDER);
    throw new Error(
      msg
        ? String(msg)
        : 'Your shift session expired. Please sign in again.',
    );
  }
  if (res.status === 503) {
    // server not configured for rider sessions — keep the session, show why
    const msg = Array.isArray(data?.message) ? data.message[0] : data?.message;
    throw new Error(String(msg || 'Rider service is temporarily unavailable.'));
  }
  if (!res.ok) throw new Error(Array.isArray(data?.message) ? data.message[0] : data?.message || 'Request failed');
  return data;
}

/** extra fields the rider endpoints add to an order */
type RO = ApiOrder & {
  cashToCollect?: number; customerName?: string | null; customerMobile?: string | null; tip?: number;
  brandId?: number | null; deliveredAt?: string | null; createdAt?: string;
};

type QrState = {
  orderId: number; qrId: string; imageUrl: string; amount: number; closeBy: string;
} | null;

export default function RiderPage() {
  const [rider, setRider] = useState<Rider | null>(null);
  const [qr, setQr] = useState<QrState>(null);
  const [qrPaid, setQrPaid] = useState(false);
  const [qrBusy, setQrBusy] = useState(false);
  /* #54/#63: OTP entry was a raw window.prompt() — ugly, easy to mistype, no
     feedback, and blocked by some in-app browsers. Replaced with a real modal. */
  const [otpFor, setOtpFor] = useState<number | null>(null);
  const [otpVal, setOtpVal] = useState('');
  const [mobile, setMobile] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  /* Bug #17: which order's customer-location map is open inline */
  const [mapFor, setMapFor] = useState<number | null>(null);

  /* Bug #103 — with the UPI QR overlay open, the phone's Back button popped
     the rider clean off /rider (landing on the customer/role screen). Opening
     the QR now pushes one history entry; Back consumes it and just CLOSES the
     overlay, keeping the rider on their dashboard. */
  const qrTrapRef = useRef(false);
  useEffect(() => {
    if (qr && !qrTrapRef.current) {
      qrTrapRef.current = true;
      window.history.pushState({ btQrOpen: true }, '');
    } else if (!qr && qrTrapRef.current) {
      qrTrapRef.current = false;
      if (window.history.state?.btQrOpen) window.history.back();
    }
  }, [qr]);
  useEffect(() => {
    const onPop = () => {
      if (qrTrapRef.current) {
        qrTrapRef.current = false;
        setQr(null); setQrPaid(false);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const [mine, setMine] = useState<ApiOrder[]>([]);
  /* Trips: the panel reloads with every poll; the order cards follow its drop order. */
  const [tripKey, setTripKey] = useState(0);
  const [stopSeq, setStopSeq] = useState<Record<number, number>>({});
  /* null until the trip panel has loaded (or on a backend without shifts) */
  const [shiftOnline, setShiftOnline] = useState<boolean | null>(null);
  const onTrip = useCallback((t: RiderTrip | null) => {
    const m: Record<number, number> = {};
    t?.trip?.stops.forEach((st) => { m[st.orderId] = st.seq; });
    setStopSeq(m);
    if (t) setShiftOnline(t.shiftStatus !== 'offline');
  }, []);
  const sortedMine = useMemo(
    () => [...mine].sort((a, b) => (stopSeq[a.id] ?? 99) - (stopSeq[b.id] ?? 99)),
    [mine, stopSeq],
  );
  const [completed, setCompleted] = useState<ApiOrder[]>([]); // #13/#16 delivered history
  const [gpsOn, setGpsOn] = useState(false);
  const [earnings, setEarnings] = useState<RiderEarnings | null>(null);
  const watchId = useRef<number | null>(null);
  const nativeStop = useRef<(() => void) | null>(null);
  const [gpsDenied, setGpsDenied] = useState(false);
  /* bumped when the rider comes back from Settings, to restart app GPS */
  const [gpsRetry, setGpsRetry] = useState(0);
  const [needDisclosure, setNeedDisclosure] = useState(false);
  const lastPing = useRef(0);
  const lastPos = useRef<{ lat: number; lng: number } | null>(null);
  /* same position as state, for what the screen shows (distances) */
  const [myPos, setMyPos] = useState<{ lat: number; lng: number } | null>(null);

  /* restore session */
  useEffect(() => {
    try {
      const raw = localStorage.getItem(LS_RIDER);
      if (raw) setRider(JSON.parse(raw));
    } catch { /* ignore */ }
  }, []);

  const refresh = useCallback(async (r: Rider) => {
    try {
      const [own, earn, done] = await Promise.all([
        api(`/orders?deliveryPartnerId=${r.id}&active=true`),
        api(`/delivery-partners/${r.id}/earnings`).catch(() => null),
        /* #13/#16: the rider's delivered orders (all their orders minus the
           active ones) so they have a real completed-deliveries history. */
        api(`/orders?deliveryPartnerId=${r.id}`).catch(() => []),
      ]);
      setMine(own);
      setTripKey((k) => k + 1);
      if (earn) setEarnings(earn);
      setCompleted(
        (Array.isArray(done) ? done : []).filter((o: ApiOrder) => o.status === 'delivered'),
      );
    } catch { /* transient */ }
  }, []);

  /* poll feeds */
  useEffect(() => {
    if (!rider) return;
    refresh(rider);
    const t = setInterval(() => refresh(rider), REFRESH_MS);
    return () => clearInterval(t);
  }, [rider, refresh]);

  /* GPS ping while any active delivery. Keyed on "is a delivery active", not
     on the order list itself: the list is refetched every 12s, and restarting
     the watch on every poll would restart the app's location service too. */
  const deliveryActive = useMemo(() => mine.some((o) =>
    ['assigned_to_delivery', 'out_for_delivery', 'arriving_soon'].includes(o.status)), [mine]);
  useEffect(() => {
    if (hasTracker()) return; // app v1.0.3+: the on-duty tracker below does this
    if (!rider || !deliveryActive) {
      if (watchId.current != null) {
        navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
      }
      setGpsOn(false);
      return;
    }
    if (watchId.current != null || nativeStop.current) return; // already watching

    /* Inside the Bites Theory Rider app: native GPS that keeps running with
       the screen locked or Google Maps open, pinged via native HTTP. */
    if (inRiderApp()) {
      if (!locDisclosureAccepted()) { setNeedDisclosure(true); return; }
      let cancelled = false;
      askNotificationPermission().finally(() => {
        if (cancelled) return;
        startNativeGps(
          (f) => {
            setGpsOn(true); setGpsDenied(false);
            lastPos.current = { lat: f.lat, lng: f.lng };
            const now = Date.now();
            if (now - lastPing.current < PING_MS) return; // throttle
            lastPing.current = now;
            nativeSend(
              `${API_BASE}/delivery-partners/${rider.id}/location`, 'PATCH',
              { 'x-rider-token': riderToken() }, { lat: f.lat, lng: f.lng },
            ).catch(() => { /* retry next ping */ });
          },
          () => { setGpsOn(false); setGpsDenied(true); },
        ).then((stop) => {
          if (cancelled) stop(); else nativeStop.current = stop;
        });
      });
      return () => {
        cancelled = true;
        nativeStop.current?.();
        nativeStop.current = null;
      };
    }

    if (!navigator.geolocation) return;
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsOn(true);
        lastPos.current = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setMyPos(lastPos.current);
        const now = Date.now();
        if (now - lastPing.current < PING_MS) return; // throttle
        lastPing.current = now;
        api(`/delivery-partners/${rider.id}/location`, {
          method: 'PATCH',
          body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        }).catch(() => { /* retry next ping */ });
      },
      () => setGpsOn(false),
      { enableHighAccuracy: true, maximumAge: 5000 }, // original settings restored (owner: cost control)
    );
    return () => {
      if (watchId.current != null) {
        navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
      }
    };
  }, [rider, deliveryActive, gpsRetry]);

  /* App v1.0.3+: on-duty tracking. Runs while the rider is online or still has
     a delivery, and keeps running after the app is swiped away (the phone's
     own service sends location and rings for new orders). It is stopped only
     by going offline with nothing to deliver, or logging out; leaving this
     screen never stops it. */
  const wantTracking = deliveryActive || shiftOnline === true;
  const shiftOver = !deliveryActive && shiftOnline === false;
  useEffect(() => {
    if (!rider || !hasTracker()) return;
    let cancelled = false;
    if (shiftOver) {
      void stopTracker().then(() => { if (!cancelled) setGpsOn(false); });
      return () => { cancelled = true; };
    }
    if (!wantTracking) return; // shift not known yet: leave a running tracker alone
    if (!locDisclosureAccepted()) {
      void Promise.resolve().then(() => { if (!cancelled) setNeedDisclosure(true); });
      return () => { cancelled = true; };
    }
    startTracker(`${API_BASE}/delivery-partners/${rider.id}/location`, riderToken(), PING_MS / 1000)
      .then(() => { if (!cancelled) setGpsDenied(false); })
      .catch(() => { if (!cancelled) { setGpsOn(false); setGpsDenied(true); } });
    return () => { cancelled = true; };
  }, [rider, wantTracking, shiftOver, gpsRetry]);

  /* App v1.0.3+: show the tracker's real state (GPS live / last position). */
  useEffect(() => {
    if (!rider || !hasTracker()) return;
    const read = () => {
      void trackerStatus().then((st) => {
        if (!st) return;
        setGpsOn(st.running && Date.now() - st.lastFixAt < 90_000);
        if (st.lat != null && st.lng != null) {
          lastPos.current = { lat: st.lat, lng: st.lng };
          setMyPos(lastPos.current);
        }
        if (!st.running && (st.lastError === 'START_REFUSED' || st.lastError === 'SESSION_EXPIRED')) {
          setGpsRetry((n) => n + 1); // the app is open now, so starting again is allowed
        }
      });
    };
    read();
    const t = setInterval(read, 10_000);
    return () => clearInterval(t);
  }, [rider]);

  /* App: back from Settings after allowing location → start GPS again. */
  useEffect(() => {
    if (!gpsDenied) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') setGpsRetry((n) => n + 1);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [gpsDenied]);

  /* screens */
  const [tab, setTab] = useState<Tab>('home');
  const [orderTab, setOrderTab] = useState<'active' | 'done'>('active');
  const [orderQuery, setOrderQuery] = useState('');
  const [greeting, setGreeting] = useState('Hello');
  useEffect(() => {
    const h = new Date().getHours();
    const t = setTimeout(() => setGreeting(h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'), 0);
    return () => clearTimeout(t);
  }, []);

  async function login() {
    setErr(''); setBusy(true);
    try {
      const r = await api('/delivery-partners/login', {
        method: 'POST', body: JSON.stringify({ mobile, code }),
      });
      setRider(r);
      localStorage.setItem(LS_RIDER, JSON.stringify(r));
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  function logout() {
    void stopTracker();
    localStorage.removeItem(LS_RIDER);
    setRider(null); setMine([]);
  }
  /* ── Doorstep UPI QR ───────────────────────────────────────────────────
     Rider taps "Pay online". We mint a fixed-amount, single-use QR server-side
     and poll until the money lands. The rider never handles cash, so their
     cash-in-hand never moves. */
  async function showQr(id: number) {
    setQrBusy(true); setErr(''); setQrPaid(false);
    try {
      const r = await api(`/orders/${id}/collect/qr`, { method: 'POST' });
      setQr({ orderId: id, qrId: r.qrId, imageUrl: r.imageUrl, amount: r.amount, closeBy: r.closeBy });
    } catch (e: any) { setErr(e.message); } finally { setQrBusy(false); }
  }

  async function cancelQr() {
    if (!qr) return;
    setQrBusy(true);
    try { await api(`/orders/${qr.orderId}/collect/cancel`, { method: 'POST' }); }
    catch { /* closing is best-effort */ }
    finally { setQr(null); setQrPaid(false); setQrBusy(false); }
  }

  /* Poll while the QR is on screen. The backend also asks Razorpay directly if
     the webhook is slow — a rider can't stand at a door waiting on our queue. */
  useEffect(() => {
    if (!qr || qrPaid) return;
    const t = setInterval(async () => {
      try {
        const s = await api(`/orders/${qr.orderId}/collect/status`);
        if (s?.paid) { setQrPaid(true); clearInterval(t); }
      } catch { /* keep polling */ }
    }, 3000);
    return () => clearInterval(t);
  }, [qr, qrPaid]);

  async function setStatus(id: number, status: string, note?: string) {
    if (!rider) return;
    /* P0-1: identity now travels in the signed x-rider-token header (see api()).
       deliveryPartnerId is NOT a credential — it's a sequential id the customer
       can already see on their tracking page. */
    const body: Record<string, unknown> = { status, note };
    if (status === 'delivered') {
      /* #54/#63: open the OTP modal; the actual call happens in submitOtp(). */
      setErr(''); setOtpVal(''); setOtpFor(id);
      return;
    }
    setBusy(true); setErr('');
    try {
      await api(`/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify(body) });
      /* #63: as soon as delivery succeeds, drop the order from the active list
         so the "Mark delivered" button can't be clicked again (and re-prompt
         OTP) in the moment before refresh completes. */
      if (status === 'delivered') {
        setMine((list) => list.filter((o) => o.id !== id));
      }
      await refresh(rider);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  /* #54/#63: deliver with a properly-entered OTP (4 digits, validated,
     with inline errors instead of a native prompt). */
  /* ── New order: Accept / Reject ─────────────────────────────────────────
     Every order the kitchen assigns waits for the rider's answer. App v1.0.3+
     rings a native alarm even when closed; here, with the app open, a popup
     that can't be dismissed asks for the answer (with a ring on older apps). */
  const [answerBusy, setAnswerBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const awaiting = useMemo(() => mine.find((o) =>
    'riderAcceptedAt' in o && o.riderAcceptedAt == null
    && !['out_for_delivery', 'arriving_soon', 'delivered', 'cancelled'].includes(o.status)), [mine]);

  /* ── Ring offers (Zomato style): the kitchen accepted an order and it is
     offered to riders; the first to tap Accept gets it. Polled every 5 s
     while the rider is online. */
  type Offer = {
    orderId: number; orderNumber: string; wave: number; address: string | null;
    distanceKm: number | null; cashToCollect: number; pay: number; items: number; readyInMin: number;
    addon?: boolean; extraKm?: number | null;
    bonuses?: { label: string; amount: number }[];
    pickup?: { name: string; address: string | null; lat: number | null; lng: number | null } | null;
    /** a partner kitchen's parcel (collected there, not at our kitchen) */
    partner?: boolean;
    /** multi-brand: which brand's bag (same kitchen) */
    brand?: string | null;
  };
  const [offers, setOffers] = useState<Offer[]>([]);
  const [offerMsg, setOfferMsg] = useState('');
  useEffect(() => {
    if (!rider || shiftOnline === false) {
      void Promise.resolve().then(() => setOffers([]));
      return;
    }
    let alive = true;
    const load = () => {
      api('/delivery/riders/me/offers')
        .then((d) => { if (alive) setOffers(Array.isArray(d) ? d as Offer[] : []); })
        .catch(() => { /* older backend without offers, or offline */ });
    };
    load();
    const t = setInterval(load, 5000);
    return () => { alive = false; clearInterval(t); };
  }, [rider, shiftOnline]);
  const offer = awaiting ? undefined : offers[0];

  async function answerOffer(orderId: number, accept: boolean) {
    if (!rider) return;
    setAnswerBusy(true); setOfferMsg('');
    try {
      await api(`/delivery/offers/${orderId}/${accept ? 'accept' : 'decline'}`, { method: 'POST', body: '{}' });
      setOffers((l) => l.filter((x) => x.orderId !== orderId));
      if (accept) await refresh(rider);
    } catch (e: unknown) {
      setOffers((l) => l.filter((x) => x.orderId !== orderId));
      setOfferMsg(e instanceof Error ? e.message : 'This order is no longer available.');
    } finally { setAnswerBusy(false); }
  }

  useEffect(() => {
    if ((!awaiting && !offer) || hasTracker()) return; // v1.0.3+ rings natively
    /* Our order-alert tone on loop (same sound as the app's alarm). If the
       browser blocks it before the rider has tapped the page once, fall back
       to the old beep, which retries every 1.5 s. */
    const tone = new Audio('/sounds/order-alarm.mp3');
    tone.loop = true;
    tone.volume = 1;
    let toneOk = false;
    tone.play().then(() => { toneOk = true; }).catch(() => { /* blocked until a tap */ });
    let ctx: AudioContext | null = null;
    const beep = () => {
      navigator.vibrate?.([400, 200, 400]);
      if (toneOk) return;
      tone.play().then(() => { toneOk = true; }).catch(() => {
        try {
          ctx = ctx || new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
          void ctx.resume();
          [0, 0.35].forEach((at) => {
            const o = ctx!.createOscillator(); const g = ctx!.createGain();
            o.type = 'square'; o.frequency.value = 880;
            g.gain.setValueAtTime(0.25, ctx!.currentTime + at);
            g.gain.exponentialRampToValueAtTime(0.001, ctx!.currentTime + at + 0.3);
            o.connect(g); g.connect(ctx!.destination);
            o.start(ctx!.currentTime + at); o.stop(ctx!.currentTime + at + 0.3);
          });
        } catch { /* audio blocked until the rider taps once */ }
      });
    };
    beep();
    const t = setInterval(beep, 1500);
    return () => {
      clearInterval(t);
      tone.pause();
      tone.src = '';
      void (ctx as AudioContext | null)?.close().catch(() => {});
    };
  }, [awaiting, offer?.orderId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function answer(orderId: number, accept: boolean, reason?: string) {
    if (!rider) return;
    setAnswerBusy(true); setErr('');
    try {
      await api(`/orders/${orderId}/rider/${accept ? 'accept' : 'reject'}`, {
        method: 'POST', body: JSON.stringify(accept ? {} : { reason: reason || '' }),
      });
      setRejecting(false);
      await refresh(rider);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Could not send your answer');
    } finally { setAnswerBusy(false); }
  }

  async function submitOtp() {
    if (!rider || otpFor == null) return;
    const otp = otpVal.trim();
    if (!/^\d{4}$/.test(otp)) { setErr('Enter the 4-digit OTP from the customer.'); return; }
    const body: Record<string, unknown> = { status: 'delivered', otp };
    if (lastPos.current) {
      body.riderLat = lastPos.current.lat;
      body.riderLng = lastPos.current.lng;
    }
    setBusy(true); setErr('');
    try {
      await api(`/orders/${otpFor}/status`, { method: 'PATCH', body: JSON.stringify(body) });
      const doneId = otpFor;
      setOtpFor(null); setOtpVal('');
      setMine((list) => list.filter((o) => o.id !== doneId));
      await refresh(rider);
    } catch (e: any) {
      setErr(e.message || 'Wrong OTP — please check with the customer.');
    } finally { setBusy(false); }
  }

  const btn = (bg: string, color = '#fff'): React.CSSProperties => ({
    background: bg, color, border: 'none', borderRadius: 14, padding: '13px 16px',
    fontWeight: 600, fontSize: 14, cursor: 'pointer', width: '100%', fontFamily: 'inherit',
  });

  /* the cash hand-in box lives on the Earnings tab */
  const goHandIn = () => {
    setTab('earnings');
    setTimeout(() => document.getElementById('wallet')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };

  /* ── shift (online / offline) from the page's own switch ── */
  const [shiftBusy, setShiftBusy] = useState(false);
  async function toggleShift() {
    if (shiftOnline === null) return;
    setShiftBusy(true); setErr('');
    try {
      await api('/delivery/riders/me/shift', {
        method: 'PATCH', body: JSON.stringify({ status: shiftOnline ? 'offline' : 'online' }),
      });
      setShiftOnline(!shiftOnline);
      setTripKey((k) => k + 1);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Could not change your status');
    } finally { setShiftBusy(false); }
  }

  const fonts = (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" />
      <style>{RIDER_CSS}</style>
    </>
  );

  /* ── login screen ── */
  if (!rider) {
    return (
      <div className="rp" style={{ paddingBottom: 40 }}>
        {fonts}
        <div className="rp-login-hero">
          <Scooter size={150} />
          <h1>Bites Theory Rider</h1>
          <p>Deliver happiness, one bite at a time</p>
        </div>
        <form className="rp-card" style={{ margin: '-40px 16px 0', position: 'relative' }}
          onSubmit={(e) => { e.preventDefault(); if (!busy && mobile.trim().length >= 10) void login(); }}>
          <div style={{ fontSize: 18, fontWeight: 700 }}>Sign in</div>
          <div style={{ fontSize: 13, color: R.muted, marginTop: 2 }}>Use the mobile number the kitchen registered for you.</div>
          <label className="rp-field">
            <span>Mobile number</span>
            <input inputMode="tel" autoComplete="tel" placeholder="10-digit mobile" value={mobile} onChange={(e) => setMobile(e.target.value)} />
          </label>
          <label className="rp-field">
            <span>Access code</span>
            <input type="password" autoComplete="current-password" placeholder="Code from the kitchen" value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <button type="submit" className="rp-btn pri" style={{ width: '100%', marginTop: 18, minHeight: 54, fontSize: 15.5 }}
            disabled={busy || mobile.trim().length < 10}>
            {busy ? 'Checking…' : 'Sign in'}
          </button>
          {err && <div className="rp-alert err" style={{ margin: '12px 0 0' }}>{err}</div>}
        </form>
        <div style={{ textAlign: 'center', fontSize: 12.5, marginTop: 18 }}>
          <a href="/rider/privacy" style={{ color: R.muted }}>Privacy policy</a>
          <span style={{ color: R.muted }}> · </span>
          <a href="/rider/terms" style={{ color: R.muted }}>Terms of use</a>
        </div>
      </div>
    );
  }

  /* ── signed in ── */
  const firstName = (rider.name || 'Rider').trim().split(/\s+/)[0];
  const initial = (rider.name || 'R').trim()[0]?.toUpperCase() || 'R';
  const todayAmt = earnings ? Number(earnings.today.amount) : 0;
  const todayCount = earnings ? earnings.today.deliveries : 0;
  const cap = Number(earnings?.cashCap ?? 0);
  const owes = earnings ? Number(earnings.cashOwed ?? earnings.cashInHand) : 0;
  const cashBlocked = !!earnings?.cashCapReached;
  const cashNear = cap > 0 && !cashBlocked && owes >= cap * 0.7;
  const doneSorted = [...completed].sort((a, b) =>
    new Date(String((b as RO).deliveredAt || (b as RO).placedAt || (b as RO).createdAt)).getTime() - new Date(String((a as RO).deliveredAt || (a as RO).placedAt || (a as RO).createdAt)).getTime());
  const when = (iso?: string | null) => iso
    ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
  const q = orderQuery.trim().toLowerCase();
  const match = (o: ApiOrder) => !q || [o.orderNumber, o.deliveryAddress, (o as RO).customerName]
    .some((v) => String(v || '').toLowerCase().includes(q));

  const cashCard = earnings && (
    <div className="rp-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span className="rp-li-ic" style={{ background: cashBlocked ? R.redSoft : R.amberSoft, color: cashBlocked ? R.red : R.amber }}>{Icon.cash()}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, color: R.muted }}>Cash in hand</div>
          <div style={{ fontSize: 20, fontWeight: 700, color: cashBlocked ? R.red : R.ink }}>
            {money(earnings.cashInHand)}
            {cap > 0 && <span style={{ fontSize: 13, fontWeight: 500, color: R.muted }}> / {money(cap)} limit</span>}
          </div>
        </div>
        {earnings.cashInHand > 0 && (
          <button type="button" className="rp-btn ghost-g" style={{ minHeight: 40 }} onClick={goHandIn}>Hand in</button>
        )}
      </div>
      {cap > 0 && (
        <div className="rp-cashbar"><i style={{ width: `${Math.min(100, (owes / cap) * 100)}%`, background: cashBlocked ? R.red : cashNear ? R.orange : R.green }} /></div>
      )}
      <div style={{ fontSize: 12.5, color: cashBlocked ? R.red : cashNear ? '#9A4D00' : R.muted, fontWeight: cashBlocked ? 600 : 400, marginTop: cap > 0 ? 0 : 10 }}>
        {cashBlocked
          ? 'Cash limit reached: no new cash orders until you hand in cash. Prepaid orders still come.'
          : cashNear
            ? `${money(Number(earnings.cashHeadroom ?? 0))} left before cash orders pause.`
            : `Collected ${money(earnings.codCollected)} · handed in ${money(earnings.codDeposited)}`}
        {earnings.cashOwed != null && Number(earnings.unpaidPay) > 0 && (
          <> · your unpaid pay {money(Number(earnings.unpaidPay))} is set against it, so you owe <b>{money(owes)}</b></>
        )}
      </div>
    </div>
  );

  const activeCard = (o: ApiOrder) => {
    const cash = Number((o as RO).cashToCollect ?? 0);
    return (
      <article key={o.id} className="rp-oc" data-k="active">
        <div className="rp-oc-h">
          <span className="rp-oc-n">Order <b>{o.orderNumber}</b> <BrandBadge brandId={(o as RO).brandId} onlyOther /></span>
          {cash > 0 ? <span className="rp-pill cash">COLLECT {money(cash)}</span> : <span className="rp-pill paid">PAID · NOTHING TO COLLECT</span>}
        </div>
        <div className="rp-oc-b">
          <span className="rp-li-ic">{Icon.bag()}</span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="rp-oc-t">{(o as RO).customerName || 'Customer'}</div>
            <div className="rp-oc-s">{Icon.pin(15)}<span>{o.deliveryAddress || 'Address on order'}</span></div>
            {Number((o as RO).tip) > 0 && (
              <div className="rp-oc-s" style={{ color: R.greenDeep, fontWeight: 600 }}>💚 {money(Number((o as RO).tip))} tip for you</div>
            )}
          </div>
        </div>
        {o.deliveryLat != null && mapFor === o.id && (
          <div style={{ borderRadius: 16, overflow: 'hidden', border: `1px solid ${R.line}`, marginTop: 12 }}>
            <iframe title={`Customer location for ${o.orderNumber}`}
              src={`https://maps.google.com/maps?q=${o.deliveryLat},${o.deliveryLng}&z=16&output=embed`}
              style={{ width: '100%', height: 220, border: 0, display: 'block' }} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
          </div>
        )}
        <div className={(o as RO).customerMobile && o.deliveryLat != null ? 'rp-acts2' : 'rp-acts'}>
          {(o as RO).customerMobile && (
            <a className="rp-btn ghost" href={`tel:${(o as RO).customerMobile}`}>{Icon.phone(18)} Call</a>
          )}
          {o.deliveryLat != null && (
            <a className="rp-btn dark" href={`https://www.google.com/maps/dir/?api=1&destination=${o.deliveryLat},${o.deliveryLng}`} target="_blank" rel="noreferrer">{Icon.nav(18)} Navigate</a>
          )}
        </div>
        <div className="rp-acts">
          {o.deliveryLat != null && (
            <button type="button" className="rp-btn ghost-g" onClick={() => setMapFor((cur) => (cur === o.id ? null : o.id))}>
              {Icon.pin(18)} {mapFor === o.id ? 'Hide map' : 'See drop pin on map'}
            </button>
          )}
          {o.status === 'assigned_to_delivery' && (
            <button type="button" className="rp-btn orange" disabled={busy} onClick={() => setStatus(o.id, 'out_for_delivery', 'Rider picked up the order')}>
              {Icon.bag(18)} Picked up — start delivery
            </button>
          )}
          {o.status === 'out_for_delivery' && (
            <button type="button" className="rp-btn purple" disabled={busy} onClick={() => setStatus(o.id, 'arriving_soon', 'Rider arriving soon')}>
              {Icon.pin(18)} Arriving soon
            </button>
          )}
          {(o.status === 'out_for_delivery' || o.status === 'arriving_soon') && cash > 0 && (
            <button type="button" className="rp-btn blue" disabled={busy || qrBusy} onClick={() => showQr(o.id)}>Customer pays by UPI QR</button>
          )}
          {(o.status === 'out_for_delivery' || o.status === 'arriving_soon') && (
            <button type="button" className="rp-btn pri" disabled={busy} onClick={() => setStatus(o.id, 'delivered', 'Delivered to customer')}>
              {Icon.check(18)} Mark delivered
            </button>
          )}
        </div>
      </article>
    );
  };

  const doneCard = (o: ApiOrder) => (
    <article key={o.id} className="rp-oc">
      <div className="rp-oc-h">
        <span className="rp-oc-n">Order <b>{o.orderNumber}</b></span>
        <span className="rp-pill done">{Icon.check(13)} COMPLETED</span>
      </div>
      <div className="rp-oc-b">
        <span className="rp-li-ic">{Icon.bag()}</span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="rp-oc-t">{brandById((o as RO).brandId).name}</div>
          <div className="rp-oc-s">{Icon.pin(15)}<span>{o.deliveryAddress || 'Address on order'}</span></div>
          <div className="rp-oc-s">{when((o as RO).deliveredAt || (o as RO).placedAt || (o as RO).createdAt)} · order {money(Number(o.total))}</div>
        </div>
      </div>
    </article>
  );

  return (
    <div className="rp">
      {fonts}

      {/* ════════ HOME ════════ */}
      {tab === 'home' && (
        <>
          <header className="rp-top">
            <span className="rp-ava">{initial}</span>
            <div style={{ minWidth: 0 }}>
              <div className="rp-hi">{greeting},</div>
              <div className="rp-name">{rider.name}</div>
              <div className="rp-role">Rider · Bites Theory</div>
            </div>
            <span className="rp-gps" data-on={gpsOn ? '1' : '0'}><i /> GPS {gpsOn ? 'live' : 'idle'}</span>
          </header>

          <div className="rp-pad">
            {shiftOnline !== null && (
              <section className="rp-card rp-duty" data-on={shiftOnline ? '1' : '0'}>
                <span className="rp-duty-ic">{Icon.signal(24)}</span>
                <div style={{ minWidth: 0 }}>
                  <b>{shiftOnline ? 'You are online' : 'You are offline'}</b>
                  <span>{shiftOnline ? 'New orders will ring on this phone.' : 'Go online to get orders.'}</span>
                </div>
                <button type="button" role="switch" aria-checked={shiftOnline} aria-label="Online for orders"
                  className="rp-switch" disabled={shiftBusy} onClick={toggleShift}>
                  {shiftOnline ? 'ONLINE' : 'OFFLINE'}
                </button>
              </section>
            )}
          </div>

          {err && <div className="rp-alert err">{err}</div>}
          {gpsDenied && (deliveryActive || (hasTracker() && shiftOnline === true)) && (
            <div className="rp-alert warn">
              <b>Location is off.</b> The customer can&apos;t see you on the map. Turn on Location (GPS) and allow it for Bites Theory Rider, then come back.
              <button type="button" className="rp-btn pri" style={{ width: '100%', marginTop: 10 }} onClick={openAppSettings}>Open settings</button>
            </div>
          )}

          {/* the current trip comes first: it is what the rider is doing now */}
          <div className="rp-pad rp-mt">
            <RiderTripPanel api={api} onChanged={onTrip} refreshKey={tripKey} pos={myPos} hideShift
              onDeliver={(id) => { void setStatus(id, 'delivered'); }}
              onQr={(id) => { void showQr(id); }} />
          </div>

          <div className="rp-pad rp-mt">
            <section className="rp-hero" aria-label="Today">
              <div className="rp-hero-k"><span>{Icon.rupee(20)}</span> Today&apos;s earnings</div>
              <div className="rp-hero-v">{money(todayAmt)}</div>
              <div className="rp-hero-s">
                <span>{Icon.check(15)} {todayCount} deliver{todayCount === 1 ? 'y' : 'ies'}</span>
                {Number(earnings?.today.bonus) > 0 && <span>{Icon.gift(15)} {money(Number(earnings?.today.bonus))} bonus</span>}
              </div>
              <div className="rp-hero-art"><Scooter size={128} /></div>
            </section>

            <div className="rp-stats">
              <Stat icon={Icon.bag(20)} tint={R.greenDeep} bg={R.greenSoft} label="Active" value={mine.length} sub="on you now" />
              <Stat icon={Icon.wallet(20)} tint={R.blue} bg={R.blueSoft} label="This week" value={money(Number(earnings?.week.amount ?? 0))}
                sub={`${earnings?.week.deliveries ?? 0} deliveries`} />
              <Stat icon={Icon.cash(20)} tint={cashBlocked ? R.red : R.amber} bg={cashBlocked ? R.redSoft : R.amberSoft} label="Cash in hand"
                value={money(Number(earnings?.cashInHand ?? 0))} sub={cap > 0 ? `limit ${money(cap)}` : 'to hand in'} />
            </div>
          </div>

          {/* targets, peak bonuses, rain pay */}
          <div className="rp-mt"><RiderIncentives api={api} refreshKey={tripKey} /></div>

          {mine.length > 0 && (
            <>
              <SectionHead title={`My deliveries (${mine.length})`} action={<button type="button" className="rp-link" onClick={() => setTab('orders')}>Open {Icon.chevron(16)}</button>} />
              {sortedMine.slice(0, 2).map(activeCard)}
            </>
          )}
          {mine.length === 0 && shiftOnline !== false && (
            <div className="rp-empty">
              <Scooter size={110} />
              <b>Waiting for your next order</b>
              <span>Keep the app open. New orders ring here, and the kitchen can also assign one to you.</span>
            </div>
          )}

          <SectionHead title="Quick access" />
          <div className="rp-quick">
            <button type="button" className="rp-qt" onClick={() => setTab('earnings')}>
              <span style={{ background: R.greenSoft, color: R.greenDeep }}>{Icon.wallet(22)}</span><b>Earnings</b><small>pay &amp; history</small>
            </button>
            <button type="button" className="rp-qt" onClick={goHandIn}>
              <span style={{ background: R.amberSoft, color: R.amber }}>{Icon.cash(22)}</span><b>Hand in cash</b><small>UPI or counter</small>
            </button>
            <button type="button" className="rp-qt" onClick={() => setTab('orders')}>
              <span style={{ background: R.purpleSoft, color: R.purple }}>{Icon.orders(22)}</span><b>Orders</b><small>active &amp; done</small>
            </button>
          </div>

          <SectionHead title="Recent activity" action={doneSorted.length > 0 ? <button type="button" className="rp-link" onClick={() => { setOrderTab('done'); setTab('orders'); }}>View all</button> : undefined} />
          {doneSorted.length === 0 ? (
            <div className="rp-empty" style={{ marginTop: 0 }}><b>No deliveries yet</b><span>Your completed deliveries will show here.</span></div>
          ) : (
            <div className="rp-list">
              {doneSorted.slice(0, 3).map((o) => (
                <div key={o.id} className="rp-li">
                  <span className="rp-li-ic">{Icon.bag()}</span>
                  <div className="rp-li-b">
                    <div className="rp-li-t">Order {o.orderNumber}</div>
                    <div className="rp-li-s">{when((o as RO).deliveredAt || (o as RO).placedAt || (o as RO).createdAt)}</div>
                  </div>
                  <span style={{ color: R.green }}>{Icon.check(22)}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* ════════ ORDERS ════════ */}
      {tab === 'orders' && (
        <>
          <header className="rp-ph">
            <div style={{ flex: 1 }}>
              <h1>Orders</h1>
              <p>Manage and track your deliveries</p>
            </div>
            <button type="button" className="rp-round" aria-label="Refresh" onClick={() => { void refresh(rider); }}>{Icon.refresh(20)}</button>
          </header>
          <div className="rp-seg" role="tablist">
            <button type="button" role="tab" aria-selected={orderTab === 'active'} className={orderTab === 'active' ? 'on' : ''} onClick={() => setOrderTab('active')}>
              Active <em>{mine.length}</em>
            </button>
            <button type="button" role="tab" aria-selected={orderTab === 'done'} className={orderTab === 'done' ? 'on' : ''} onClick={() => setOrderTab('done')}>
              Completed <em>{completed.length}</em>
            </button>
          </div>
          <label className="rp-search">
            {Icon.search(20)}
            <input type="search" aria-label="Search orders" placeholder="Search order number or address" value={orderQuery} onChange={(e) => setOrderQuery(e.target.value)} />
          </label>
          {err && <div className="rp-alert err">{err}</div>}
          {orderTab === 'active' ? (
            sortedMine.filter(match).length ? sortedMine.filter(match).map(activeCard) : (
              <div className="rp-empty"><b>{q ? 'No match' : 'No active deliveries'}</b><span>{q ? 'Try another order number.' : 'Orders you accept will appear here.'}</span></div>
            )
          ) : (
            doneSorted.filter(match).length ? doneSorted.filter(match).map(doneCard) : (
              <div className="rp-empty"><b>{q ? 'No match' : 'No completed deliveries yet'}</b><span>{q ? 'Try another order number.' : 'Delivered orders will show here.'}</span></div>
            )
          )}
        </>
      )}

      {/* ════════ EARNINGS ════════ */}
      {tab === 'earnings' && (
        <>
          <header className="rp-ph">
            <div style={{ flex: 1 }}>
              <h1>Earnings</h1>
              <p>Your pay, bonuses and cash</p>
            </div>
          </header>
          <div className="rp-pad">
            <section className="rp-hero" aria-label="This week">
              <div className="rp-hero-k"><span>{Icon.wallet(20)}</span> This week</div>
              <div className="rp-hero-v">{money(Number(earnings?.week.amount ?? 0))}</div>
              <div className="rp-hero-s">
                <span>{earnings?.week.deliveries ?? 0} deliveries</span>
                {Number(earnings?.week.bonus) > 0 && <span>incl. {money(Number(earnings?.week.bonus))} bonus</span>}
                <span>Today {money(todayAmt)}</span>
              </div>
            </section>
            <div className="rp-mt">{cashCard}</div>
          </div>
          <div className="rp-mt"><RiderWallet api={api} refreshKey={tripKey} riderName={rider.name} riderMobile={rider.mobile} /></div>
          <SectionHead title="Pay per delivery" />
          {!earnings || earnings.history.length === 0 ? (
            <div className="rp-empty" style={{ marginTop: 0 }}><b>No completed deliveries yet</b><span>Each delivery&apos;s pay will be listed here.</span></div>
          ) : (
            <div className="rp-list">
              {earnings.history.map((h) => (
                <div key={h.orderId} className="rp-li" style={{ alignItems: 'flex-start' }}>
                  <span className="rp-li-ic" style={{ background: R.greenSoft, color: R.greenDeep }}>{Icon.rupee(20)}</span>
                  <div className="rp-li-b">
                    <div className="rp-li-t">{h.orderNumber || `#${h.orderId}`}</div>
                    <div className="rp-li-s" style={{ whiteSpace: 'normal' }}>
                      {when(h.createdAt)}
                      {h.orderValue != null && ` · order ${money(Number(h.orderValue))}`}
                      {h.paymentMethod && ` · ${h.paymentMethod === 'cod' ? 'COD' : 'Online'}`}
                      {h.paymentMethod === 'cod' && Number(h.cashToCollect) > 0 && ` · collected ${money(Number(h.cashToCollect))}`}
                    </div>
                    <div className="rp-li-s" style={{ whiteSpace: 'normal' }}>
                      Fare {money(Number(h.baseFare))}
                      {Number(h.distancePay) > 0 && ` + distance ${money(Number(h.distancePay))}`}
                      {Number(h.batchBonus) > 0 && ` + batch ${money(Number(h.batchBonus))}`}
                      {Number(h.tip) > 0 && ` + tip ${money(Number(h.tip))}`}
                      {Number(h.bonus) > 0 && ` + bonus ${money(Number(h.bonus))}`}
                    </div>
                  </div>
                  <div className="rp-li-r">{money(Number(h.total) + Number(h.bonus || 0))}</div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* ════════ PROFILE ════════ */}
      {tab === 'profile' && (
        <>
          <section className="rp-prof">
            <div className="rp-prof-row">
              <span className="rp-ava">{initial}</span>
              <div style={{ minWidth: 0 }}>
                <h1>{rider.name}</h1>
                <p>{Icon.phone(15)} +91 {rider.mobile}</p>
                <span className="rp-prof-pill" data-on={shiftOnline ? '1' : '0'}>
                  <i /> {shiftOnline ? 'Online · accepting orders' : shiftOnline === false ? 'Offline' : 'Signed in'}
                </span>
              </div>
            </div>
          </section>
          <div className="rp-pad" style={{ marginTop: -18, position: 'relative' }}>
            <div className="rp-card">
              <div className="rp-kv">
                <div><small>Rider ID</small><b>BT-{String(rider.id).padStart(4, '0')}</b></div>
                <div><small>Vehicle</small><b>{rider.vehicleNo || '—'}</b></div>
              </div>
            </div>
            <div className="rp-stats">
              <Stat icon={Icon.check(20)} tint={R.greenDeep} bg={R.greenSoft} label="Delivered" value={completed.length} sub="all time" />
              <Stat icon={Icon.bag(20)} tint={R.blue} bg={R.blueSoft} label="This week" value={earnings?.week.deliveries ?? 0} sub="deliveries" />
              <Stat icon={Icon.signal(20)} tint={gpsOn ? R.greenDeep : R.muted} bg={gpsOn ? R.greenSoft : '#F1F3EF'} label="GPS" value={gpsOn ? 'Live' : 'Idle'} sub={gpsOn ? 'sharing' : 'not sharing'} />
            </div>
            <div className="rp-card rp-mt">
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <span className="rp-row-ic">{Icon.scooter(22)}</span>
                <div style={{ flex: 1 }}>
                  <b style={{ fontSize: 16 }}>Keep going, {firstName}!</b>
                  <div style={{ fontSize: 13, color: R.muted }}>Your hard work keeps every order moving.</div>
                </div>
              </div>
            </div>
          </div>
          <SectionHead title="Support & settings" />
          <div className="rp-card" style={{ margin: '0 16px' }}>
            {hasTracker() || inRiderApp() ? (
              <button type="button" className="rp-row" style={{ width: '100%', background: 'none', border: 0, borderTop: 0, cursor: 'pointer', textAlign: 'left' }} onClick={openAppSettings}>
                <span className="rp-row-ic">{Icon.pin(22)}</span>
                <span><b>Location permission</b><small>{gpsDenied ? 'Off: tap to turn it on' : 'Allowed for deliveries'}</small></span>
                <span className="rp-chev">{Icon.chevron(18)}</span>
              </button>
            ) : null}
            <a className="rp-row" href="/rider/privacy">
              <span className="rp-row-ic">{Icon.shield(22)}</span>
              <span><b>Privacy policy</b><small>How your location is used</small></span>
              <span className="rp-chev">{Icon.chevron(18)}</span>
            </a>
            <a className="rp-row" href="/rider/terms">
              <span className="rp-row-ic">{Icon.doc(22)}</span>
              <span><b>Terms of use</b><small>Rules for delivery partners</small></span>
              <span className="rp-chev">{Icon.chevron(18)}</span>
            </a>
          </div>
          <div className="rp-pad rp-mt">
            <button type="button" className="rp-btn danger" style={{ width: '100%', minHeight: 56 }} onClick={logout}>
              {Icon.logout(20)} Log out
            </button>
          </div>
        </>
      )}

      <TabBar tab={tab} onTab={(t) => { setTab(t); window.scrollTo({ top: 0 }); }} active={mine.length} />

      {/* ── Doorstep UPI QR ── */}
      {qr && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,.75)', zIndex: 9999,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
        }}>
          <div style={{
            background: '#fff', borderRadius: 20, padding: 20, width: '100%',
            maxWidth: 360, textAlign: 'center',
            /* the Razorpay poster is tall — keep the sheet scrollable on small
               phones so the Cancel button is always reachable */
            maxHeight: '92vh', overflowY: 'auto',
          }}>
            {qrPaid ? (
              <>
                <div style={{ fontSize: 56 }}>✅</div>
                <h3 style={{ margin: '10px 0 4px', color: C.greenDeep }}>Payment received</h3>
                <p style={{ color: C.muted, fontSize: 14, margin: '0 0 18px' }}>
                  ₹{qr.amount} paid online. <b>Do not collect cash.</b>
                </p>
                <button
                  style={{ ...btn(C.green), width: '100%' }}
                  disabled={busy}
                  onClick={async () => {
                    const id = qr.orderId;
                    setQr(null); setQrPaid(false);
                    await setStatus(id, 'delivered', 'Delivered — paid by UPI QR');
                  }}>
                  ✅ Mark delivered
                </button>
              </>
            ) : (
              <>
                <h3 style={{ margin: '0 0 2px', color: C.ink }}>Scan to pay</h3>
                <div style={{ fontSize: 30, fontWeight: 800, color: C.ink, margin: '2px 0 10px' }}>
                  ₹{qr.amount}
                </div>
                {/* BUGFIX — the QR rendered tiny. Razorpay returns a TALL PORTRAIT
                   poster (branding + code + app logos), but this forced it into a
                   220x220 square with objectFit:contain, so the whole poster was
                   letterboxed and the actual scannable code shrank to ~90px —
                   hard to scan in poor light. Let it keep its natural aspect
                   ratio and fill the sheet width instead. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qr.imageUrl}
                  alt="UPI QR code"
                  style={{
                    width: '100%',
                    maxWidth: 280,
                    height: 'auto',
                    display: 'block',
                    margin: '0 auto',
                    borderRadius: 12,
                    background: '#fff',
                  }}
                />
                <p style={{ color: C.muted, fontSize: 13, margin: '10px 0 4px' }}>
                  Customer scans with any UPI app. This screen updates by itself.
                </p>
                <p style={{ color: C.muted, fontSize: 12, margin: '0 0 16px' }}>
                  Amount is locked — they cannot pay more or less.
                </p>
                {/* Bug #95 — this used a flat grey (#b0bec5) that read as a
                    DISABLED button, so riders thought they couldn't fall back
                    to cash. It's a real, enabled action: give it a solid
                    outlined treatment instead. */}
                <button
                  style={{
                    width: '100%', padding: '13px 16px', borderRadius: 12,
                    border: `2px solid ${C.ink}`, background: '#fff', color: C.ink,
                    fontWeight: 800, fontSize: 13.5,
                    cursor: qrBusy ? 'wait' : 'pointer',
                    opacity: qrBusy ? 0.6 : 1,
                  }}
                  disabled={qrBusy}
                  onClick={cancelQr}>
                  💵 Cancel — take cash instead
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Ring offer: first rider to accept gets it */}
      {offer && !needDisclosure && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 74, background: 'rgba(4,22,15,.7)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 18,
        }}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="offer-title" style={{
            background: '#fff', borderRadius: 22, padding: 22, width: '100%', maxWidth: 380,
            boxShadow: '0 24px 60px rgba(0,0,0,.4)', fontSize: 14, lineHeight: 1.5,
          }}>
            <div style={{ fontSize: 40, textAlign: 'center' }}>{offer.addon ? '🛣️' : '🔔'}</div>
            {offer.addon && (
              <div style={{
                textAlign: 'center', margin: '2px auto 4px', width: 'fit-content', background: C.orangeSoft,
                color: C.orangeDeep, fontWeight: 900, fontSize: 12.5, padding: '4px 10px', borderRadius: 99,
              }}>On your route · {offer.extraKm ? `+${offer.extraKm} km` : 'no extra km'} · same pickup</div>
            )}
            {offer.brand && brandIdOfName(offer.brand) > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', margin: '2px 0' }}>
                <BrandBadge name={offer.brand} size="md" />
              </div>
            )}
            <div id="offer-title" style={{ fontWeight: 800, fontSize: 20, textAlign: 'center', margin: '4px 0 0' }}>
              {offer.addon ? 'Add-on order' : 'New order'} {offer.orderNumber}
            </div>
            <div style={{ textAlign: 'center', fontSize: 30, fontWeight: 900, color: C.greenDeep, margin: '2px 0' }}>
              ₹{offer.pay}
            </div>
            <div style={{ textAlign: 'center', color: C.muted, fontSize: 12.5, marginBottom: 12 }}>
              you earn · first rider to accept gets it{offers.length > 1 ? ` · ${offers.length - 1} more waiting` : ''}
            </div>
            {!!offer.bonuses?.length && (
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 6, margin: '-4px 0 12px' }}>
                {offer.bonuses.map((b) => (
                  <span key={b.label} style={{
                    background: C.orangeSoft, color: C.orangeDeep, fontWeight: 800, fontSize: 11.5,
                    padding: '3px 9px', borderRadius: 99,
                  }}>incl. +₹{b.amount} {b.label}</span>
                ))}
              </div>
            )}
            <div style={{ background: '#f4f8f5', borderRadius: 14, padding: 12, marginBottom: 14 }}>
              {offer.pickup && (
                <div style={{ marginBottom: 8, paddingBottom: 8, borderBottom: `1px dashed ${C.line}` }}>
                  {offer.partner && (
                    <span style={{
                      display: 'inline-block', marginRight: 6, background: C.orangeSoft, color: C.orangeDeep,
                      fontWeight: 900, fontSize: 11, padding: '2px 8px', borderRadius: 99,
                    }}>Partner parcel</span>
                  )}
                  🏪 <b>Pick up: {offer.pickup.name}</b>
                  {offer.partner && offer.pickup.address && (
                    <div style={{ color: C.muted, fontSize: 12.5, marginTop: 2 }}>{offer.pickup.address}</div>
                  )}
                  {myPos && offer.pickup.lat != null && offer.pickup.lng != null && (
                    <span style={{ color: C.muted }}> · ~{kmFrom(myPos, { lat: offer.pickup.lat, lng: offer.pickup.lng })} km from you</span>
                  )}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginBottom: 6 }}>
                <span>{offer.distanceKm != null ? `🛵 ${offer.distanceKm} km to customer` : '🛵 —'}</span>
                <span>{offer.readyInMin === 0 ? (offer.partner ? '📦 Parcel ready' : '🍱 Food ready') : `${offer.partner ? '📦' : '🍱'} Ready in ${offer.readyInMin} min`}</span>
              </div>
              <div>📍 {offer.address || 'Address on order'}</div>
              <div style={{ marginTop: 6, fontWeight: 700 }}>
                {offer.cashToCollect > 0 ? `💵 Collect ${money(offer.cashToCollect)} cash` : '✅ Paid online, nothing to collect'}
                {offer.items ? <span style={{ color: C.muted, fontWeight: 600 }}> · {offer.items} item{offer.items === 1 ? '' : 's'}</span> : null}
              </div>
            </div>
            <button disabled={answerBusy} onClick={() => answerOffer(offer.orderId, true)}
              style={{ ...btn(C.green), width: '100%', fontSize: 17, padding: '15px 0' }}>
              {answerBusy ? 'Sending…' : 'Accept order'}
            </button>
            <button disabled={answerBusy} onClick={() => answerOffer(offer.orderId, false)}
              style={{ ...btn('#fff', C.muted), width: '100%', marginTop: 10, border: `1.5px solid ${C.line}` }}>
              Decline
            </button>
          </div>
        </div>
      )}
      {offerMsg && !offer && (
        <div onClick={() => setOfferMsg('')} style={{
          position: 'fixed', left: 16, right: 16, bottom: 20, zIndex: 76, background: C.dark, color: '#fff',
          borderRadius: 14, padding: '12px 14px', fontWeight: 700, fontSize: 13.5, textAlign: 'center',
        }}>{offerMsg}</div>
      )}

      {/* New order: must be accepted or rejected (can't be dismissed) */}
      {awaiting && !needDisclosure && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 75, background: 'rgba(4,22,15,.7)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 18,
        }}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="new-order-title" style={{
            background: '#fff', borderRadius: 22, padding: 22, width: '100%', maxWidth: 380,
            boxShadow: '0 24px 60px rgba(0,0,0,.4)', fontSize: 14, lineHeight: 1.5,
          }}>
            <div style={{ fontSize: 40, textAlign: 'center' }}>🔔</div>
            <div id="new-order-title" style={{ fontWeight: 800, fontSize: 20, textAlign: 'center', margin: '4px 0 2px' }}>
              New order {awaiting.orderNumber || `#${awaiting.id}`}
            </div>
            <div style={{ textAlign: 'center', color: C.muted, fontSize: 13, marginBottom: 14 }}>
              The kitchen assigned this order to you
            </div>
            <div style={{ background: '#f4f8f5', borderRadius: 14, padding: 12, marginBottom: 14 }}>
              <div>📍 {awaiting.deliveryAddress || 'Address on order'}</div>
              <div style={{ marginTop: 6, fontWeight: 700 }}>
                {Number((awaiting as { cashToCollect?: number }).cashToCollect ?? 0) > 0
                  ? `💵 Collect ${money(Number((awaiting as { cashToCollect?: number }).cashToCollect))} cash`
                  : '✅ Paid online, nothing to collect'}
              </div>
            </div>
            {err && <div style={{ color: '#c0392b', fontWeight: 600, fontSize: 13, marginBottom: 10 }}>{err}</div>}
            {!rejecting ? (
              <>
                <button disabled={answerBusy} onClick={() => answer(awaiting.id, true)}
                  style={{ ...btn(C.green), width: '100%', fontSize: 17, padding: '15px 0' }}>
                  {answerBusy ? 'Sending…' : 'Accept order'}
                </button>
                <button disabled={answerBusy} onClick={() => { setErr(''); setRejecting(true); }}
                  style={{ ...btn('#fff', '#c0392b'), width: '100%', marginTop: 10, border: '1.5px solid #e6b3ad' }}>
                  Reject
                </button>
              </>
            ) : (
              <>
                <div style={{ fontWeight: 700, marginBottom: 8 }}>Why are you rejecting it?</div>
                {['Vehicle problem', 'Too far from me', 'Already on another delivery', 'Personal emergency', 'Other reason'].map((r) => (
                  <button key={r} disabled={answerBusy} onClick={() => answer(awaiting.id, false, r)}
                    style={{ ...btn('#fff', C.ink), width: '100%', marginBottom: 8, border: `1px solid ${C.line}`, textAlign: 'left', paddingLeft: 14 }}>
                    {r}
                  </button>
                ))}
                <button disabled={answerBusy} onClick={() => setRejecting(false)}
                  style={{ width: '100%', background: 'none', border: 'none', color: C.muted, fontWeight: 700, padding: 8, cursor: 'pointer' }}>
                  Back
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* App only: location disclosure, shown once before Android's permission prompt */}
      {needDisclosure && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(4,22,15,.6)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
        }}>
          <div role="dialog" aria-modal="true" aria-labelledby="loc-title" style={{
            background: '#fff', borderRadius: 20, padding: 22, width: '100%', maxWidth: 360,
            boxShadow: '0 20px 50px rgba(0,0,0,.35)', fontSize: 14, lineHeight: 1.55,
          }}>
            <div style={{ fontSize: 34 }}>📍</div>
            <div id="loc-title" style={{ fontWeight: 800, fontSize: 17, margin: '6px 0 8px' }}>
              {hasTracker() ? 'Share your location while on duty' : 'Share your location during deliveries'}
            </div>
            {hasTracker() ? (
              <>
                <p style={{ margin: '0 0 10px' }}>
                  Bites Theory Rider collects your location <b>while you are online and during
                  deliveries, even when the app is closed or not in use</b>, to show customers where
                  their order is, confirm delivery and alert you about new orders.
                </p>
                <p style={{ margin: '0 0 14px', color: C.muted, fontSize: 13 }}>
                  It stops when you go offline with no deliveries left, or log out. An &quot;on
                  duty&quot; notification is shown the whole time. <a href="/rider/privacy" style={{ color: C.greenDeep }}>Privacy policy</a>
                </p>
              </>
            ) : (
              <>
                <p style={{ margin: '0 0 10px' }}>
                  Bites Theory Rider collects your location to show customers where their order is
                  and to confirm delivery, <b>even when the app is closed or not in use</b>, while
                  you have an active delivery.
                </p>
                <p style={{ margin: '0 0 14px', color: C.muted, fontSize: 13 }}>
                  It stops automatically when the delivery is done. A &quot;sharing location&quot;
                  notification is shown the whole time. <a href="/rider/privacy" style={{ color: C.greenDeep }}>Privacy policy</a>
                </p>
              </>
            )}
            <button
              style={{ ...btn(C.green), width: '100%', fontSize: 15 }}
              onClick={() => {
                try { localStorage.setItem(locKey(), '1'); } catch { /* private mode */ }
                setNeedDisclosure(false);
                setGpsRetry((n) => n + 1);
              }}
            >
              Continue
            </button>
            <button
              onClick={() => { setNeedDisclosure(false); setGpsDenied(true); }}
              style={{
                width: '100%', marginTop: 8, background: 'none', border: 'none',
                color: C.muted, fontWeight: 700, fontSize: 13, cursor: 'pointer', padding: 8,
              }}
            >
              Not now
            </button>
          </div>
        </div>
      )}

      {/* #54/#63: OTP entry modal — replaces the raw window.prompt() */}
      {otpFor != null && (
        <div
          onClick={() => { if (!busy) { setOtpFor(null); setErr(''); } }}
          style={{
            position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(4,22,15,.55)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#fff', borderRadius: 20, padding: 22, width: '100%', maxWidth: 340,
              boxShadow: '0 20px 50px rgba(0,0,0,.35)',
            }}
          >
            <div style={{ fontSize: 30, textAlign: 'center' }}>🔐</div>
            <div style={{ fontWeight: 850, fontSize: 17, color: C.ink, textAlign: 'center', marginTop: 6 }}>
              Delivery OTP
            </div>
            <div style={{ fontSize: 12.5, color: C.muted, textAlign: 'center', marginTop: 4 }}>
              Ask the customer for the 4-digit code on their tracking screen.
            </div>
            <input
              value={otpVal}
              onChange={(e) => setOtpVal(e.target.value.replace(/\D/g, '').slice(0, 4))}
              onKeyDown={(e) => { if (e.key === 'Enter' && otpVal.length === 4) submitOtp(); }}
              inputMode="numeric"
              autoFocus
              placeholder="0000"
              style={{
                width: '100%', marginTop: 16, textAlign: 'center', letterSpacing: 10,
                fontSize: 26, fontWeight: 850, color: C.ink, padding: '12px 0',
                border: `2px solid ${otpVal.length === 4 ? C.green : C.line}`,
                borderRadius: 14, outline: 'none',
              }}
            />
            {err && (
              <div style={{ color: '#c62828', fontSize: 12.5, fontWeight: 700, textAlign: 'center', marginTop: 8 }}>
                {err}
              </div>
            )}
            <button
              onClick={submitOtp}
              disabled={busy || otpVal.length !== 4}
              style={{
                ...btn(otpVal.length === 4 ? C.green : '#c5d3cb'),
                width: '100%', marginTop: 14, fontSize: 15,
                cursor: otpVal.length === 4 && !busy ? 'pointer' : 'not-allowed',
              }}
            >
              {busy ? 'Verifying…' : 'Confirm delivery'}
            </button>
            <button
              onClick={() => { setOtpFor(null); setErr(''); }}
              disabled={busy}
              style={{
                width: '100%', marginTop: 8, background: 'none', border: 'none',
                color: C.muted, fontWeight: 700, fontSize: 13, cursor: 'pointer', padding: 8,
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
