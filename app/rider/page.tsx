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

/** straight-line km between two points, one decimal */
function kmFrom(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371, rad = (d: number) => (d * Math.PI) / 180;
  const x = Math.sin(rad(b.lat - a.lat) / 2) ** 2
    + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(x)) * 10) / 10;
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
  const [showHistory, setShowHistory] = useState(false);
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
    let ctx: AudioContext | null = null;
    const beep = () => {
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
        navigator.vibrate?.([400, 200, 400]);
      } catch { /* audio blocked until the rider taps once */ }
    };
    beep();
    const t = setInterval(beep, 1500);
    return () => { clearInterval(t); void (ctx as AudioContext | null)?.close().catch(() => {}); };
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

  const page: React.CSSProperties = {
    minHeight: '100vh', background: C.bg, fontFamily: 'system-ui, sans-serif',
    maxWidth: 480, margin: '0 auto', padding: '0 0 40px',
  };
  const card: React.CSSProperties = {
    background: '#fff', border: `1px solid ${C.line}`, borderRadius: 16,
    padding: 14, margin: '0 14px 12px',
  };
  const btn = (bg: string, color = '#fff'): React.CSSProperties => ({
    background: bg, color, border: 'none', borderRadius: 10, padding: '11px 16px',
    fontWeight: 800, fontSize: 13, cursor: 'pointer', width: '100%',
  });

  /* ── login screen ── */
  if (!rider) {
    return (
      <div style={page}>
        <div style={{ background: C.dark, color: '#fff', padding: '26px 20px', borderRadius: '0 0 24px 24px', marginBottom: 20 }}>
          <div style={{ fontSize: 26 }}>🛵</div>
          <div style={{ fontWeight: 800, fontSize: 20 }}>Bites Theory Rider</div>
          <div style={{ fontSize: 13, opacity: 0.85 }}>Deliver happiness, one bite at a time</div>
        </div>
        <div style={card}>
          <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 10 }}>Rider login</div>
          <input
            style={{ width: '100%', border: `1px solid ${C.line}`, borderRadius: 10, padding: '11px 12px', fontSize: 14, marginBottom: 10 }}
            placeholder="Registered mobile number"
            inputMode="tel"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
          />
          <input
            style={{ width: '100%', border: `1px solid ${C.line}`, borderRadius: 10, padding: '11px 12px', fontSize: 14, marginBottom: 10 }}
            placeholder="Access code"
            type="password"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <button style={btn(C.green)} onClick={login} disabled={busy || mobile.trim().length < 10}>
            {busy ? 'Checking…' : 'Login'}
          </button>
          {err && <div style={{ color: '#c0392b', fontSize: 12.5, marginTop: 8, fontWeight: 600 }}>{err}</div>}
        </div>
        <div style={{ textAlign: 'center', fontSize: 12, marginTop: 4 }}>
          <a href="/rider/privacy" style={{ color: C.muted }}>Privacy policy</a>
          <span style={{ color: C.muted }}> · </span>
          <a href="/rider/terms" style={{ color: C.muted }}>Terms of use</a>
        </div>
      </div>
    );
  }

  /* ── dashboard ── */
  return (
    <div style={page}>
      <div style={{ background: C.dark, color: '#fff', padding: '18px 20px', borderRadius: '0 0 24px 24px', marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: 16 }}>🛵 {rider.name}</div>
          <div style={{ fontSize: 12, opacity: 0.85 }}>
            {rider.vehicleNo || 'Rider'} · GPS {gpsOn ? '🟢 live' : '⚪ idle'}
          </div>
        </div>
        <button onClick={logout} style={{ background: 'rgba(255,255,255,.15)', color: '#fff', border: 'none', borderRadius: 8, padding: '7px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
          Logout
        </button>
      </div>

      {err && <div style={{ ...card, color: '#c0392b', fontWeight: 600, fontSize: 13 }}>{err}</div>}

      {gpsDenied && (deliveryActive || (hasTracker() && shiftOnline === true)) && (
        <div style={{ ...card, background: '#fff8e6', border: '1px solid #f3e3b3', fontSize: 13 }}>
          <b>📍 Location is off</b>
          <div style={{ color: C.muted, margin: '4px 0 10px' }}>
            The customer can&apos;t see you on the map. Turn on Location (GPS) on the phone and
            allow it for Bites Theory Rider, then come back to this screen.
          </div>
          <button style={btn(C.green)} onClick={openAppSettings}>Open settings</button>
        </div>
      )}

      {/* ── earnings (§4.2) + COD cash (§4.3) + history (§4.4) ── */}
      {earnings && (
        <div style={card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <b style={{ fontSize: 14 }}>💰 My earnings</b>
            <button onClick={() => setShowHistory((v) => !v)}
              style={{ background: 'none', border: 'none', color: C.greenDeep, fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>
              {showHistory ? 'Hide history' : 'History ▾'}
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
            <div style={{ background: '#e8f5e9', borderRadius: 12, padding: 10 }}>
              <div style={{ fontSize: 11, color: C.muted }}>Today · {earnings.today.deliveries} deliveries</div>
              <div style={{ fontWeight: 800, fontSize: 18, color: C.greenDeep }}>{money(earnings.today.amount)}</div>
              {Number(earnings.today.bonus) > 0 && (
                <div style={{ fontSize: 11, color: C.greenDeep, fontWeight: 700 }}>incl. {money(Number(earnings.today.bonus))} bonus</div>
              )}
            </div>
            <div style={{ background: '#f2f6f3', borderRadius: 12, padding: 10 }}>
              <div style={{ fontSize: 11, color: C.muted }}>This week · {earnings.week.deliveries} deliveries</div>
              <div style={{ fontWeight: 800, fontSize: 18 }}>{money(earnings.week.amount)}</div>
              {Number(earnings.week.bonus) > 0 && (
                <div style={{ fontSize: 11, color: C.muted, fontWeight: 700 }}>incl. {money(Number(earnings.week.bonus))} bonus</div>
              )}
            </div>
          </div>
          {(() => {
            const cap = Number(earnings.cashCap ?? 0);
            const blockedNow = !!earnings.cashCapReached;
            const owes = earnings.cashOwed ?? earnings.cashInHand;
            const near = cap > 0 && !blockedNow && owes >= cap * 0.7;
            /* Show the wall BEFORE the rider hits it. Being refused an order
               mid-shift with no warning is how you lose good riders. */
            const skin = blockedNow
              ? { bg: '#fdecea', bd: '#f5c6c2', tint: '#a32d2d' }
              : near
                ? { bg: '#fff8e6', bd: '#f3e3b3', tint: '#854f0b' }
                : { bg: '#fff8e6', bd: '#f3e3b3', tint: C.ink };
            return (
              <div style={{ background: skin.bg, border: `1px solid ${skin.bd}`, borderRadius: 12, padding: 10, fontSize: 12.5 }}>
                <div style={{ color: skin.tint }}>
                  💵 <b>COD cash in hand: {money(earnings.cashInHand)}</b>
                  {cap > 0 && earnings.cashOwed == null && <span style={{ color: C.muted }}> / {money(cap)} limit</span>}
                </div>
                {earnings.cashOwed != null && Number(earnings.unpaidPay) > 0 && (
                  <div style={{ color: C.muted, marginTop: 2 }}>
                    Your unpaid pay {money(Number(earnings.unpaidPay))} counts against it → you owe <b style={{ color: skin.tint }}>{money(owes)}</b>
                    {cap > 0 && <> / {money(cap)} limit</>}
                  </div>
                )}
                {cap > 0 && (
                  <div style={{ height: 5, background: '#00000012', borderRadius: 3, margin: '7px 0 5px', overflow: 'hidden' }}>
                    <div style={{
                      height: '100%',
                      width: `${Math.min(100, (owes / cap) * 100)}%`,
                      background: blockedNow ? '#a32d2d' : near ? '#ba7517' : C.green,
                    }} />
                  </div>
                )}
                {blockedNow ? (
                  <div style={{ color: '#a32d2d', fontWeight: 700, marginTop: 2 }}>
                    Cash limit reached — no new cash orders until you hand in cash.
                    You can still take prepaid orders. <a href="#wallet" style={{ color: '#a32d2d' }}>Hand in now ›</a>
                  </div>
                ) : near ? (
                  <div style={{ color: '#854f0b', marginTop: 2 }}>
                    {money(Number(earnings.cashHeadroom ?? 0))} left before cash orders pause. <a href="#wallet" style={{ color: '#854f0b', fontWeight: 700 }}>Hand in cash ›</a>
                  </div>
                ) : (
                  <div style={{ color: C.muted, marginTop: 2 }}>
                    Collected {money(earnings.codCollected)} · Handed in {money(earnings.codDeposited)}
                    {earnings.cashInHand > 0 && <> · <a href="#wallet" style={{ color: C.greenDeep, fontWeight: 700 }}>Hand in ›</a></>}
                  </div>
                )}
              </div>
            );
          })()}
          {showHistory && (
            <div style={{ marginTop: 10 }}>
              {earnings.history.length === 0 && (
                <div style={{ fontSize: 12.5, color: C.muted }}>No completed deliveries yet.</div>
              )}
              {earnings.history.map((h) => (
                <div key={h.orderId} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: `1px solid ${C.line}`, fontSize: 12.5 }}>
                  <div>
                    <b>{h.orderNumber || `#${h.orderId}`}</b>
                    <div style={{ color: C.muted, fontSize: 11 }}>
                      {new Date(h.createdAt).toLocaleString()}
                      {/* Bug #64/#65: show this order's real value + how it was paid,
                          so deliveries no longer all look identical. */}
                      {h.orderValue != null && ` · order ${money(Number(h.orderValue))}`}
                      {h.paymentMethod && ` · ${h.paymentMethod === 'cod' ? 'COD' : 'Online'}`}
                      {/* Bug #61: only show cash-to-collect when there's actually
                          cash to collect (COD with a non-zero balance). */}
                      {h.paymentMethod === 'cod' && Number(h.cashToCollect) > 0 &&
                        ` · collect ${money(Number(h.cashToCollect))}`}
                    </div>
                    <div style={{ color: C.muted, fontSize: 11 }}>
                      Your payout: fare {money(Number(h.baseFare))}
                      {Number(h.distancePay) > 0 && ` + dist ${money(Number(h.distancePay))}`}
                      {Number(h.batchBonus) > 0 && ` + batch ${money(Number(h.batchBonus))}`}
                      {Number(h.tip) > 0 && ` + tip ${money(Number(h.tip))} 💚`}
                      {Number(h.bonus) > 0 && ` + bonus ${money(Number(h.bonus))} 🎁`}
                    </div>
                  </div>
                  <b style={{ color: C.greenDeep }}>{money(Number(h.total) + Number(h.bonus || 0))}</b>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* shift + the current trip in drop order */}
      <RiderTripPanel
        api={api} onChanged={onTrip} refreshKey={tripKey}
        pos={myPos}
        onDeliver={(id) => { void setStatus(id, 'delivered'); }}
        onQr={(id) => { void showQr(id); }}
      />

      {/* my active deliveries */}
      <div style={{ margin: '0 14px 8px', fontWeight: 800, fontSize: 14, color: C.ink }}>
        My deliveries ({mine.length})
      </div>
      {mine.length === 0 && (
        <div style={{ ...card, color: C.muted, fontSize: 13 }}>No active delivery. Accept one below 👇</div>
      )}
      {sortedMine.map((o) => (
        <div key={o.id} style={card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <b style={{ fontSize: 14 }}>{o.orderNumber}</b>
              <BrandBadge brandId={(o as any).brandId} onlyOther />
            </span>
            {/* Bug #61 — the rider was shown the ORDER VALUE even on prepaid /
                free-delivery orders, which read like money to collect. Show
                only what actually changes hands at the door. */}
            {Number((o as any).cashToCollect ?? 0) > 0 ? (
              <b style={{ color: C.greenDeep }}>
                COLLECT {money(Number((o as any).cashToCollect))}
              </b>
            ) : (
              <span style={{
                fontSize: 11.5, fontWeight: 800, color: '#137a43', background: '#e7f7ee',
                borderRadius: 12, padding: '3px 10px',
              }}>
                PAID ✓ — nothing to collect
              </span>
            )}
          </div>
          <div style={{ fontSize: 12.5, color: C.muted, marginBottom: 10 }}>
            📍 {o.deliveryAddress || 'Address on order'}
            {Number((o as any).tip) > 0 && (
              <span style={{ display: 'inline-block', marginLeft: 6, background: '#e8f5e9', color: C.greenDeep, borderRadius: 8, padding: '2px 7px', fontWeight: 700 }}>
                💚 ₹{Number((o as any).tip)} tip for you
              </span>
            )}
          </div>

          {/* #77: a rider who can't find the door can now call the customer.
              Contact is sent only for THIS rider's in-flight orders. */}
          {(o as any).customerMobile && (
            <a
              href={`tel:${(o as any).customerMobile}`}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none',
                background: '#eef7f1', border: `1px solid ${C.line}`, borderRadius: 12,
                padding: '10px 12px', marginBottom: 10,
              }}
            >
              <span style={{ fontSize: 17 }}>📞</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: C.ink }}>
                  {(o as any).customerName || 'Customer'}
                </div>
                <div style={{ fontSize: 12, color: C.muted }}>{(o as any).customerMobile}</div>
              </div>
              <span style={{
                background: C.green, color: '#fff', fontSize: 11.5, fontWeight: 800,
                borderRadius: 14, padding: '6px 12px', flexShrink: 0,
              }}>
                Call
              </span>
            </a>
          )}
          {/* Bug #17 — riders could only see the address TEXT; the drop-pin
              location is now viewable on an inline map (no API key needed),
              alongside turn-by-turn Navigate. */}
          {o.deliveryLat != null && mapFor === o.id && (
            <div style={{ borderRadius: 12, overflow: 'hidden', border: `1px solid ${C.line}`, marginBottom: 10 }}>
              <iframe
                title={`Customer location for ${o.orderNumber}`}
                src={`https://maps.google.com/maps?q=${o.deliveryLat},${o.deliveryLng}&z=16&output=embed`}
                style={{ width: '100%', height: 220, border: 0, display: 'block' }}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          )}
          <div style={{ display: 'grid', gap: 8 }}>
            {o.deliveryLat != null && (
              <button
                style={{ ...btn('#fff', C.greenDeep), border: `1px solid ${C.line}` }}
                onClick={() => setMapFor((cur) => (cur === o.id ? null : o.id))}
              >
                {mapFor === o.id ? '🗺️ Hide customer location' : '🗺️ View customer location on map'}
              </button>
            )}
            {o.deliveryLat != null && (
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${o.deliveryLat},${o.deliveryLng}`}
                target="_blank" rel="noreferrer"
                style={{ ...btn('#fff', C.greenDeep), border: `1px solid ${C.green}`, textAlign: 'center', textDecoration: 'none', display: 'block' }}
              >
                🧭 Navigate
              </a>
            )}
            {o.status === 'assigned_to_delivery' && (
              <button style={btn(C.orange)} disabled={busy}
                onClick={() => setStatus(o.id, 'out_for_delivery', 'Rider picked up the order')}>
                📦 Picked up — start delivery
              </button>
            )}
            {o.status === 'out_for_delivery' && (
              <button style={btn('#7b1fa2')} disabled={busy}
                onClick={() => setStatus(o.id, 'arriving_soon', 'Rider arriving soon')}>
                📍 Arriving soon
              </button>
            )}
            {(o.status === 'out_for_delivery' || o.status === 'arriving_soon')
              && Number((o as any).cashToCollect ?? 0) > 0 && (
              <button style={btn('#0d47a1')} disabled={busy || qrBusy}
                onClick={() => showQr(o.id)}>
                📱 Pay online (UPI QR)
              </button>
            )}
            {(o.status === 'out_for_delivery' || o.status === 'arriving_soon') && (
              <button style={btn(C.green)} disabled={busy}
                onClick={() => setStatus(o.id, 'delivered', 'Delivered to customer')}>
                ✅ Mark delivered
              </button>
            )}
          </div>
        </div>
      ))}

      {mine.length === 0 && (
        <div style={{ ...card, textAlign: 'center', padding: '22px 14px' }}>
          <div style={{ fontSize: 26 }}>🛵</div>
          <div style={{ fontWeight: 800, color: C.ink, marginTop: 6, fontSize: 14 }}>
            No deliveries assigned yet
          </div>
          <div style={{ fontSize: 12.5, color: C.muted, marginTop: 4, lineHeight: 1.5 }}>
            The kitchen assigns orders to you — they will appear here
            automatically. Keep this screen open.
          </div>
        </div>
      )}

      {/* Money comes after the work: incentives and pay & cash below the active orders */}
      {/* Phase 2: rain banner, target progress, peak bonuses, weekly summary */}
      <RiderIncentives api={api} refreshKey={tripKey} />

      {/* Daily pay: what is paid next, cash to hand in (UPI or counter code), UPI ID */}
      <RiderWallet api={api} refreshKey={tripKey} riderName={rider.name} riderMobile={rider.mobile} />

      {/* #13/#16: completed deliveries history */}
      <div style={{ margin: '18px 14px 8px', fontWeight: 800, fontSize: 14, color: C.ink }}>
        Completed deliveries ({completed.length})
      </div>
      {completed.length === 0 ? (
        <div style={{ ...card, color: C.muted, fontSize: 13 }}>No completed deliveries yet.</div>
      ) : (
        completed.map((o) => (
          <div key={o.id} style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <b style={{ fontSize: 13.5 }}>{o.orderNumber}</b>
              <span style={{
                fontSize: 11, fontWeight: 700, color: '#fff', background: C.green,
                padding: '2px 9px', borderRadius: 20,
              }}>Delivered</span>
            </div>
            <div style={{ fontSize: 12, color: C.muted }}>
              📍 {o.deliveryAddress || 'Address on order'}
            </div>
            <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>
              Order {money(Number(o.total))}
              {(o as any).deliveredAt && ` · ${new Date((o as any).deliveredAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`}
            </div>
          </div>
        ))
      )}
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
                    <span style={{ color: C.muted }}> · {kmFrom(myPos, { lat: offer.pickup.lat, lng: offer.pickup.lng })} km from you</span>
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
