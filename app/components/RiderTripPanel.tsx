'use client';

/**
 * RiderTripPanel — the rider's run, in drop order (PRD: Rider app changes).
 *
 *  - Shift toggle: only online riders are offered trips.
 *  - The current trip: numbered stops, each with Navigate (Google Maps at the
 *    pin), Call, cash to collect, and whether it is delivered.
 *  - "Picked up all": one tap at the kitchen takes every bag out for delivery.
 *  - What is queued next, so the rider knows to come straight back.
 *
 * At the customer, a cash order offers "Cash received" or "Pay by UPI QR"
 * (the page's doorstep QR); both end in the same 4-digit OTP check. The order
 * cards below keep the same buttons.
 */

import { useCallback, useEffect, useState } from 'react';
import { C, money } from '../lib/bite';
import BrandBadge from './BrandBadge';

export type TripStop = {
  seq: number; orderId: number; orderNumber: string; status: string;
  /** multi-brand: which brand's bag this is */
  brand?: string | null;
  customerName: string; customerMobile: string | null;
  address: string | null; landmark: string | null; instructions: string | null;
  lat: number | null; lng: number | null; cashToCollect: number; deliveredAt: string | null;
  /* journey: when the rider reached the store / this customer; a reported problem */
  atStoreAt?: string | null; atCustomerAt?: string | null; issue?: string | null;
  /* a partner kitchen's parcel: whose it is, and the kitchen's note about it */
  merchantName?: string | null; parcelNote?: string | null;
};
export type PickupPoint = {
  name: string; address: string | null; lat: number | null; lng: number | null; mapsUrl: string | null;
  phone?: string | null; merchantId?: number | null;
};
export type RiderTrip = {
  shiftStatus: 'online' | 'offline';
  trip: { id: number; status: 'planned' | 'picked_up' | 'done' | 'cancelled'; stops: TripStop[]; atStoreAt?: string | null } | null;
  next: { id: number; orders: number } | null;
  /** where to collect the trip's bags */
  pickup?: PickupPoint | null;
  /** minutes to wait for a customer who doesn't answer */
  customerWaitMin?: number;
};

/* Riders drive roads, not straight lines: the live gap from the phone is the
   straight line × the city's detour factor (same 1.4 the server uses), shown
   as "~" because it is an estimate until Maps has the route. */
const ROAD_FACTOR = 1.4;
const kmBetween = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const R = 6371, rad = (d: number) => (d * Math.PI) / 180;
  const x = Math.sin(rad(b.lat - a.lat) / 2) ** 2
    + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x)) * ROAD_FACTOR;
};
const ISSUES: { kind: string; label: string }[] = [
  { kind: 'wrong_address', label: 'Wrong / unclear address' },
  { kind: 'damaged', label: 'Food damaged or spilled' },
  { kind: 'other', label: 'Other problem' },
];

