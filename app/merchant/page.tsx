'use client';

/**
 * /merchant — the partner kitchen's dashboard. Book a Bites Theory rider for
 * a delivery, watch it live, see what you owe or are owed, and connect your
 * own software (API keys, webhooks). Backend: /api/merchant-api/v1.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { API_BASE, C } from '../lib/bite';
import PinInput, { type Pin } from '../components/PinInput';

type Me = {
  id: number; code: string; name: string; phone: string; status: string; mustChangePassword: boolean;
  pickup: { address: string; landmark: string | null; lat: number; lng: number; phone: string | null };
  rates: { baseFee: number; baseKm: number; perKmFee: number; maxKm: number; codEnabled: boolean; codFeePct: number; codMax: number; cancelFee: number; gstPct: number };
  defaultPrepMin: number; requireOtp: boolean; webhookUrl: string | null; webhookSecretSet: boolean;
  stats: { active: number; deliveredToday: number };
};
type Delivery = {
  id: number; orderNumber: string; merchantRef: string | null; status: string; statusText: string; ready: boolean;
  createdAt: string; riderAtPickupAt: string | null; pickedUpAt: string | null; deliveredAt: string | null; cancelledAt: string | null;
  cancelReason: string | null; drop: { name: string; phone: string; address: string; instructions: string | null };
  note: string | null; distanceKm: number | null; codAmount: number; codCollected: number;
  fees: { delivery: number; cod: number; cancel: number; charged: number; gst: number; total: number };
  rider: { name: string; phone: string | null } | null; otp: string | null; trackingUrl: string | null; issue: string | null; settled: boolean;
};
type Quote = { distanceKm: number; deliveryFee: number; codFee: number; fee: number; gst: number; total: number; deliverable: boolean; message: string | null; ridersOnline: number };
type Key = { id: number; label: string; mode: 'live' | 'test'; prefix: string; createdAt: string; lastUsedAt: string | null; revokedAt: string | null };
type Ev = { id: number; event: string; status: string; attempts: number; lastError: string | null; createdAt: string; orderNumber: string | null };
type Totals = { deliveries: number; cancelled: number; deliveryFees: number; codFees: number; cancelFees: number; fees: number; gst: number; codCollected: number; net: number };

const TOKEN = 'bt_merchant_token';
const rs = (n: number) => '₹' + (Math.round(Number(n || 0) * 100) / 100).toLocaleString('en-IN');
const when = (s: string | null) => (s ? new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
const today = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const STEPS: [string, string][] = [['searching_rider', 'Finding rider'], ['rider_assigned', 'Rider coming'], ['at_pickup', 'At your kitchen'], ['picked_up', 'On the way'], ['delivered', 'Delivered']];
const stepIndex = (s: string) => ({ searching_rider: 0, rider_assigned: 1, at_pickup: 2, picked_up: 3, arriving: 3, at_drop: 3, delivered: 4 } as Record<string, number>)[s] ?? -1;

function readToken() { try { return localStorage.getItem(TOKEN) || ''; } catch { return ''; } }
function writeToken(t: string) { try { if (t) localStorage.setItem(TOKEN, t); else localStorage.removeItem(TOKEN); } catch { /* private mode */ } }

