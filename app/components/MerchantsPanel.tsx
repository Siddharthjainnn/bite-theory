'use client';

/**
 * Admin → Merchants: partner cloud kitchens that book Bites Theory riders.
 * Add a kitchen (it gets a sign-in for /merchant), set its rate card, see its
 * parcels live, cancel one, check the statement and record a settlement.
 * Backend: /api/merchants (src/merchants).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { API_BASE, C } from '../lib/bite';
import PinInput, { type Pin } from './PinInput';

type Rates = {
  baseFee: number; baseKm: number; perKmFee: number; maxKm: number; codEnabled: boolean;
  codFeePct: number; codMax: number; cancelFee: number; gstPct: number;
};
type Merchant = {
  id: number; code: string; name: string; legalName: string | null; gstin: string | null; contactName: string | null;
  phone: string; email: string | null; status: 'active' | 'paused' | 'blocked';
  pickup: { address: string; landmark: string | null; lat: number; lng: number; phone: string | null };
  rates: Rates; defaultPrepMin: number; requireOtp: boolean; webhookUrl: string | null; webhookSecretSet: boolean;
  mustChangePassword: boolean; notes: string | null; createdAt: string;
  stats?: { active: number; deliveredToday: number; unsettled: number };
};
type Delivery = {
  id: number; orderNumber: string; merchantRef: string | null; merchantName: string; status: string; statusText: string;
  createdAt: string; pickedUpAt: string | null; deliveredAt: string | null; cancelledAt: string | null; cancelReason: string | null;
  drop: { name: string; phone: string; address: string }; distanceKm: number | null; codAmount: number; codCollected: number;
  fees: { delivery: number; cod: number; cancel: number; charged: number; gst: number; total: number };
  rider: { name: string; phone: string | null } | null; trackingUrl: string | null; issue: string | null; settled: boolean;
  offerStartedAt?: string | null;
};
type Key = { id: number; label: string; mode: 'live' | 'test'; prefix: string; createdBy: string; createdAt: string; lastUsedAt: string | null; revokedAt: string | null };
type Ev = { id: number; event: string; status: string; attempts: number; lastStatus: number | null; lastError: string | null; createdAt: string; orderNumber: string | null };
type Totals = { deliveries: number; cancelled: number; deliveryFees: number; codFees: number; cancelFees: number; fees: number; gst: number; codCollected: number; net: number };
type Line = { id: number; orderNumber: string; merchantRef: string | null; status: string; at: string; distanceKm: number | null; customer: string | null; fee: number; codFee: number; cancelFee: number; codCollected: number; settlementId: number | null };
type Statement = { from: string; to: string; totals: Totals; lines: Line[]; unsettled: Totals };
type Settlement = { id: number; periodTo: string; deliveries: number; fees: number; gst: number; codCollected: number; net: number; utr: string | null; note: string | null; createdBy: string | null; createdAt: string };

const rs = (n: number) => '₹' + (Math.round(Number(n || 0) * 100) / 100).toLocaleString('en-IN');
const when = (s: string | null) => (s ? new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
const today = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const monthStart = () => today().slice(0, 8) + '01';
const CHIP: Record<string, [string, string]> = {
  searching_rider: [C.orangeSoft, C.orangeDeep], rider_assigned: ['#e8f0fe', '#1a56b0'], at_pickup: ['#e8f0fe', '#1a56b0'],
  picked_up: [C.greenSoft, C.greenDeep], arriving: [C.greenSoft, C.greenDeep], at_drop: [C.greenSoft, C.greenDeep],
  delivered: ['#eef1ef', C.ink], cancelled: ['#fdecea', '#a32d2d'],
  active: [C.greenSoft, C.greenDeep], paused: [C.orangeSoft, C.orangeDeep], blocked: ['#fdecea', '#a32d2d'],
};
const Chip = ({ k, text }: { k: string; text?: string }) => {
  const [bg, fg] = CHIP[k] || ['#eef1ef', C.muted];
  return <span className="mp-chip" style={{ background: bg, color: fg, textTransform: text ? 'none' : 'capitalize' }}>{text || k.replace(/_/g, ' ')}</span>;
};

const EMPTY_FORM = {
  name: '', phone: '', contactName: '', email: '', legalName: '', gstin: '', address: '', landmark: '', pickupPhone: '',
  baseFee: '59', baseKm: '2', perKmFee: '14', maxKm: '10', codEnabled: true, codFeePct: '1', codMax: '2000',
  cancelFee: '20', gstPct: '18', defaultPrepMin: '15', requireOtp: true, notes: '',
};
type Form = typeof EMPTY_FORM;

export default function MerchantsPanel({
  adminHeaders, showToast,
}: { adminHeaders: () => Record<string, string>; showToast: (m: string) => void }) {
  const [view, setView] = useState<'list' | 'live' | 'new' | 'merchant'>('list');
  const [list, setList] = useState<Merchant[] | null>(null);
  const [m, setM] = useState<Merchant | null>(null);
  const [tab, setTab] = useState<'overview' | 'deliveries' | 'money' | 'api'>('overview');
  const [f, setF] = useState<Form>(EMPTY_FORM);
  const [pin, setPin] = useState<Pin | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [secret, setSecret] = useState<{ title: string; value: string; note: string } | null>(null);
  const [rider, setRider] = useState<{ base: number; perKm: number } | null>(null);

  const call = useCallback(async (path: string, init?: RequestInit) => {
    const r = await fetch(`${API_BASE}/merchants${path}`, {
      cache: 'no-store', ...init,
      headers: { 'Content-Type': 'application/json', ...adminHeaders(), ...(init?.headers || {}) },
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(Array.isArray(j?.message) ? j.message[0] : j?.message || 'Request failed');
    return j;
  }, [adminHeaders]);

  const loadList = useCallback(async () => {
    try { setList(await call('')); } catch (e) { showToast(e instanceof Error ? e.message : 'Could not load merchants'); }
  }, [call, showToast]);

  useEffect(() => { if (view === 'list') void Promise.resolve().then(loadList); }, [view, loadList]);
  useEffect(() => {
    fetch(`${API_BASE}/settings`, { cache: 'no-store' }).then((r) => r.json())
      .then((s) => setRider({ base: Number(s.riderBaseFare) || 0, perKm: Number(s.riderPerKmPay) || 0 }))
      .catch(() => { /* preview just hides the rider cost */ });
  }, []);

  const fillForm = (x: Merchant | null) => {
    if (!x) { setF(EMPTY_FORM); setPin(null); return; }
    setF({
      name: x.name, phone: x.phone, contactName: x.contactName || '', email: x.email || '', legalName: x.legalName || '',
      gstin: x.gstin || '', address: x.pickup.address, landmark: x.pickup.landmark || '', pickupPhone: x.pickup.phone || '',
      baseFee: String(x.rates.baseFee), baseKm: String(x.rates.baseKm), perKmFee: String(x.rates.perKmFee),
      maxKm: String(x.rates.maxKm), codEnabled: x.rates.codEnabled, codFeePct: String(x.rates.codFeePct),
      codMax: String(x.rates.codMax), cancelFee: String(x.rates.cancelFee), gstPct: String(x.rates.gstPct),
      defaultPrepMin: String(x.defaultPrepMin), requireOtp: x.requireOtp, notes: x.notes || '',
    });
    setPin({ lat: x.pickup.lat, lng: x.pickup.lng });
  };

  const open = async (id: number) => {
    try {
      const x = await call(`/${id}`);
      setM(x); fillForm(x); setTab('overview'); setView('merchant'); setErr('');
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not open'); }
  };

  const body = () => ({
    name: f.name, phone: f.phone, contactName: f.contactName, email: f.email, legalName: f.legalName, gstin: f.gstin,
    notes: f.notes, requireOtp: f.requireOtp, defaultPrepMin: Number(f.defaultPrepMin),
    pickup: pin ? { address: f.address, landmark: f.landmark, phone: f.pickupPhone || null, lat: pin.lat, lng: pin.lng } : undefined,
    rates: {
      baseFee: Number(f.baseFee), baseKm: Number(f.baseKm), perKmFee: Number(f.perKmFee), maxKm: Number(f.maxKm),
      codEnabled: f.codEnabled, codFeePct: Number(f.codFeePct), codMax: Number(f.codMax), cancelFee: Number(f.cancelFee),
      gstPct: Number(f.gstPct),
    },
  });

  const save = async () => {
    setErr('');
    if (!pin) { setErr('Set the kitchen\'s map pin.'); return; }
    setBusy(true);
    try {
      if (view === 'new') {
        const r = await call('', { method: 'POST', body: JSON.stringify(body()) });
        setSecret({
          title: `${r.merchant.name} is added`,
          value: r.tempPassword,
          note: `Sign-in for ${location.origin}/merchant · phone ${r.merchant.phone}. They must change this password the first time.`,
        });
        setM(r.merchant); fillForm(r.merchant); setView('merchant'); setTab('overview');
      } else if (m) {
        const r = await call(`/${m.id}`, { method: 'PATCH', body: JSON.stringify(body()) });
        setM(r); fillForm(r); showToast('Saved');
      }
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not save'); }
    setBusy(false);
  };

  const setStatus = async (status: Merchant['status']) => {
    if (!m) return;
    if (status === 'blocked' && !confirm(`Block ${m.name}? Their dashboard and API keys stop working at once.`)) return;
    try { const r = await call(`/${m.id}`, { method: 'PATCH', body: JSON.stringify({ status }) }); setM(r); showToast(`Now ${status}`); }
    catch (e) { showToast(e instanceof Error ? e.message : 'Could not change'); }
  };

  const resetPassword = async () => {
    if (!m || !confirm(`Make a new temporary password for ${m.name}? Their current sessions sign out.`)) return;
    try {
      const r = await call(`/${m.id}/password`, { method: 'POST' });
      setSecret({ title: 'New temporary password', value: r.tempPassword, note: `Phone ${m.phone}. They must change it on first sign-in.` });
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not reset'); }
  };

  /* what one parcel earns vs what the rider gets, at a few distances */
  const preview = useMemo(() => {
    const base = Number(f.baseFee) || 0, bkm = Number(f.baseKm) || 0, per = Number(f.perKmFee) || 0;
    return [1.5, 3, 5, 8].map((km) => {
      const fee = Math.round(base + Math.max(0, km - bkm) * per);
      const cost = rider ? Math.round((rider.base + km * rider.perKm) * 100) / 100 : null;
      return { km, fee, cost, margin: cost != null ? Math.round((fee - cost) * 100) / 100 : null };
    });
  }, [f.baseFee, f.baseKm, f.perKmFee, rider]);

  return (
    <div className="mp">
      <style>{CSS}</style>
      <div className="mp-top">
        <div>
          <h2>Merchants</h2>
          <p>Partner kitchens that book your riders. They sign in at <b>/merchant</b> or call the API.</p>
        </div>
        <div className="mp-tabs">
          <button data-on={view === 'list' || view === 'merchant' || view === 'new' ? '1' : '0'} onClick={() => setView('list')}>Kitchens</button>
          <button data-on={view === 'live' ? '1' : '0'} onClick={() => setView('live')}>Live parcels</button>
        </div>
      </div>

      {view === 'list' && (
        <>
          <button className="mp-primary" onClick={() => { fillForm(null); setM(null); setErr(''); setView('new'); }}>+ Add a kitchen</button>
          {!list ? <div className="mp-empty">Loading…</div> : !list.length ? (
            <div className="mp-empty">No partner kitchens yet. Add the first one: it gets a sign-in to book your riders.</div>
          ) : (
            <div className="mp-grid">
              {list.map((x) => (
                <button key={x.id} className="mp-card" onClick={() => open(x.id)}>
                  <div className="mp-card-h"><b>{x.name}</b><Chip k={x.status} /></div>
                  <div className="mp-muted">{x.code} · {x.phone}{x.contactName ? ` · ${x.contactName}` : ''}</div>
                  <div className="mp-muted mp-ellipsis">{x.pickup.address}</div>
                  <div className="mp-stats">
                    <span><b>{x.stats?.active ?? 0}</b> moving</span>
                    <span><b>{x.stats?.deliveredToday ?? 0}</b> delivered today</span>
                    <span><b>{x.stats?.unsettled ?? 0}</b> to settle</span>
                  </div>
                  <div className="mp-muted">{rs(x.rates.baseFee)} up to {x.rates.baseKm} km, then {rs(x.rates.perKmFee)}/km</div>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {view === 'live' && <LiveParcels call={call} showToast={showToast} />}

      {(view === 'new' || view === 'merchant') && (
        <div>
          <button className="mp-back" onClick={() => setView('list')}>← All kitchens</button>
          {view === 'merchant' && m && (
            <div className="mp-head">
              <div><h3>{m.name}</h3><div className="mp-muted">{m.code} · signs in with {m.phone}</div></div>
              <Chip k={m.status} />
            </div>
          )}
          {view === 'merchant' && m && (
            <div className="mp-tabs mp-subtabs">
              {(['overview', 'deliveries', 'money', 'api'] as const).map((t) => (
                <button key={t} data-on={tab === t ? '1' : '0'} onClick={() => setTab(t)}>
                  {{ overview: 'Details & rates', deliveries: 'Deliveries', money: 'Statement', api: 'API & webhooks' }[t]}
                </button>
              ))}
            </div>
          )}

          {(view === 'new' || tab === 'overview') && (
            <div className="mp-cols">
              <section className="mp-box">
                <h4>Kitchen</h4>
                <Field label="Brand name" v={f.name} on={(v) => setF({ ...f, name: v })} />
                <Field label="Sign-in mobile (10 digits)" v={f.phone} on={(v) => setF({ ...f, phone: v })} inputMode="numeric" />
                <Field label="Contact person" v={f.contactName} on={(v) => setF({ ...f, contactName: v })} />
                <Field label="Email (optional)" v={f.email} on={(v) => setF({ ...f, email: v })} />
                <Field label="Legal name (for invoices)" v={f.legalName} on={(v) => setF({ ...f, legalName: v })} />
                <Field label="GSTIN (optional)" v={f.gstin} on={(v) => setF({ ...f, gstin: v.toUpperCase() })} />
                <h4>Pickup</h4>
                <Field label="Pickup address" v={f.address} on={(v) => setF({ ...f, address: v })} />
                <Field label="Landmark" v={f.landmark} on={(v) => setF({ ...f, landmark: v })} />
                <Field label="Kitchen phone for riders" v={f.pickupPhone} on={(v) => setF({ ...f, pickupPhone: v })} inputMode="numeric" />
                <PinInput value={pin} onChange={setPin} label="Kitchen pin"
                  onAddress={(a) => { if (!f.address) setF((p) => ({ ...p, address: a })); }} />
              </section>
              <section className="mp-box">
                <h4>Rate card (before GST)</h4>
                <div className="mp-row3">
                  <Field label="Base fee ₹" v={f.baseFee} on={(v) => setF({ ...f, baseFee: v })} inputMode="decimal" />
                  <Field label="covers km" v={f.baseKm} on={(v) => setF({ ...f, baseKm: v })} inputMode="decimal" />
                  <Field label="then ₹ per km" v={f.perKmFee} on={(v) => setF({ ...f, perKmFee: v })} inputMode="decimal" />
                </div>
                <div className="mp-row3">
                  <Field label="Max distance km" v={f.maxKm} on={(v) => setF({ ...f, maxKm: v })} inputMode="decimal" />
                  <Field label="Cancel fee ₹" v={f.cancelFee} on={(v) => setF({ ...f, cancelFee: v })} inputMode="decimal" />
                  <Field label="GST %" v={f.gstPct} on={(v) => setF({ ...f, gstPct: v })} inputMode="decimal" />
                </div>
                <label className="mp-check"><input type="checkbox" checked={f.codEnabled} onChange={(e) => setF({ ...f, codEnabled: e.target.checked })} /> Riders may collect cash for this kitchen</label>
                {f.codEnabled && (
                  <div className="mp-row3">
                    <Field label="Cash fee %" v={f.codFeePct} on={(v) => setF({ ...f, codFeePct: v })} inputMode="decimal" />
                    <Field label="Max cash ₹" v={f.codMax} on={(v) => setF({ ...f, codMax: v })} inputMode="decimal" />
                    <span />
                  </div>
                )}
                <div className="mp-row3">
                  <Field label="Usual packing time (min)" v={f.defaultPrepMin} on={(v) => setF({ ...f, defaultPrepMin: v })} inputMode="numeric" />
                  <span /><span />
                </div>
                <label className="mp-check"><input type="checkbox" checked={f.requireOtp} onChange={(e) => setF({ ...f, requireOtp: e.target.checked })} /> Customer gives a 4-digit code to the rider</label>
                <table className="mp-table mp-preview">
                  <thead><tr><th>Distance</th><th>Kitchen pays</th><th>Rider gets</th><th>You keep</th></tr></thead>
                  <tbody>
                    {preview.map((p) => (
                      <tr key={p.km}>
                        <td>{p.km} km</td><td>{rs(p.fee)}</td><td>{p.cost != null ? rs(p.cost) : '—'}</td>
                        <td style={{ color: p.margin != null && p.margin < 8 ? '#a32d2d' : C.greenDeep, fontWeight: 800 }}>
                          {p.margin != null ? rs(p.margin) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mp-muted">Rider pay uses your rider rate card (base + per km); peak, rain and target bonuses come on top, so keep a margin. GST is added on the kitchen&apos;s bill.</p>
                <Field label="Private notes" v={f.notes} on={(v) => setF({ ...f, notes: v })} />
                {err && <div className="mp-err" role="alert">{err}</div>}
                <button className="mp-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : view === 'new' ? 'Add kitchen & make sign-in' : 'Save changes'}</button>
                {view === 'merchant' && m && (
                  <div className="mp-access">
                    <h4>Access</h4>
                    <div className="mp-acts">
                      {m.status !== 'active' && <button onClick={() => setStatus('active')}>Make active</button>}
                      {m.status !== 'paused' && <button onClick={() => setStatus('paused')}>Pause new bookings</button>}
                      {m.status !== 'blocked' && <button className="mp-danger" onClick={() => setStatus('blocked')}>Block</button>}
                      <button onClick={resetPassword}>New temporary password</button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}

          {view === 'merchant' && m && tab === 'deliveries' && <Deliveries call={call} merchantId={m.id} showToast={showToast} />}
          {view === 'merchant' && m && tab === 'money' && <Money call={call} merchant={m} showToast={showToast} />}
          {view === 'merchant' && m && tab === 'api' && (
            <ApiTab call={call} merchant={m} showToast={showToast} onSecret={setSecret} onMerchant={(x) => setM(x)} />
          )}
        </div>
      )}

      {secret && (
        <div className="mp-modal" role="dialog" aria-modal="true" aria-labelledby="mp-secret-h">
          <div className="mp-modal-c">
            <h4 id="mp-secret-h">{secret.title}</h4>
            <p className="mp-muted">Shown once. Copy it now and share it privately.</p>
            <code className="mp-secret">{secret.value}</code>
            <p className="mp-muted">{secret.note}</p>
            <div className="mp-acts">
              <button onClick={() => { void navigator.clipboard?.writeText(secret.value); showToast('Copied'); }}>Copy</button>
              <button className="mp-primary" onClick={() => setSecret(null)}>Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, v, on, inputMode }: { label: string; v: string; on: (v: string) => void; inputMode?: 'numeric' | 'decimal' }) {
  return (
    <label className="mp-field">
      <span>{label}</span>
      <input value={v} onChange={(e) => on(e.target.value)} inputMode={inputMode} />
    </label>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- JSON from our own API, typed at each use
type Call = (path: string, init?: RequestInit) => Promise<any>;

function CancelBox({ call, d, onDone, showToast }: { call: Call; d: Delivery; onDone: () => void; showToast: (m: string) => void }) {
  const [why, setWhy] = useState('');
  const [waive, setWaive] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className="mp-cancel">
      <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why cancel? (the kitchen sees this)" aria-label="Cancel reason" />
      {d.rider && <label className="mp-check"><input type="checkbox" checked={waive} onChange={(e) => setWaive(e.target.checked)} /> Waive the kitchen&apos;s cancel fee</label>}
      <button className="mp-danger" disabled={busy || why.trim().length < 3} onClick={async () => {
        setBusy(true);
        try { await call(`/deliveries/${d.id}/cancel`, { method: 'POST', body: JSON.stringify({ reason: why, waiveFee: waive }) }); showToast('Cancelled'); onDone(); }
        catch (e) { showToast(e instanceof Error ? e.message : 'Could not cancel'); }
        setBusy(false);
      }}>Cancel this delivery</button>
    </div>
  );
}

function DeliveryRow({ d, call, onChanged, showToast, showMerchant }: {
  d: Delivery; call: Call; onChanged: () => void; showToast: (m: string) => void; showMerchant?: boolean;
}) {
  const [openRow, setOpenRow] = useState(false);
  const live = !['delivered', 'cancelled'].includes(d.status);
  return (
    <div className="mp-del" data-open={openRow ? '1' : '0'}>
      <button className="mp-del-h" onClick={() => setOpenRow((v) => !v)} aria-expanded={openRow}>
        <span className="mp-del-main">
          <b>{d.orderNumber}</b>{d.merchantRef && <span className="mp-muted"> · {d.merchantRef}</span>}
          {showMerchant && <span className="mp-muted"> · {d.merchantName}</span>}
          <span className="mp-muted mp-block">{d.drop.name} · {d.drop.address}</span>
        </span>
        <span className="mp-del-side">
          <Chip k={d.status} text={d.statusText} />
          <span className="mp-muted">{live ? `booked ${when(d.createdAt)}` : when(d.deliveredAt || d.cancelledAt)}</span>
        </span>
      </button>
      {openRow && (
        <div className="mp-del-b">
          <div className="mp-kv">
            <span>Rider</span><b>{d.rider ? `${d.rider.name}${d.rider.phone ? ` · ${d.rider.phone}` : ''}` : 'Not yet'}</b>
            <span>Distance</span><b>{d.distanceKm != null ? `${d.distanceKm} km` : '—'}</b>
            <span>Cash to collect</span><b>{d.codAmount ? rs(d.codAmount) : 'Prepaid'}{d.codCollected ? ` · collected ${rs(d.codCollected)}` : ''}</b>
            <span>Kitchen pays</span><b>{rs(d.fees.total)} <span className="mp-muted">({rs(d.fees.charged)} + GST {rs(d.fees.gst)})</span></b>
            <span>Booked</span><b>{when(d.createdAt)}</b>
            {d.pickedUpAt && <><span>Picked up</span><b>{when(d.pickedUpAt)}</b></>}
            {d.cancelReason && <><span>Cancelled</span><b>{d.cancelReason}</b></>}
            {d.issue && <><span>Rider reported</span><b style={{ color: '#a32d2d' }}>{d.issue}</b></>}
            <span>Customer</span><b>{d.drop.name} · {d.drop.phone}</b>
            <span>Settled</span><b>{d.settled ? 'Yes' : 'Not yet'}</b>
          </div>
          <div className="mp-acts">
            {d.trackingUrl && <a href={d.trackingUrl} target="_blank" rel="noopener noreferrer">Tracking page ↗</a>}
          </div>
          {live && <CancelBox call={call} d={d} onDone={onChanged} showToast={showToast} />}
        </div>
      )}
    </div>
  );
}

function LiveParcels({ call, showToast }: { call: Call; showToast: (m: string) => void }) {
  const [rows, setRows] = useState<Delivery[] | null>(null);
  const load = useCallback(async () => {
    try { setRows(await call('/live')); } catch (e) { showToast(e instanceof Error ? e.message : 'Could not load'); }
  }, [call, showToast]);
  useEffect(() => {
    void Promise.resolve().then(load);
    const t = setInterval(() => { void load(); }, 15_000);
    return () => clearInterval(t);
  }, [load]);
  if (!rows) return <div className="mp-empty">Loading…</div>;
  const waiting = rows.filter((r) => r.status === 'searching_rider');
  return (
    <div>
      <div className="mp-stats mp-stats-big">
        <span><b>{rows.length}</b> partner parcels moving</span>
        <span style={{ color: waiting.length ? C.orangeDeep : undefined }}><b>{waiting.length}</b> still need a rider</span>
      </div>
      {!rows.length ? <div className="mp-empty">No partner parcels moving right now.</div>
        : rows.map((d) => <DeliveryRow key={d.id} d={d} call={call} onChanged={load} showToast={showToast} showMerchant />)}
      <p className="mp-muted">Riders are rung for these like your own orders (Admin → Delivery shows them too). They never appear on the kitchen&apos;s Live Orders.</p>
    </div>
  );
}

function Deliveries({ call, merchantId, showToast }: { call: Call; merchantId: number; showToast: (m: string) => void }) {
  const [state, setState] = useState('');
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Delivery[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const load = useCallback(async (before?: number) => {
    try {
      const p = new URLSearchParams({ ...(state ? { state } : {}), ...(q ? { q } : {}), ...(before ? { before: String(before) } : {}) });
      const r = await call(`/${merchantId}/deliveries?${p}`);
      setItems((prev) => (before && prev ? [...prev, ...r.items] : r.items));
      setNext(r.nextBefore);
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not load'); }
  }, [call, merchantId, state, q, showToast]);
  useEffect(() => { void Promise.resolve().then(() => load()); }, [load]);
  return (
    <div>
      <div className="mp-filters">
        <select value={state} onChange={(e) => setState(e.target.value)} aria-label="Filter">
          <option value="">All</option><option value="active">Moving</option><option value="delivered">Delivered</option><option value="cancelled">Cancelled</option>
        </select>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Order no., their ref, customer, phone" aria-label="Search" />
      </div>
      {!items ? <div className="mp-empty">Loading…</div> : !items.length ? <div className="mp-empty">No deliveries.</div>
        : items.map((d) => <DeliveryRow key={d.id} d={d} call={call} onChanged={() => load()} showToast={showToast} />)}
      {next && <button className="mp-more" onClick={() => load(next)}>Load more</button>}
    </div>
  );
}

function Money({ call, merchant, showToast }: { call: Call; merchant: Merchant; showToast: (m: string) => void }) {
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const [st, setSt] = useState<Statement | null>(null);
  const [setts, setSetts] = useState<Settlement[]>([]);
  const [upTo, setUpTo] = useState(today());
  const [utr, setUtr] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      setSt(await call(`/${merchant.id}/statement?from=${from}&to=${to}`));
      setSetts(await call(`/${merchant.id}/settlements`));
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not load'); }
  }, [call, merchant.id, from, to, showToast]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const csv = () => {
    if (!st) return;
    const head = ['Order', 'Their ref', 'Status', 'Finished', 'Km', 'Customer', 'Delivery fee', 'Cash fee', 'Cancel fee', 'Cash collected'];
    const rows = st.lines.map((l) => [l.orderNumber, l.merchantRef || '', l.status, new Date(l.at).toISOString(), l.distanceKm ?? '', l.customer || '', l.fee, l.codFee, l.cancelFee, l.codCollected]);
    const esc = (v: unknown) => `"${String(v).replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`;
    const blob = new Blob([[head, ...rows].map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `${merchant.code}-statement-${from}-to-${to}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const settle = async () => {
    if (!st) return;
    const u = st.unsettled;
    const dir = u.net >= 0 ? `you pay ${merchant.name} ${rs(u.net)}` : `${merchant.name} pays you ${rs(-u.net)}`;
    if (!confirm(`Settle everything finished up to ${upTo}? (Currently unsettled overall: ${dir}.)`)) return;
    setBusy(true);
    try {
      const s = await call(`/${merchant.id}/settlements`, { method: 'POST', body: JSON.stringify({ upTo, utr, note }) });
      showToast(`Settlement #${s.id} recorded: net ${rs(s.net)}`);
      setUtr(''); setNote(''); await load();
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not settle'); }
    setBusy(false);
  };


  return (
    <div className="mp-cols">
      <section className="mp-box">
        <h4>Statement</h4>
        <div className="mp-filters">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
          <button onClick={csv} disabled={!st?.lines.length}>Download CSV</button>
        </div>
        {st ? <TotalsView t={st.totals} /> : <div className="mp-empty">Loading…</div>}
        {st && !!st.lines.length && (
          <table className="mp-table">
            <thead><tr><th>Order</th><th>Status</th><th>Fee</th><th>Cash</th></tr></thead>
            <tbody>
              {st.lines.map((l) => (
                <tr key={l.id}>
                  <td>{l.orderNumber}<div className="mp-muted">{when(l.at)}</div></td>
                  <td>{l.status}{l.settlementId ? <div className="mp-muted">settled #{l.settlementId}</div> : null}</td>
                  <td>{rs(l.fee + l.codFee + l.cancelFee)}</td>
                  <td>{l.codCollected ? rs(l.codCollected) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className="mp-box">
        <h4>Not settled yet (all dates)</h4>
        {st ? <TotalsView t={st.unsettled} /> : null}
        <h4>Record a settlement</h4>
        <p className="mp-muted">Pay (or collect) the net by UPI / bank first, then record it here with the UTR. Every finished delivery up to the date is marked settled.</p>
        <label className="mp-field"><span>Up to (India date)</span><input type="date" value={upTo} onChange={(e) => setUpTo(e.target.value)} /></label>
        <Field label="UTR / reference" v={utr} on={setUtr} />
        <Field label="Note" v={note} on={setNote} />
        <button className="mp-primary" disabled={busy || !st?.unsettled.deliveries && !st?.unsettled.cancelled} onClick={settle}>
          {busy ? 'Recording…' : 'Record settlement'}
        </button>
        <h4>Past settlements</h4>
        {!setts.length ? <div className="mp-muted">None yet.</div> : (
          <table className="mp-table">
            <thead><tr><th>#</th><th>Up to</th><th>Net</th><th>UTR</th></tr></thead>
            <tbody>
              {setts.map((s) => (
                <tr key={s.id}>
                  <td>{s.id}</td><td>{s.periodTo}<div className="mp-muted">{s.deliveries} orders</div></td>
                  <td style={{ color: s.net >= 0 ? C.greenDeep : '#a32d2d' }}>{s.net >= 0 ? `paid ${rs(s.net)}` : `received ${rs(-s.net)}`}</td>
                  <td>{s.utr || '—'}<div className="mp-muted">{s.createdBy}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function TotalsView({ t }: { t: Totals }) {
  return (
    <div className="mp-kv">
      <span>Delivered</span><b>{t.deliveries}</b>
      <span>Cancelled</span><b>{t.cancelled}</b>
      <span>Delivery fees</span><b>{rs(t.deliveryFees)}</b>
      <span>Cash fees</span><b>{rs(t.codFees)}</b>
      <span>Cancel fees</span><b>{rs(t.cancelFees)}</b>
      <span>GST on fees</span><b>{rs(t.gst)}</b>
      <span>Cash riders collected</span><b>{rs(t.codCollected)}</b>
      <span>Net</span>
      <b style={{ color: t.net >= 0 ? C.greenDeep : '#a32d2d' }}>{t.net >= 0 ? `You pay the kitchen ${rs(t.net)}` : `Kitchen pays you ${rs(-t.net)}`}</b>
    </div>
  );
}

function ApiTab({ call, merchant, showToast, onSecret, onMerchant }: {
  call: Call; merchant: Merchant; showToast: (m: string) => void;
  onSecret: (s: { title: string; value: string; note: string }) => void; onMerchant: (m: Merchant) => void;
}) {
  const [keys, setKeys] = useState<Key[]>([]);
  const [events, setEvents] = useState<Ev[]>([]);
  const [url, setUrl] = useState(merchant.webhookUrl || '');
  const [label, setLabel] = useState('');
  const load = useCallback(async () => {
    try { setKeys(await call(`/${merchant.id}/keys`)); setEvents(await call(`/${merchant.id}/webhook/events`)); }
    catch (e) { showToast(e instanceof Error ? e.message : 'Could not load'); }
  }, [call, merchant.id, showToast]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const makeKey = async (mode: 'live' | 'test') => {
    try {
      const k = await call(`/${merchant.id}/keys`, { method: 'POST', body: JSON.stringify({ mode, label }) });
      onSecret({ title: `${mode === 'live' ? 'Live' : 'Test'} API key`, value: k.key, note: 'Send as "Authorization: Bearer <key>". Test keys make test deliveries that never reach a rider.' });
      setLabel(''); await load();
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not create'); }
  };
  const revoke = async (k: Key) => {
    if (!confirm(`Revoke ${k.prefix}…? Anything using it stops working at once.`)) return;
    try { await call(`/${merchant.id}/keys/${k.id}`, { method: 'DELETE' }); await load(); }
    catch (e) { showToast(e instanceof Error ? e.message : 'Could not revoke'); }
  };
  const saveUrl = async () => {
    try {
      const r = await call(`/${merchant.id}/webhook`, { method: 'PUT', body: JSON.stringify({ url }) });
      if (r.secret) onSecret({ title: 'Webhook signing secret', value: r.secret, note: 'Verify X-BT-Signature with this. The kitchen can rotate it from their dashboard.' });
      else showToast(r.url ? 'Webhook saved' : 'Webhook removed');
      onMerchant({ ...merchant, webhookUrl: r.url, webhookSecretSet: merchant.webhookSecretSet || !!r.secret });
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not save'); }
  };
  const test = async () => {
    try {
      const r = await call(`/${merchant.id}/webhook/test`, { method: 'POST' });
      showToast(r.ok ? `Delivered (HTTP ${r.status})` : `Failed: ${r.error}`); await load();
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not send'); }
  };

  return (
    <div className="mp-cols">
      <section className="mp-box">
        <h4>API keys</h4>
        <p className="mp-muted">Kitchens usually make their own keys from their dashboard. Only the first characters are kept; the key is shown once.</p>
        <div className="mp-filters">
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label, e.g. Petpooja POS" aria-label="Key label" />
          <button onClick={() => makeKey('live')}>New live key</button>
          <button onClick={() => makeKey('test')}>New test key</button>
        </div>
        {!keys.length ? <div className="mp-muted">No keys.</div> : (
          <table className="mp-table">
            <thead><tr><th>Key</th><th>Mode</th><th>Last used</th><th /></tr></thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k.id} style={{ opacity: k.revokedAt ? 0.5 : 1 }}>
                  <td><code>{k.prefix}…</code><div className="mp-muted">{k.label} · {k.createdBy}</div></td>
                  <td>{k.mode}</td><td>{when(k.lastUsedAt)}</td>
                  <td>{k.revokedAt ? 'revoked' : <button className="mp-danger" onClick={() => revoke(k)}>Revoke</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className="mp-box">
        <h4>Webhook</h4>
        <p className="mp-muted">We POST every status change to this HTTPS address, signed with the kitchen&apos;s secret.</p>
        <div className="mp-filters">
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://their-server.com/bites-theory" aria-label="Webhook URL" />
          <button onClick={saveUrl}>Save</button>
          {merchant.webhookUrl && <button onClick={test}>Send test</button>}
        </div>
        <div className="mp-muted">Secret: {merchant.webhookSecretSet ? 'set ✓' : 'made when a URL is first saved'}</div>
        <h4>Recent events</h4>
        {!events.length ? <div className="mp-muted">None yet.</div> : (
          <table className="mp-table">
            <thead><tr><th>Event</th><th>Order</th><th>Result</th></tr></thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td>{e.event}<div className="mp-muted">{when(e.createdAt)}</div></td>
                  <td>{e.orderNumber || '—'}</td>
                  <td style={{ color: e.status === 'sent' ? C.greenDeep : e.status === 'failed' ? '#a32d2d' : C.muted }}>
                    {e.status}{e.attempts > 1 ? ` · ${e.attempts} tries` : ''}{e.lastError ? <div className="mp-muted">{e.lastError}</div> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

const CSS = `
.mp{font-size:14px;color:${C.ink}}
.mp h2{margin:0;font-size:22px}.mp h3{margin:0;font-size:19px}.mp h4{margin:14px 0 8px;font-size:14px}
.mp-top{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;margin-bottom:14px}
.mp-top p{margin:4px 0 0;color:${C.muted};font-size:13px}
.mp-tabs{display:flex;gap:6px;flex-wrap:wrap}
.mp-tabs button{padding:8px 13px;border-radius:99px;border:1.5px solid ${C.line};background:#fff;font:inherit;font-weight:800;font-size:13px;cursor:pointer;color:${C.ink}}
.mp-tabs button[data-on="1"]{background:${C.dark};color:#fff;border-color:${C.dark}}
.mp-subtabs{margin:10px 0 12px}
.mp-primary{padding:10px 16px;border-radius:12px;border:none;background:${C.green};color:#fff;font:inherit;font-weight:900;cursor:pointer;margin:6px 0}
.mp-primary:disabled{opacity:.6}
.mp-back{border:none;background:none;color:${C.greenDeep};font:inherit;font-weight:800;cursor:pointer;padding:4px 0;margin-bottom:6px}
.mp-head{display:flex;justify-content:space-between;align-items:center;gap:10px}
.mp-empty{padding:28px 12px;text-align:center;color:${C.muted};background:#fff;border:1.5px dashed ${C.line};border-radius:14px;margin:10px 0}
.mp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:10px;margin-top:10px}
.mp-card{text-align:left;background:#fff;border:1.5px solid ${C.line};border-radius:14px;padding:12px;font:inherit;color:inherit;cursor:pointer;display:flex;flex-direction:column;gap:4px}
.mp-card:hover{border-color:${C.green}}
.mp-card-h{display:flex;justify-content:space-between;gap:8px;align-items:center;font-size:15px}
.mp-muted{color:${C.muted};font-size:12.5px}
.mp-block{display:block}
.mp-ellipsis{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mp-stats{display:flex;gap:12px;flex-wrap:wrap;font-size:12.5px;margin:4px 0}
.mp-stats-big{font-size:14px;margin:4px 0 10px}
.mp-chip{display:inline-block;padding:3px 9px;border-radius:99px;font-size:11.5px;font-weight:800;white-space:nowrap}
.mp-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px;align-items:start}
.mp-box{background:#fff;border:1.5px solid ${C.line};border-radius:14px;padding:12px 14px}
.mp-box h4:first-child{margin-top:0}
.mp-field{display:flex;flex-direction:column;gap:3px;margin-bottom:8px;font-size:12px;font-weight:700;color:${C.muted}}
.mp-field input,.mp-filters input,.mp-filters select,.mp-cancel input{padding:9px 10px;border:1.5px solid ${C.line};border-radius:10px;font:inherit;font-size:14px;color:${C.ink};background:#fff;min-width:0}
.mp-row3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}
.mp-row3>*{min-width:0}
.mp-field input{width:100%;box-sizing:border-box}
.mp-check{display:flex;gap:8px;align-items:center;font-size:13px;margin:6px 0 8px;cursor:pointer}
.mp-table{width:100%;border-collapse:collapse;font-size:12.5px;margin:6px 0}
.mp-table th{text-align:left;color:${C.muted};font-weight:800;padding:6px 4px;border-bottom:1.5px solid ${C.line}}
.mp-table td{padding:7px 4px;border-bottom:1px solid ${C.line};vertical-align:top}
.mp-preview td,.mp-preview th{text-align:right}.mp-preview td:first-child,.mp-preview th:first-child{text-align:left}
.mp-err{color:#a32d2d;font-weight:800;font-size:13px;margin:6px 0}
.mp-acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.mp-acts button,.mp-acts a,.mp-filters button,.mp-more{padding:8px 12px;border-radius:10px;border:1.5px solid ${C.line};background:#fff;font:inherit;font-size:12.5px;font-weight:800;cursor:pointer;color:${C.ink};text-decoration:none}
.mp-danger{color:#a32d2d!important;border-color:#e6b3ad!important;background:#fff}
.mp-access{border-top:1px dashed ${C.line};margin-top:12px}
.mp-filters{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 10px}
.mp-filters input{flex:1;min-width:150px}
.mp-del{background:#fff;border:1.5px solid ${C.line};border-radius:12px;margin-bottom:8px}
.mp-del[data-open="1"]{border-color:${C.green}}
.mp-del-h{display:flex;justify-content:space-between;gap:10px;width:100%;padding:10px 12px;background:none;border:none;font:inherit;color:inherit;text-align:left;cursor:pointer}
.mp-del-main{min-width:0}.mp-del-main .mp-block{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:48vw}
.mp-del-side{display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0}
.mp-del-b{padding:0 12px 12px}
.mp-kv{display:grid;grid-template-columns:max-content 1fr;gap:5px 12px;font-size:13px}
.mp-kv span{color:${C.muted}}
.mp-cancel{display:flex;flex-direction:column;gap:6px;margin-top:10px;padding-top:10px;border-top:1px dashed ${C.line}}
.mp-cancel button{padding:9px;border-radius:10px;border:1.5px solid #e6b3ad;background:#fff;font:inherit;font-weight:800;cursor:pointer}
.mp-more{width:100%;margin-top:4px}
.mp-modal{position:fixed;inset:0;background:rgba(13,59,46,.55);display:flex;align-items:center;justify-content:center;z-index:90;padding:16px}
.mp-modal-c{background:#fff;border-radius:16px;padding:18px;max-width:440px;width:100%}
.mp-secret{display:block;word-break:break-all;background:#f4f8f5;border:1.5px dashed ${C.green};padding:12px;border-radius:10px;font-size:15px;font-weight:800;margin:8px 0;user-select:all}
@media (max-width:520px){.mp-row3{grid-template-columns:1fr 1fr}}
`;