const navUrl = (s: TripStop) =>
  s.lat != null && s.lng != null
    ? `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}&travelmode=driving`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.address || '')}`;

export default function RiderTripPanel({
  api, onChanged, refreshKey, pos, onDeliver, onQr, hideShift = false,
}: {
  /** the page shows its own online/offline switch */
  hideShift?: boolean;
  api: (path: string, init?: RequestInit) => Promise<unknown>;
  /** called after pickup / shift change so the page refreshes its order cards */
  onChanged: (trip: RiderTrip | null) => void;
  /** bump to make the panel reload alongside the page's own poll */
  refreshKey: number;
  /** the phone's last known position (for distances and arrival checks) */
  pos?: { lat: number; lng: number } | null;
  /** open the page's delivery-code (OTP) screen for this order */
  onDeliver?: (orderId: number) => void;
  /** cash orders: customer pays by UPI QR instead of cash (doorstep QR on the page) */
  onQr?: (orderId: number) => void;
}) {
  const [data, setData] = useState<RiderTrip | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      const d = (await api('/delivery/riders/me/trip')) as RiderTrip;
      setData(d); setErr('');
      onChanged(d);
    } catch {
      /* older backend without trips: hide the panel, keep the app working */
      setData(null);
    }
  }, [api, onChanged]);

  useEffect(() => {
    let alive = true;
    void Promise.resolve().then(() => { if (alive) return load(); });
    return () => { alive = false; };
  }, [load, refreshKey]);

  const setShift = async (status: 'online' | 'offline') => {
    setBusy(true); setErr('');
    try { await api('/delivery/riders/me/shift', { method: 'PATCH', body: JSON.stringify({ status }) }); await load(); }
    catch (e: unknown) { setErr(e instanceof Error ? e.message : 'Could not change shift'); }
    finally { setBusy(false); }
  };

  const [tick, setTick] = useState(() => Date.now());
  const [issueFor, setIssueFor] = useState<number | null>(null);
  useEffect(() => {
    const t = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  /* Journey steps: arrival at the store / at a customer, or a problem at the door. */
  const step = async (orderId: number, what: 'at-store' | 'at-customer' | 'issue', extra: Record<string, unknown> = {}) => {
    setBusy(true); setErr('');
    try {
      await api(`/orders/${orderId}/rider/${what}`, {
        method: 'POST', body: JSON.stringify({ ...(pos || {}), ...extra }),
      });
      setIssueFor(null);
      await load();
    } catch (e: unknown) { setErr(e instanceof Error ? e.message : 'Could not update'); }
    finally { setBusy(false); }
  };

  const pickup = async () => {
    if (!data?.trip) return;
    setBusy(true); setErr('');
    try { await api(`/delivery/trips/${data.trip.id}/pickup`, { method: 'PATCH' }); await load(); }
    catch (e: unknown) { setErr(e instanceof Error ? e.message : 'Could not start the trip'); }
    finally { setBusy(false); }
  };

  if (!data) return null;
  const online = data.shiftStatus !== 'offline';
  const trip = data.trip;
  const left = trip ? trip.stops.filter((s) => !s.deliveredAt) : [];
  const nextStop = left[0];
  /* partner kitchen trip: the parcel is ready when it is in the rider's hand */
  const partner = !!trip?.stops.some((s) => s.merchantName);
  const allPacked = trip
    ? partner || trip.stops.every((s) => ['food_ready', 'assigned_to_delivery'].includes(s.status)) : false;
  const cash = left.reduce((n, s) => n + s.cashToCollect, 0);
  const store = data.pickup || null;
  const kmToStore = pos && store?.lat != null && store?.lng != null
    ? Math.round(kmBetween(pos, { lat: store.lat, lng: store.lng }) * 10) / 10 : null;
  const atStore = !!trip?.atStoreAt;
  /* where the rider is in the journey: 1 store · 2 pick up · 3 customer · 4 deliver */
  const phase = !trip ? 0
    : trip.status === 'planned' ? (atStore ? 2 : 1)
      : nextStop?.atCustomerAt ? 4 : 3;
  const waitMin = data.customerWaitMin ?? 5;
  const waitLeft = nextStop?.atCustomerAt
    ? Math.max(0, Math.round((new Date(nextStop.atCustomerAt).getTime() + waitMin * 60_000 - tick) / 1000)) : null;

  return (
    <div style={{ margin: hideShift ? 0 : '0 14px 12px' }}>
      <style>{CSS}</style>

      {!hideShift && <div className="rtp-shift" data-on={online ? '1' : '0'}>
        <div>
          <b>{online ? 'You are online' : 'You are offline'}</b>
          <span>{online ? 'The kitchen can give you trips.' : 'You won\'t be given new trips.'}</span>
        </div>
        <button disabled={busy} onClick={() => setShift(online ? 'offline' : 'online')}>
          {online ? 'Go offline' : 'Go online'}
        </button>
      </div>}

      {trip && (
        <div className="rtp-card">
          <div className="rtp-head">
            <div>
              <div className="rtp-eyebrow">
                {trip.status === 'planned' ? 'Your next trip' : 'On the road'}
              </div>
              <div className="rtp-title">
                {trip.stops.length} {trip.stops.length === 1 ? 'drop' : 'drops'}
                {trip.status === 'picked_up' && ` · ${left.length} left`}
              </div>
            </div>
            {cash > 0 && <div className="rtp-cash">Collect {money(cash)}</div>}
          </div>

          <div className="rtp-steps">
            {['Store', 'Pick up', 'Customer', 'Deliver'].map((label, i) => (
              <span key={label} data-on={phase === i + 1 ? '1' : '0'} data-done={phase > i + 1 ? '1' : '0'}>
                {phase > i + 1 ? '✓' : i + 1} {label}
              </span>
            ))}
          </div>

          {phase === 1 && (
            <div className="rtp-task">
              <div className="rtp-task-h">{partner ? 'Go to the partner kitchen' : 'Go to the store'}</div>
              <div className="rtp-task-b">
                {partner && <span className="rtp-partner">Partner parcel</span>}
                <b>{store?.name || 'Kitchen'}</b>
                {kmToStore != null && <span> · ~{kmToStore} km away</span>}
                {store?.address && <div className="rtp-addr">{store.address}</div>}
              </div>
              <div className="rtp-acts">
                {store?.mapsUrl && (
                  <a href={store.mapsUrl} target="_blank" rel="noopener noreferrer" className="rtp-nav">
                    {partner ? 'Navigate to kitchen ↗' : 'Navigate to store ↗'}
                  </a>
                )}
                {partner && store?.phone && <a href={`tel:${store.phone}`} className="rtp-call">Call kitchen</a>}
                <button className="rtp-go" disabled={busy} onClick={() => step(trip.stops[0].orderId, 'at-store')}>
                  {partner ? 'I\'m at the kitchen' : <>I&apos;m at the store</>}
                </button>
              </div>
            </div>
          )}
          {phase === 2 && (
            <div className="rtp-task">
              <div className="rtp-task-h">Collect {trip.stops.length === 1 ? 'the bag' : `all ${trip.stops.length} bags`}</div>
              <div className="rtp-task-b">
                {partner
                  ? <>Ask the kitchen staff for order <b>{trip.stops.map((x) => x.orderNumber).join(', ')}</b>. Check the parcel is sealed, then start the trip.</>
                  : 'Check each order number and the cash to collect, then start the trip.'}
                {partner && store?.phone && <div className="rtp-acts"><a href={`tel:${store.phone}`} className="rtp-call">Call kitchen</a></div>}
              </div>
            </div>
          )}
          {phase >= 3 && nextStop && (
            <div className="rtp-task">
              <div className="rtp-task-h">{phase === 3 ? 'Go to the customer' : 'At the customer'}</div>
              <div className="rtp-task-b">
                <b>{nextStop.customerName}</b> · {nextStop.orderNumber}
                {' '}<BrandBadge name={nextStop.brand} onlyOther />
                {pos && nextStop.lat != null && nextStop.lng != null && phase === 3 && (
                  <span> · ~{Math.round(kmBetween(pos, { lat: nextStop.lat, lng: nextStop.lng }) * 10) / 10} km away</span>
                )}
                {nextStop.address && <div className="rtp-addr">{nextStop.address}</div>}
                {nextStop.landmark && <div className="rtp-addr">Landmark: {nextStop.landmark}</div>}
                {nextStop.instructions && <div className="rtp-note">“{nextStop.instructions}”</div>}
                {nextStop.merchantName && (
                  <div className="rtp-addr">📦 {nextStop.merchantName} parcel{nextStop.parcelNote ? `: ${nextStop.parcelNote}` : ''}</div>
                )}
                {nextStop.cashToCollect > 0 && <div className="rtp-note">Collect {money(nextStop.cashToCollect)} cash</div>}
                {nextStop.issue && <div className="rtp-issue">Reported: {nextStop.issue}</div>}
              </div>
              <div className="rtp-acts">
                {phase === 3 && <a href={navUrl(nextStop)} target="_blank" rel="noopener noreferrer" className="rtp-nav">Navigate ↗</a>}
                {nextStop.customerMobile && <a href={`tel:${nextStop.customerMobile}`} className="rtp-call">Call</a>}
                {phase === 3 && (
                  <button className="rtp-go" disabled={busy} onClick={() => step(nextStop.orderId, 'at-customer')}>I&apos;ve arrived</button>
                )}
                {phase === 4 && onDeliver && !(nextStop.cashToCollect > 0 && onQr) && (
                  <button className="rtp-go" disabled={busy} onClick={() => onDeliver(nextStop.orderId)}>Enter code &amp; deliver</button>
                )}
              </div>
              {/* Cash order: the customer chooses: cash in hand, or UPI QR on the rider's phone */}
              {phase === 4 && onDeliver && onQr && nextStop.cashToCollect > 0 && (
                <div className="rtp-pay">
                  <div className="rtp-pay-h">Customer pays {money(nextStop.cashToCollect)}. How?</div>
                  <div className="rtp-pay-btns">
                    <button className="rtp-go" disabled={busy} onClick={() => onDeliver(nextStop.orderId)}>💵 Cash received</button>
                    <button className="rtp-qr" disabled={busy} onClick={() => onQr(nextStop.orderId)}>📱 Pay by UPI QR</button>
                  </div>
                  <div className="rtp-pay-n">Then enter the customer&apos;s 4-digit code.</div>
                </div>
              )}
              {phase === 4 && (
                <div className="rtp-wait-box">
                  {waitLeft != null && waitLeft > 0 ? (
                    <>Customer not answering? Call, then wait <b>{Math.floor(waitLeft / 60)}:{String(waitLeft % 60).padStart(2, '0')}</b> before reporting.</>
                  ) : (
                    <button className="rtp-bad" disabled={busy}
                      onClick={() => step(nextStop.orderId, 'issue', { kind: 'unreachable', note: `waited ${waitMin} min` })}>
                      Customer not answering — tell the kitchen
                    </button>
                  )}
                </div>
              )}
              <div className="rtp-more">
                {issueFor === nextStop.orderId ? (
                  ISSUES.map((i) => (
                    <button key={i.kind} disabled={busy} onClick={() => step(nextStop.orderId, 'issue', { kind: i.kind })}>{i.label}</button>
                  ))
                ) : (
                  <button onClick={() => setIssueFor(nextStop.orderId)}>Problem with this delivery?</button>
                )}
              </div>
            </div>
          )}

          <ol className="rtp-stops">
            {trip.stops.map((s) => {
              const done = !!s.deliveredAt;
              const isNext = !done && s === nextStop && trip.status === 'picked_up';
              return (
                <li key={s.orderId} data-done={done ? '1' : '0'} data-next={isNext ? '1' : '0'}>
                  <span className="rtp-num">{done ? '✓' : s.seq}</span>
                  <div className="rtp-body">
                    <div className="rtp-line">
                      <b>{s.customerName}</b>
                      <span className="rtp-ord">{s.orderNumber}</span>
                      <BrandBadge name={s.brand} onlyOther />
                      {!done && (s.cashToCollect > 0
                        ? <span className="rtp-chip rtp-chip-cash">Cash {money(s.cashToCollect)}</span>
                        : <span className="rtp-chip">Prepaid</span>)}
                    </div>
                    {s.address && <div className="rtp-addr">{s.address}</div>}
                    {s.landmark && <div className="rtp-addr">Landmark: {s.landmark}</div>}
                    {s.instructions && <div className="rtp-note">“{s.instructions}”</div>}
                    {s.merchantName && (
                      <div className="rtp-addr">📦 {s.merchantName} parcel{s.parcelNote ? `: ${s.parcelNote}` : ''}</div>
                    )}
                    {!done && (
                      <div className="rtp-acts">
                        <a href={navUrl(s)} target="_blank" rel="noopener noreferrer" className="rtp-nav">Navigate ↗</a>
                        {s.customerMobile && <a href={`tel:${s.customerMobile}`} className="rtp-call">Call</a>}
                        {trip.status === 'planned' && !partner && !['food_ready', 'assigned_to_delivery'].includes(s.status) && (
                          <span className="rtp-wait">Still cooking</span>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>

          {trip.status === 'planned' && atStore && (
            <button className="rtp-pick" disabled={busy || !allPacked} onClick={pickup}>
              {busy ? 'Starting…' : allPacked ? `Picked up all ${trip.stops.length} — start trip` : 'Waiting for the kitchen…'}
            </button>
          )}
          {trip.status === 'planned' && !atStore && (
            <p className="rtp-hint">
              {partner
                ? <>Tap <b>I&apos;m at the kitchen</b> when you reach it; the kitchen is told you&apos;re there.</>
                : <>Tap <b>I&apos;m at the store</b> when you reach it; the kitchen is told you&apos;re there.</>}
            </p>
          )}
        </div>
      )}

      {data.next && (
        <div className="rtp-next">Next trip waiting at the kitchen: {data.next.orders} order{data.next.orders === 1 ? '' : 's'}. Come straight back.</div>
      )}
      {err && <div className="rtp-err">{err}</div>}
    </div>
  );
}

const CSS = `
.rtp-partner{display:inline-block;margin:0 6px 4px 0;padding:2px 8px;border-radius:99px;background:${C.orangeSoft};
  color:${C.orangeDeep};font-size:11px;font-weight:900}