export default function MerchantPage() {
  const [token, setToken] = useState('');
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<'live' | 'book' | 'history' | 'money' | 'developers' | 'account'>('live');
  const [toast, setToast] = useState('');
  const toastT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((m: string) => {
    setToast(m);
    if (toastT.current) clearTimeout(toastT.current);
    toastT.current = setTimeout(() => setToast(''), 3500);
  }, []);

  const call = useCallback(async (path: string, init?: RequestInit) => {
    const r = await fetch(`${API_BASE}/merchant-api/v1${path}`, {
      cache: 'no-store', ...init,
      headers: { 'Content-Type': 'application/json', ...(token ? { 'x-merchant-token': token } : {}), ...(init?.headers || {}) },
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && token) { writeToken(''); setToken(''); setMe(null); }
    if (!r.ok) throw new Error(Array.isArray(j?.message) ? j.message[0] : j?.message || 'Something went wrong');
    return j;
  }, [token]);

  useEffect(() => { void Promise.resolve().then(() => { setToken(readToken()); setReady(true); }); }, []);
  const loadMe = useCallback(async () => {
    try { setMe(await call('/me')); }
    catch (e) {
      /* 401 already signed out in call(); a blocked account (403) signs out with the reason */
      writeToken(''); setToken(''); setMe(null);
      if (e instanceof Error && /blocked/i.test(e.message)) alert(e.message);
    }
  }, [call]);
  useEffect(() => { if (token) void Promise.resolve().then(loadMe); }, [token, loadMe]);

  const signIn = (t: string) => { writeToken(t); setToken(t); };
  const signOut = () => { writeToken(''); setToken(''); setMe(null); };

  if (!ready) return <Shell><div className="mx-center">Loading…</div></Shell>;
  if (!token) return <Shell><Login onToken={signIn} /></Shell>;
  if (!me) return <Shell><div className="mx-center">Loading your kitchen…</div></Shell>;
  if (me.mustChangePassword) return <Shell><ChangePassword call={call} first onDone={signIn} /></Shell>;

  return (
    <Shell>
      <header className="mx-top">
        <div>
          <div className="mx-eyebrow">Bites Theory Delivery</div>
          <div className="mx-brand">{me.name}</div>
        </div>
        <button className="mx-book" onClick={() => setTab('book')}>+ Book a rider</button>
      </header>
      <nav className="mx-tabs" aria-label="Sections">
        {([['live', `Live${me.stats.active ? ` (${me.stats.active})` : ''}`], ['history', 'History'], ['money', 'Money'], ['developers', 'API & webhooks'], ['account', 'Account']] as const).map(([k, l]) => (
          <button key={k} data-on={tab === k ? '1' : '0'} onClick={() => setTab(k)}>{l}</button>
        ))}
      </nav>
      {me.status === 'paused' && <div className="mx-warn">Your account is paused: you can see your deliveries but cannot book new ones. Call Bites Theory.</div>}
      <main className="mx-main">
        {tab === 'book' && <Book call={call} me={me} show={show} onBooked={() => { setTab('live'); void loadMe(); }} />}
        {tab === 'live' && <Live call={call} show={show} onChange={loadMe} onBook={() => setTab('book')} />}
        {tab === 'history' && <History call={call} show={show} />}
        {tab === 'money' && <Money call={call} show={show} />}
        {tab === 'developers' && <Developers call={call} me={me} show={show} onMe={loadMe} />}
        {tab === 'account' && <Account call={call} me={me} onToken={signIn} onSignOut={signOut} />}
      </main>
      {toast && <div className="mx-toast" role="status" onClick={() => setToast('')}>{toast}</div>}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx"><style>{CSS}</style>{children}</div>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- JSON from our own API, typed at each use
type Call = (path: string, init?: RequestInit) => Promise<any>;

function Login({ onToken }: { onToken: (t: string) => void }) {
  const [phone, setPhone] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const r = await fetch(`${API_BASE}/merchant-api/v1/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone, password: pw }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.message || 'Could not sign in');
      onToken(j.token);
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : 'Could not sign in'); }
    setBusy(false);
  };
  return (
    <form className="mx-card mx-login" onSubmit={submit}>
      <div className="mx-eyebrow">Bites Theory Delivery</div>
      <h1>Sign in to your kitchen</h1>
      <p className="mx-muted">Book our riders for your orders and track them live.</p>
      <label className="mx-field"><span>Mobile number</span>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="numeric" autoComplete="username" required />
      </label>
      <label className="mx-field"><span>Password</span>
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" required />
      </label>
      {err && <div className="mx-err" role="alert">{err}</div>}
      <button className="mx-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      <p className="mx-muted">No account? Bites Theory adds partner kitchens. Ask your contact there; forgot your password? They can give you a new one.</p>
    </form>
  );
}

function ChangePassword({ call, first, onDone }: { call: Call; first?: boolean; onDone: (t: string) => void }) {
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    if (next !== again) { setErr('The new passwords don\'t match.'); return; }
    setBusy(true);
    try { const r = await call('/me/password', { method: 'POST', body: JSON.stringify({ current: cur, next }) }); onDone(r.token); }
    catch (e2) { setErr(e2 instanceof Error ? e2.message : 'Could not change'); }
    setBusy(false);
  };
  return (
    <form className="mx-card mx-login" onSubmit={submit}>
      <h1>{first ? 'Set your own password' : 'Change password'}</h1>
      {first && <p className="mx-muted">You signed in with a temporary password. Choose your own (8+ characters, letters and numbers).</p>}
      <label className="mx-field"><span>{first ? 'Temporary password' : 'Current password'}</span>
        <input type="password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" required /></label>
      <label className="mx-field"><span>New password</span>
        <input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required /></label>
      <label className="mx-field"><span>New password again</span>
        <input type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" required /></label>
      {err && <div className="mx-err" role="alert">{err}</div>}
      <button className="mx-primary" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
    </form>
  );
}

function Book({ call, me, show, onBooked }: { call: Call; me: Me; show: (m: string) => void; onBooked: () => void }) {
  const [f, setF] = useState({ name: '', phone: '', address: '', landmark: '', instructions: '', ref: '', note: '', cod: '', readyIn: String(me.defaultPrepMin) });
  const [pin, setPin] = useState<Pin | null>(null);
  const [cash, setCash] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<Delivery | null>(null);
  /* one key per booking form: a double tap or a retry can never book two riders */
  const idem = useRef('');
  const codAmount = cash ? Number(f.cod) || 0 : 0;

  useEffect(() => {
    if (!pin) { void Promise.resolve().then(() => setQuote(null)); return; }
    const t = setTimeout(() => {
      call('/quote', { method: 'POST', body: JSON.stringify({ drop: pin, codAmount }) })
        .then(setQuote).catch(() => setQuote(null));
    }, 350);
    return () => clearTimeout(t);
  }, [pin, codAmount, call]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    if (!pin) { setErr('Set the customer\'s location: paste their WhatsApp location link or pick it on the map.'); return; }
    setBusy(true);
    if (!idem.current) idem.current = `dash-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    try {
      const d = await call('/deliveries', {
        method: 'POST', headers: { 'Idempotency-Key': idem.current },
        body: JSON.stringify({
          merchantRef: f.ref || undefined, note: f.note || undefined, codAmount,
          readyInMin: Number(f.readyIn) || 0,
          drop: { name: f.name, phone: f.phone, address: f.address, landmark: f.landmark, instructions: f.instructions, lat: pin.lat, lng: pin.lng },
        }),
      });
      setDone(d); show('Rider booked');
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : 'Could not book'); }
    setBusy(false);
  };

  if (done) {
    const msg = `Hi ${done.drop.name}, your order from ${me.name} is on its way with Bites Theory.${done.otp ? ` Give the rider this code: ${done.otp}.` : ''} Track it live: ${done.trackingUrl}`;
    return (
      <div className="mx-card">
        <div className="mx-ok">✓ Booked {done.orderNumber}</div>
        <p>We are finding a rider now. Pack the parcel and write <b>{done.orderNumber}</b> on it.</p>
        {done.otp && <p>Customer&apos;s hand-over code: <b className="mx-otp">{done.otp}</b></p>}
        <div className="mx-acts">
          <a className="mx-primary" href={`https://wa.me/91${done.drop.phone}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer">Send tracking link on WhatsApp</a>
          {done.trackingUrl && <button type="button" onClick={() => { void navigator.clipboard?.writeText(done.trackingUrl!); show('Link copied'); }}>Copy tracking link</button>}
        </div>
        <div className="mx-acts">
          <button type="button" onClick={() => { setDone(null); setF({ ...f, name: '', phone: '', address: '', landmark: '', instructions: '', ref: '', note: '', cod: '' }); setPin(null); setCash(false); idem.current = ''; }}>Book another</button>
          <button type="button" onClick={onBooked}>See live deliveries</button>
        </div>
      </div>
    );
  }

  return (
    <form className="mx-card" onSubmit={submit}>
      <h2>Book a rider</h2>
      <p className="mx-muted">Pickup: <b>{me.pickup.address}</b></p>
      <div className="mx-grid2">
        <label className="mx-field"><span>Customer name</span><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></label>
        <label className="mx-field"><span>Customer mobile</span><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} inputMode="numeric" required /></label>
      </div>
      <label className="mx-field"><span>Full address (flat, building, area)</span><input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} required /></label>
      <div className="mx-grid2">
        <label className="mx-field"><span>Landmark</span><input value={f.landmark} onChange={(e) => setF({ ...f, landmark: e.target.value })} /></label>
        <label className="mx-field"><span>Note for the rider</span><input value={f.instructions} onChange={(e) => setF({ ...f, instructions: e.target.value })} placeholder="Ring the bell, gate 2…" /></label>
      </div>
      <PinInput value={pin} onChange={setPin} label="Customer location" onAddress={(a) => { if (!f.address) setF((p) => ({ ...p, address: a })); }} />
      <div className="mx-grid2">
        <label className="mx-field"><span>Ready in (minutes, 0 = packed now)</span><input value={f.readyIn} onChange={(e) => setF({ ...f, readyIn: e.target.value })} inputMode="numeric" /></label>
        <label className="mx-field"><span>Your order number (optional)</span><input value={f.ref} onChange={(e) => setF({ ...f, ref: e.target.value })} /></label>
      </div>
      <label className="mx-field"><span>About the parcel (optional)</span><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="2 boxes, keep upright" /></label>
      {me.rates.codEnabled && (
        <div className="mx-cash">
          <label className="mx-check"><input type="checkbox" checked={cash} onChange={(e) => setCash(e.target.checked)} /> Rider collects cash from the customer</label>
          {cash && <label className="mx-field"><span>Amount to collect (₹, up to {rs(me.rates.codMax)})</span><input value={f.cod} onChange={(e) => setF({ ...f, cod: e.target.value })} inputMode="decimal" /></label>}
        </div>
      )}
      {quote && (
        <div className="mx-quote" data-bad={quote.deliverable ? '0' : '1'}>
          {quote.deliverable ? (
            <>
              <div><b>{rs(quote.total)}</b> for {quote.distanceKm} km <span className="mx-muted">({rs(quote.deliveryFee)}{quote.codFee ? ` + cash fee ${rs(quote.codFee)}` : ''} + GST {rs(quote.gst)})</span></div>
              <div className="mx-muted">{quote.ridersOnline} rider{quote.ridersOnline === 1 ? '' : 's'} online now</div>
            </>
          ) : <b>{quote.message}</b>}
        </div>
      )}
      {err && <div className="mx-err" role="alert">{err}</div>}
      <button className="mx-primary" disabled={busy || (quote ? !quote.deliverable : false) || me.status !== 'active'}>{busy ? 'Booking…' : 'Book rider'}</button>
    </form>
  );
}

function Stepper({ status }: { status: string }) {
  const at = stepIndex(status);
  return (
    <div className="mx-steps" aria-label={`Status: ${status.replace(/_/g, ' ')}`}>
      {STEPS.map(([k, l], i) => <span key={k} data-on={i === at ? '1' : '0'} data-done={i < at ? '1' : '0'}>{l}</span>)}
    </div>
  );
}

function DeliveryCard({ d, call, show, onChange, compact }: { d: Delivery; call: Call; show: (m: string) => void; onChange: () => void; compact?: boolean }) {
  const [cancelOpen, setCancelOpen] = useState(false);
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const live = !['delivered', 'cancelled'].includes(d.status);
  const act = async (path: string, body?: object, ok?: string) => {
    setBusy(true);
    try { await call(path, { method: 'POST', body: JSON.stringify(body || {}) }); if (ok) show(ok); onChange(); }
    catch (e) { show(e instanceof Error ? e.message : 'Could not do that'); }
    setBusy(false);
  };
  return (
    <div className="mx-del">
      <div className="mx-del-h">
        <div>
          <b>{d.orderNumber}</b>{d.merchantRef && <span className="mx-muted"> · {d.merchantRef}</span>}
          <div className="mx-muted">{d.drop.name} · {d.drop.address}</div>
        </div>
        <span className="mx-chip" data-s={d.status}>{d.statusText}</span>
      </div>
      {live && !compact && <Stepper status={d.status} />}
      <div className="mx-kv">
        {d.rider && <><span>Rider</span><b>{d.rider.name}{d.rider.phone && <> · <a href={`tel:${d.rider.phone}`}>{d.rider.phone}</a></>}</b></>}
        {live && d.otp && <><span>Hand-over code</span><b className="mx-otp-s">{d.otp}</b></>}
        <span>Cash</span><b>{d.codAmount ? `${rs(d.codAmount)}${d.codCollected ? ' · collected' : ''}` : 'Prepaid'}</b>
        <span>{d.status === 'cancelled' ? 'Cancel fee' : 'Fee'}</span><b>{rs(d.fees.total)} <span className="mx-muted">incl. GST</span></b>
        <span>{live ? 'Booked' : d.status === 'cancelled' ? 'Cancelled' : 'Delivered'}</span><b>{when(live ? d.createdAt : d.deliveredAt || d.cancelledAt)}</b>
        {d.cancelReason && <><span>Why</span><b>{d.cancelReason}</b></>}
        {d.issue && <><span>Rider says</span><b className="mx-bad">{d.issue}</b></>}
      </div>
      {live && (
        <div className="mx-acts">
          {d.trackingUrl && <button onClick={() => { void navigator.clipboard?.writeText(d.trackingUrl!); show('Tracking link copied'); }}>Copy tracking link</button>}
          {!d.ready && <button disabled={busy} onClick={() => act(`/deliveries/${d.id}/ready`, {}, 'Marked ready')}>Parcel is ready</button>}
          {['searching_rider', 'rider_assigned', 'at_pickup'].includes(d.status) && (
            <button className="mx-danger" onClick={() => setCancelOpen((v) => !v)}>Cancel</button>
          )}
        </div>
      )}
      {cancelOpen && (
        <div className="mx-cancel">
          {d.rider && <div className="mx-muted">A rider is already on the way, so a cancel fee applies.</div>}
          <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Reason" aria-label="Cancel reason" />
          <button className="mx-danger" disabled={busy || why.trim().length < 3} onClick={() => act(`/deliveries/${d.id}/cancel`, { reason: why }, 'Cancelled')}>Cancel delivery</button>
        </div>
      )}
    </div>
  );
}

function Live({ call, show, onChange, onBook }: { call: Call; show: (m: string) => void; onChange: () => void; onBook: () => void }) {
  const [items, setItems] = useState<Delivery[] | null>(null);
  const load = useCallback(async () => {
    try { setItems((await call('/deliveries?state=active&limit=100')).items); } catch (e) { show(e instanceof Error ? e.message : 'Could not load'); }
  }, [call, show]);
  useEffect(() => {
    void Promise.resolve().then(load);
    const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 10_000);
    return () => clearInterval(t);
  }, [load]);
  if (!items) return <div className="mx-center">Loading…</div>;
  if (!items.length) return (
    <div className="mx-card mx-centered">
      <p>No deliveries moving right now.</p>
      <button className="mx-primary" onClick={onBook}>Book a rider</button>
    </div>
  );
  return <div>{items.map((d) => <DeliveryCard key={d.id} d={d} call={call} show={show} onChange={() => { void load(); onChange(); }} />)}</div>;
}

function History({ call, show }: { call: Call; show: (m: string) => void }) {
  const [state, setState] = useState('');
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Delivery[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const load = useCallback(async (before?: number) => {
    try {
      const p = new URLSearchParams({ ...(state ? { state } : {}), ...(q ? { q } : {}), ...(before ? { before: String(before) } : {}) });
      const r = await call(`/deliveries?${p}`);
      setItems((prev) => (before && prev ? [...prev, ...r.items] : r.items)); setNext(r.nextBefore);
    } catch (e) { show(e instanceof Error ? e.message : 'Could not load'); }
  }, [call, state, q, show]);
  useEffect(() => { const t = setTimeout(() => { void load(); }, 250); return () => clearTimeout(t); }, [load]);
  return (
    <div>
      <div className="mx-filters">
        <select value={state} onChange={(e) => setState(e.target.value)} aria-label="Filter">
          <option value="">All</option><option value="active">Moving</option><option value="delivered">Delivered</option><option value="cancelled">Cancelled</option>
        </select>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search order, customer, phone" aria-label="Search" />
      </div>
      {!items ? <div className="mx-center">Loading…</div> : !items.length ? <div className="mx-card mx-centered">Nothing here yet.</div>
        : items.map((d) => <DeliveryCard key={d.id} d={d} call={call} show={show} onChange={() => load()} compact />)}
      {next && <button className="mx-more" onClick={() => load(next)}>Load more</button>}
    </div>
  );
}

function Money({ call, show }: { call: Call; show: (m: string) => void }) {
  const [from, setFrom] = useState(today().slice(0, 8) + '01');
  const [to, setTo] = useState(today());
  const [st, setSt] = useState<{ totals: Totals; unsettled: Totals } | null>(null);
  const [setts, setSetts] = useState<{ id: number; periodTo: string; deliveries: number; net: number; utr: string | null }[]>([]);
  const load = useCallback(async () => {
    try { setSt(await call(`/statement?from=${from}&to=${to}`)); setSetts(await call('/settlements')); }
    catch (e) { show(e instanceof Error ? e.message : 'Could not load'); }
  }, [call, from, to, show]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  const net = (t: Totals) => (t.net >= 0 ? `Bites Theory pays you ${rs(t.net)}` : `You pay Bites Theory ${rs(-t.net)}`);
  return (
    <div>
      {st && (
        <div className="mx-card mx-hero">
          <div className="mx-muted">Not settled yet</div>
          <div className="mx-big" data-neg={st.unsettled.net < 0 ? '1' : '0'}>{net(st.unsettled)}</div>
          <div className="mx-muted">{st.unsettled.deliveries} delivered · cash collected {rs(st.unsettled.codCollected)} · fees {rs(st.unsettled.fees + st.unsettled.gst)} incl. GST</div>
        </div>
      )}
      <div className="mx-card">
        <h2>Statement</h2>
        <div className="mx-filters">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
        </div>
        {st && (
          <div className="mx-kv">
            <span>Delivered</span><b>{st.totals.deliveries}</b>
            <span>Cancelled</span><b>{st.totals.cancelled}</b>
            <span>Delivery fees</span><b>{rs(st.totals.deliveryFees)}</b>
            <span>Cash fees</span><b>{rs(st.totals.codFees)}</b>
            <span>Cancel fees</span><b>{rs(st.totals.cancelFees)}</b>
            <span>GST</span><b>{rs(st.totals.gst)}</b>
            <span>Cash our riders collected for you</span><b>{rs(st.totals.codCollected)}</b>
            <span>Net</span><b>{net(st.totals)}</b>
          </div>
        )}
      </div>
      <div className="mx-card">
        <h2>Settlements</h2>
        {!setts.length ? <p className="mx-muted">None yet. Bites Theory settles with you regularly; each one appears here with its UTR.</p> : (
          <table className="mx-table">
            <thead><tr><th>Up to</th><th>Orders</th><th>Amount</th><th>UTR</th></tr></thead>
            <tbody>{setts.map((s) => (
              <tr key={s.id}><td>{s.periodTo}</td><td>{s.deliveries}</td>
                <td>{s.net >= 0 ? `received ${rs(s.net)}` : `paid ${rs(-s.net)}`}</td><td>{s.utr || '—'}</td></tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function Developers({ call, me, show, onMe }: { call: Call; me: Me; show: (m: string) => void; onMe: () => void }) {
  const [keys, setKeys] = useState<Key[]>([]);
  const [events, setEvents] = useState<Ev[]>([]);
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState(me.webhookUrl || '');
  const [secret, setSecret] = useState<{ title: string; value: string } | null>(null);
  const load = useCallback(async () => {
    try { setKeys(await call('/keys')); setEvents(await call('/webhook/events')); }
    catch (e) { show(e instanceof Error ? e.message : 'Could not load'); }
  }, [call, show]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  const api = `${API_BASE}/merchant-api/v1`;
  const doIt = async (fn: () => Promise<void>) => { try { await fn(); } catch (e) { show(e instanceof Error ? e.message : 'Could not do that'); } };

  return (
    <div>
      <div className="mx-card">
        <h2>API keys</h2>
        <p className="mx-muted">Let your POS or website book riders. A <b>test</b> key makes test deliveries that never reach a rider, so you can build safely.</p>
        <div className="mx-filters">
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label, e.g. Website" aria-label="Key label" />
          <button onClick={() => doIt(async () => { const k = await call('/keys', { method: 'POST', body: JSON.stringify({ mode: 'live', label }) }); setSecret({ title: 'Live API key', value: k.key }); setLabel(''); await load(); })}>New live key</button>
          <button onClick={() => doIt(async () => { const k = await call('/keys', { method: 'POST', body: JSON.stringify({ mode: 'test', label }) }); setSecret({ title: 'Test API key', value: k.key }); setLabel(''); await load(); })}>New test key</button>
        </div>
        {!!keys.length && (
          <table className="mx-table">
            <thead><tr><th>Key</th><th>Mode</th><th>Last used</th><th /></tr></thead>
            <tbody>{keys.map((k) => (
              <tr key={k.id} style={{ opacity: k.revokedAt ? 0.5 : 1 }}>
                <td><code>{k.prefix}…</code><div className="mx-muted">{k.label}</div></td><td>{k.mode}</td><td>{when(k.lastUsedAt)}</td>
                <td>{k.revokedAt ? 'revoked' : <button className="mx-danger" onClick={() => { if (confirm('Revoke this key? Anything using it stops at once.')) void doIt(async () => { await call(`/keys/${k.id}`, { method: 'DELETE' }); await load(); }); }}>Revoke</button>}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>

      <div className="mx-card">
        <h2>Webhook</h2>
        <p className="mx-muted">We POST each status change to your HTTPS address, signed so you know it is us.</p>
        <div className="mx-filters">
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://your-server.com/bites-theory" aria-label="Webhook URL" />
          <button onClick={() => doIt(async () => { const r = await call('/webhook', { method: 'PUT', body: JSON.stringify({ url }) }); if (r.secret) setSecret({ title: 'Webhook signing secret', value: r.secret }); else show(r.url ? 'Saved' : 'Removed'); onMe(); })}>Save</button>
          {me.webhookUrl && <button onClick={() => doIt(async () => { const r = await call('/webhook/test', { method: 'POST' }); show(r.ok ? `Test delivered (HTTP ${r.status})` : `Test failed: ${r.error}`); await load(); })}>Send test</button>}
          {me.webhookSecretSet && <button onClick={() => { if (confirm('Make a new signing secret? The old one stops working at once.')) void doIt(async () => { const r = await call('/webhook/rotate', { method: 'POST' }); setSecret({ title: 'New webhook signing secret', value: r.secret }); }); }}>New secret</button>}
        </div>
        {!!events.length && (
          <table className="mx-table">
            <thead><tr><th>Event</th><th>Order</th><th>Result</th><th /></tr></thead>
            <tbody>{events.map((e) => (
              <tr key={e.id}>
                <td>{e.event}<div className="mx-muted">{when(e.createdAt)}</div></td><td>{e.orderNumber || '—'}</td>
                <td className={e.status === 'failed' ? 'mx-bad' : ''}>{e.status}{e.attempts > 1 ? ` · ${e.attempts} tries` : ''}{e.lastError && <div className="mx-muted">{e.lastError}</div>}</td>
                <td>{['failed', 'pending'].includes(e.status) && <button onClick={() => doIt(async () => { const r = await call(`/webhook/events/${e.id}/resend`, { method: 'POST' }); show(r.ok ? 'Delivered' : `Failed: ${r.error}`); await load(); })}>Resend</button>}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>

      <div className="mx-card mx-docs">
        <h2>API in 2 minutes</h2>
        <p className="mx-muted">Base URL <code>{api}</code> · send <code>Authorization: Bearer btm_live_…</code></p>
        <h3>Price a delivery</h3>
        <pre>{`curl -X POST ${api}/quote \\
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \\
  -d '{"drop":{"lat":22.7180,"lng":75.8700},"codAmount":0}'`}</pre>
        <h3>Book a rider</h3>
        <pre>{`curl -X POST ${api}/deliveries \\
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \\
  -H "Idempotency-Key: order-1001" \\
  -d '{
    "merchantRef": "1001",
    "readyInMin": 15,
    "codAmount": 450,
    "note": "2 boxes",
    "drop": { "name": "Rahul", "phone": "9123456780",
              "address": "Flat 4B, Shanti Nagar", "landmark": "Near temple",
              "lat": 22.7180, "lng": 75.8700 }
  }'`}</pre>
        <p className="mx-muted">Same <code>Idempotency-Key</code> again → the same delivery back, never a second rider. Optional <code>pickup</code> (name, address, lat, lng, phone) for a second outlet.</p>
        <h3>Other calls</h3>
        <ul>
          <li><code>GET /deliveries/:id</code> · <code>GET /deliveries/ref/:merchantRef</code> · <code>GET /deliveries?state=active</code></li>
          <li><code>POST /deliveries/:id/ready</code> parcel packed · <code>POST /deliveries/:id/cancel</code> {`{"reason":"…"}`} before pickup</li>
          <li><code>POST /deliveries/:id/simulate</code> test key only: moves a test delivery one step</li>
          <li><code>GET /statement?from=YYYY-MM-DD&amp;to=YYYY-MM-DD</code> · <code>GET /settlements</code></li>
        </ul>
        <h3>Statuses</h3>
        <p><code>searching_rider</code> → <code>rider_assigned</code> → <code>at_pickup</code> → <code>picked_up</code> → <code>arriving</code> / <code>at_drop</code> → <code>delivered</code>, or <code>cancelled</code>.</p>
        <h3>Webhooks</h3>
        <p className="mx-muted">Events: delivery.created, rider_assigned, rider_unassigned, at_pickup, picked_up, arriving, at_drop, delivered, cancelled, issue. Reply 2xx; we retry for 24 hours otherwise. Check the signature:</p>
        <pre>{`// Node.js
const [t, v1] = req.headers['x-bt-signature'].split(',').map(p => p.split('=')[1]);
const want = crypto.createHmac('sha256', SECRET).update(t + '.' + rawBody).digest('hex');
const ok = crypto.timingSafeEqual(Buffer.from(want), Buffer.from(v1))
        && Math.abs(Date.now() / 1000 - Number(t)) < 300;`}</pre>
      </div>

      {secret && (
        <div className="mx-modal" role="dialog" aria-modal="true" aria-labelledby="mx-secret-h">
          <div className="mx-card">
            <h2 id="mx-secret-h">{secret.title}</h2>
            <p className="mx-muted">Shown once. Copy it now and keep it on your server, never in an app or web page.</p>
            <code className="mx-secret">{secret.value}</code>
            <div className="mx-acts">
              <button onClick={() => { void navigator.clipboard?.writeText(secret.value); show('Copied'); }}>Copy</button>
              <button className="mx-primary" onClick={() => setSecret(null)}>Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Account({ call, me, onToken, onSignOut }: { call: Call; me: Me; onToken: (t: string) => void; onSignOut: () => void }) {
  const [changing, setChanging] = useState(false);
  const r = me.rates;
  const example = useMemo(() => [2, 4, 6].map((km) => ({ km, fee: Math.round(r.baseFee + Math.max(0, km - r.baseKm) * r.perKmFee) })), [r]);
  return (
    <div>
      <div className="mx-card">
        <h2>{me.name}</h2>
        <div className="mx-kv">
          <span>Code</span><b>{me.code}</b>
          <span>Sign-in mobile</span><b>{me.phone}</b>
          <span>Pickup</span><b>{me.pickup.address}{me.pickup.landmark ? ` · ${me.pickup.landmark}` : ''}</b>
          <span>Rates</span><b>{rs(r.baseFee)} up to {r.baseKm} km, then {rs(r.perKmFee)}/km (max {r.maxKm} km) + {r.gstPct}% GST</b>
          <span>Examples</span><b>{example.map((e) => `${e.km} km ${rs(e.fee)}`).join(' · ')}</b>
          <span>Cash on delivery</span><b>{r.codEnabled ? `Yes, up to ${rs(r.codMax)}${r.codFeePct ? `, ${r.codFeePct}% fee` : ''}` : 'Off'}</b>
          <span>Cancel after a rider is assigned</span><b>{rs(r.cancelFee)}</b>
        </div>
        <p className="mx-muted">To change your pickup address or rates, call Bites Theory.</p>
      </div>
      {changing ? <ChangePassword call={call} onDone={(t) => { onToken(t); setChanging(false); }} /> : (
        <div className="mx-acts">
          <button onClick={() => setChanging(true)}>Change password</button>
          <button className="mx-danger" onClick={onSignOut}>Sign out</button>
        </div>
      )}
    </div>
  );
}

const CSS = `
.mx{display:flow-root;min-height:100vh;background:${C.bg};color:${C.ink};font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;font-size:14.5px;padding-bottom:40px}
.mx *{box-sizing:border-box}
.mx h1{font-size:22px;margin:4px 0 6px}.mx h2{font-size:17px;margin:0 0 8px}.mx h3{font-size:14px;margin:14px 0 6px}
.mx-center{padding:60px 16px;text-align:center;color:${C.muted}}
.mx-top{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:14px 16px;background:${C.dark};color:#fff;position:sticky;top:0;z-index:5}
.mx-eyebrow{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.green}}
.mx-brand{font-size:18px;font-weight:900}
.mx-book{padding:10px 14px;border-radius:12px;border:none;background:${C.orange};color:${C.dark};font:inherit;font-weight:900;cursor:pointer;white-space:nowrap}
.mx-tabs{display:flex;gap:6px;overflow-x:auto;padding:10px 12px;background:#fff;border-bottom:1px solid ${C.line}}
.mx-tabs button{flex-shrink:0;padding:8px 12px;border-radius:99px;border:1.5px solid ${C.line};background:#fff;font:inherit;font-weight:800;font-size:13px;color:${C.ink};cursor:pointer}
.mx-tabs button[data-on="1"]{background:${C.dark};border-color:${C.dark};color:#fff}
.mx-main{max-width:760px;margin:0 auto;padding:12px}
.mx-warn{margin:10px 12px 0;padding:10px 12px;border-radius:12px;background:${C.orangeSoft};color:${C.orangeDeep};font-weight:800;font-size:13px}
.mx-card{background:#fff;border:1px solid ${C.line};border-radius:16px;padding:14px;margin-bottom:12px}
.mx-login{max-width:400px;margin:40px auto}
.mx-centered{text-align:center}
.mx-muted{color:${C.muted};font-size:12.5px}
.mx-field{display:flex;flex-direction:column;gap:4px;margin-bottom:10px;font-size:12px;font-weight:800;color:${C.muted}}
.mx-field input,.mx-filters input,.mx-filters select,.mx-cancel input{width:100%;padding:11px 12px;border:1.5px solid ${C.line};border-radius:12px;font:inherit;font-size:15px;color:${C.ink};background:#fff}
.mx-field input:focus,.mx-filters input:focus{outline:2px solid ${C.green};outline-offset:0;border-color:${C.green}}
.mx-grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.mx-primary{display:inline-block;text-align:center;text-decoration:none;width:100%;padding:13px;border-radius:12px;border:none;background:${C.green};color:#fff;font:inherit;font-weight:900;font-size:15px;cursor:pointer;margin-top:6px}
.mx-primary:disabled{opacity:.55;cursor:not-allowed}
.mx-err{color:#a32d2d;font-weight:800;font-size:13px;margin:6px 0}
.mx-bad{color:#a32d2d}
.mx-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.mx-acts .mx-primary{width:auto;flex:1;margin:0}
.mx-acts button,.mx-filters button,.mx-more{padding:9px 13px;border-radius:10px;border:1.5px solid ${C.line};background:#fff;font:inherit;font-size:13px;font-weight:800;color:${C.ink};cursor:pointer}
.mx-danger{color:#a32d2d!important;border-color:#e6b3ad!important}
.mx-filters{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}
.mx-filters input{flex:1;min-width:140px;width:auto}
.mx-filters select{width:auto}
.mx-more{width:100%}
.mx-check{display:flex;gap:8px;align-items:center;font-size:14px;font-weight:700;margin:4px 0 8px;cursor:pointer}
.mx-cash{background:#fbfcfb;border:1.5px solid ${C.line};border-radius:12px;padding:8px 10px;margin:10px 0}
.mx-quote{margin:10px 0;padding:10px 12px;border-radius:12px;background:${C.greenSoft};font-size:14px}
.mx-quote[data-bad="1"]{background:#fdecea;color:#a32d2d}
.mx-ok{font-size:20px;font-weight:900;color:${C.greenDeep}}
.mx-otp{font-size:24px;letter-spacing:4px;background:${C.orangeSoft};padding:2px 10px;border-radius:8px}
.mx-otp-s{letter-spacing:2px}
.mx-del{background:#fff;border:1px solid ${C.line};border-radius:14px;padding:12px;margin-bottom:10px}
.mx-del-h{display:flex;justify-content:space-between;gap:10px;align-items:flex-start;margin-bottom:6px}
.mx-chip{flex-shrink:0;padding:4px 10px;border-radius:99px;font-size:12px;font-weight:800;background:#e8f0fe;color:#1a56b0}
.mx-chip[data-s="searching_rider"]{background:${C.orangeSoft};color:${C.orangeDeep}}
.mx-chip[data-s="picked_up"],.mx-chip[data-s="arriving"],.mx-chip[data-s="at_drop"]{background:${C.greenSoft};color:${C.greenDeep}}
.mx-chip[data-s="delivered"]{background:#eef1ef;color:${C.ink}}
.mx-chip[data-s="cancelled"]{background:#fdecea;color:#a32d2d}
.mx-steps{display:flex;gap:4px;margin:6px 0 8px;flex-wrap:wrap}
.mx-steps span{font-size:11px;font-weight:800;padding:4px 8px;border-radius:99px;background:#f1f4f2;color:${C.muted}}
.mx-steps span[data-on="1"]{background:${C.dark};color:#fff}
.mx-steps span[data-done="1"]{background:${C.greenSoft};color:${C.greenDeep}}
.mx-kv{display:grid;grid-template-columns:max-content 1fr;gap:5px 12px;font-size:13.5px}
.mx-kv span{color:${C.muted}}
.mx-kv a{color:${C.greenDeep}}
.mx-cancel{display:flex;flex-direction:column;gap:8px;margin-top:10px;padding-top:10px;border-top:1px dashed ${C.line}}
.mx-cancel button{padding:10px;border-radius:10px;background:#fff;border:1.5px solid #e6b3ad;font:inherit;font-weight:800;cursor:pointer}
.mx-hero{background:${C.dark};color:#fff;border:none}
.mx-hero .mx-muted{color:#b9d3c6}
.mx-big{font-size:24px;font-weight:900;margin:4px 0;color:${C.green}}
.mx-big[data-neg="1"]{color:${C.orange}}
.mx-table{width:100%;border-collapse:collapse;font-size:13px}
.mx-table th{text-align:left;color:${C.muted};padding:6px 4px;border-bottom:1.5px solid ${C.line}}
.mx-table td{padding:7px 4px;border-bottom:1px solid ${C.line};vertical-align:top}
.mx-docs pre{background:#0d1f19;color:#d8f3e2;padding:12px;border-radius:12px;overflow-x:auto;font-size:12px;line-height:1.5}
.mx-docs code{background:#f1f4f2;padding:1px 5px;border-radius:5px;font-size:12.5px}
.mx-docs pre code{background:none}
.mx-docs ul{padding-left:18px;margin:4px 0}
.mx-docs li{margin:4px 0}
.mx-modal{position:fixed;inset:0;background:rgba(13,59,46,.6);display:flex;align-items:center;justify-content:center;padding:16px;z-index:50}
.mx-modal .mx-card{max-width:440px;width:100%}
.mx-secret{display:block;word-break:break-all;background:#f4f8f5;border:1.5px dashed ${C.green};padding:12px;border-radius:10px;font-weight:800;user-select:all}
.mx-toast{position:fixed;left:16px;right:16px;bottom:18px;max-width:480px;margin:0 auto;background:${C.dark};color:#fff;padding:12px 14px;border-radius:12px;font-weight:800;text-align:center;z-index:60}
@media (max-width:520px){.mx-grid2{grid-template-columns:1fr}}
`;