.rtp-steps{display:flex;gap:5px;margin:2px 0 10px;flex-wrap:wrap}
.rtp-steps span{font-size:11px;font-weight:800;padding:4px 8px;border-radius:99px;background:#f1f4f2;color:${C.muted}}
.rtp-steps span[data-on="1"]{background:${C.dark};color:#fff}
.rtp-steps span[data-done="1"]{background:${C.greenSoft};color:${C.greenDeep}}
.rtp-task{background:#f7faf8;border:1.5px solid ${C.green};border-radius:14px;padding:12px;margin-bottom:10px}
.rtp-task-h{font-size:16px;font-weight:900;color:${C.ink};margin-bottom:4px}
.rtp-task-b{font-size:13px;color:${C.ink};line-height:1.45}
.rtp-go{padding:9px 13px;border-radius:10px;border:none;background:${C.green};color:#fff;font-weight:900;font-size:13px;
  font-family:inherit;cursor:pointer}
.rtp-go:disabled{opacity:.6}
.rtp-wait-box{margin-top:10px;font-size:12.5px;color:${C.muted}}
.rtp-bad{width:100%;padding:10px;border-radius:10px;border:1.5px solid #e6b3ad;background:#fff;color:#a93226;font-weight:800;
  font-size:13px;font-family:inherit;cursor:pointer}
.rtp-issue{margin-top:6px;font-size:12px;font-weight:800;color:#a93226}
.rtp-more{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.rtp-more button{background:none;border:1px solid ${C.line};border-radius:99px;padding:5px 10px;font-size:11.5px;font-weight:700;
  color:${C.muted};font-family:inherit;cursor:pointer}
.rtp-shift{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 13px;border-radius:14px;
  background:#fdecea;border:1px solid #f3c6c0;margin-bottom:10px}
.rtp-shift[data-on="1"]{background:${C.greenSoft};border-color:#cfe6d1}
.rtp-shift b{display:block;font-size:13.5px;color:${C.ink}}
.rtp-shift span{font-size:11.5px;color:${C.muted}}
.rtp-shift button{padding:9px 13px;border-radius:10px;border:1px solid ${C.line};background:#fff;font-weight:800;
  font-size:12.5px;color:${C.ink};font-family:inherit;cursor:pointer;white-space:nowrap}
.rtp-card{background:#fff;border:1px solid ${C.line};border-top:4px solid ${C.green};border-radius:16px;padding:13px}
.rtp-head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:8px}
.rtp-eyebrow{font-size:10.5px;font-weight:900;letter-spacing:.06em;text-transform:uppercase;color:${C.greenDeep}}
.rtp-title{font-size:17px;font-weight:900;color:${C.ink}}
.rtp-pay{margin-top:10px;border:1px solid #f3d9a8;background:#fff8ea;border-radius:12px;padding:10px;display:grid;gap:8px}
.rtp-pay-h{font-weight:900;font-size:14px;color:#7a4a00}
.rtp-pay-btns{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.rtp-pay-btns .rtp-go{width:100%}
.rtp-qr{background:#0d47a1;color:#fff;border:none;border-radius:12px;padding:12px 10px;font-weight:800;font-size:14px;cursor:pointer;min-height:46px}
.rtp-qr:disabled{opacity:.6}
.rtp-pay-n{font-size:11.5px;color:#7a4a00}
.rtp-cash{background:#fdecea;color:#a93226;font-weight:900;font-size:12.5px;padding:6px 10px;border-radius:99px;white-space:nowrap}
.rtp-stops{list-style:none;margin:0;padding:0}
.rtp-stops li{display:flex;gap:11px;padding:10px 0;border-top:1px dashed ${C.line}}
.rtp-stops li:first-child{border-top:none}
.rtp-stops li[data-done="1"]{opacity:.5}
.rtp-stops li[data-next="1"] .rtp-num{background:${C.orange};color:#1f1300}
.rtp-num{flex:none;width:28px;height:28px;border-radius:99px;background:${C.dark};color:#fff;display:grid;place-items:center;
  font-weight:900;font-size:13px}
.rtp-body{flex:1;min-width:0}
.rtp-line{display:flex;gap:7px;align-items:center;flex-wrap:wrap;font-size:13.5px;color:${C.ink}}
.rtp-ord{font-size:11.5px;color:${C.muted};font-weight:700}
.rtp-chip{font-size:10.5px;font-weight:900;padding:2px 8px;border-radius:99px;background:${C.greenSoft};color:${C.greenDeep}}
.rtp-chip-cash{background:#fdecea;color:#a93226}
.rtp-addr{font-size:12px;color:${C.muted};margin-top:2px;line-height:1.4}
.rtp-note{font-size:12px;color:#8a6100;margin-top:3px;font-weight:700}
.rtp-acts{display:flex;gap:8px;margin-top:8px;align-items:center;flex-wrap:wrap}
.rtp-nav,.rtp-call{padding:8px 12px;border-radius:10px;font-size:12.5px;font-weight:800;text-decoration:none}
.rtp-nav{background:${C.dark};color:#fff}
.rtp-call{background:#fff;border:1px solid ${C.line};color:${C.greenDeep}}
.rtp-wait{font-size:11.5px;font-weight:800;color:#8a6100}
.rtp-pick{width:100%;margin-top:10px;padding:14px;border:none;border-radius:13px;background:${C.green};color:#fff;
  font-size:15px;font-weight:900;font-family:inherit;cursor:pointer}
.rtp-pick:disabled{background:${C.muted};cursor:default}
.rtp-hint{font-size:12.5px;color:${C.muted};margin:10px 0 0;line-height:1.45}
.rtp-next{margin-top:10px;padding:10px 12px;border-radius:12px;background:${C.orangeSoft};color:${C.orangeDeep};
  font-size:12.5px;font-weight:800}
.rtp-err{margin-top:10px;padding:9px 11px;border-radius:10px;background:#fdecea;color:#a93226;font-size:12.5px;font-weight:700}
`;
