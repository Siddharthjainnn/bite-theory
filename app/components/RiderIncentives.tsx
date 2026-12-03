'use client';

/**
 * Rider screen: incentives the admin has running (Phase 2).
 *  - rain / surge banner while it is on
 *  - one card per daily / weekly target with a progress bar and its slabs
 *  - per-order bonuses running today (peak hours, long distance, wait pay)
 *  - bonuses credited, and the weekly statement (earned / paid / due)
 * Data: GET /incentives/me (rider token). Reloads with the page's poll, at
 * most every 30 s.
 */
import { useEffect, useRef, useState } from 'react';
import { C, money } from '../lib/bite';

type Slab = { orders: number; amount: number };
type Target = {
  id: number; name: string; kind: 'daily_target' | 'weekly_target'; hours: string; endsOn: string | null;
  slabs: Slab[]; count: number; earned: number; credited: number; next: Slab | null; toNext: number;
  top: Slab | null; acceptPct: number; needAcceptPct: number; eligible: boolean;
  periodStart: string; periodEnd: string;
};
type Unit = {
  id: number; name: string; kind: 'peak' | 'surge' | 'long_distance' | 'wait_pay';
  amount: number | null; hours: string; liveNow: boolean; text: string;
};
type Statement = {
  weekStart: string; weekEnd: string; deliveries: number; deliveryPay: number; tips: number;
  bonuses: number; earned: number; paidOut: number; cashAdjusted: number; paid: number; due: number;
  lastPaidAt: string | null;
};
export type RiderIncentivesData = {
  surge: Unit[]; targets: Target[]; perUnit: Unit[]; bonusToday: number; bonusWeek: number;
  recent: { label: string; amount: number; kind: string; createdAt: string }[];
  statements: Statement[];
};

const ICON: Record<string, string> = {
  peak: '🔥', surge: '🌧️', long_distance: '🛣️', wait_pay: '⏱️', daily_target: '🎯', weekly_target: '🏆',
};

const day = (ymd: string) =>
  new Date(`${ymd}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

export default function RiderIncentives({
  api, refreshKey,
}: {
  api: (path: string, init?: RequestInit) => Promise<unknown>;
  refreshKey: number;
}) {
  const [data, setData] = useState<RiderIncentivesData | null>(null);
  const [open, setOpen] = useState<'none' | 'bonuses' | 'weeks'>('none');
  const last = useRef(0);

  useEffect(() => {
    if (Date.now() - last.current < 30_000 && refreshKey > 1) return;
    last.current = Date.now();
    let alive = true;
    api('/incentives/me')
      .then((d) => { if (alive) setData(d as RiderIncentivesData); })
      .catch(() => { /* older backend: no incentives yet */ });
    return () => { alive = false; };
  }, [api, refreshKey]);

  if (!data) return null;
  const nothing = !data.targets.length && !data.perUnit.length && !data.recent.length
    && !data.statements.some((s) => s.earned > 0);
  if (nothing) return null;

  const box: React.CSSProperties = {
    background: '#fff', border: `1px solid ${C.line}`, borderRadius: 16, padding: 14, margin: '0 14px 12px',
  };
  const thisWeek = data.statements[0];

  return (
    <>
      {data.surge.map((s) => (
        <div key={s.id} className="ri-surge" style={{
          margin: '0 14px 12px', borderRadius: 16, padding: '12px 14px', color: '#fff',
          background: 'linear-gradient(135deg, #1e5aa8, #3a8dde)', display: 'flex', gap: 10, alignItems: 'center',
        }}>
          <span style={{ fontSize: 26 }} aria-hidden>🌧️</span>
          <div>
            <div style={{ fontWeight: 900, fontSize: 15 }}>{s.name} is ON</div>
            <div style={{ fontSize: 12.5, opacity: 0.92 }}>{s.text}. Stay online and ride safe.</div>
          </div>
        </div>
      ))}

      <div style={box}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
          <b style={{ fontSize: 14 }}>🎁 Incentives</b>
          <span style={{ fontSize: 12, color: C.muted }}>
            Bonus today <b style={{ color: C.greenDeep }}>{money(data.bonusToday)}</b>
          </span>
        </div>

        {data.targets.map((t) => {
          const goal = t.next || t.top;
          const pct = goal ? Math.min(100, Math.round((t.count / goal.orders) * 100)) : 0;
          const done = !t.next && !!t.top;
          return (
            <div key={t.id} className="ri-target" style={{
              border: `1px solid ${done ? '#b9dfbb' : C.line}`, background: done ? C.greenSoft : '#fbfdfb',
              borderRadius: 14, padding: 12, marginBottom: 10,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ fontWeight: 800, fontSize: 13.5 }}>
                  {ICON[t.kind]} {t.name}
                </div>
                <div style={{ fontSize: 11, color: C.muted, textAlign: 'right' }}>
                  {t.kind === 'weekly_target' ? `${day(t.periodStart)}–${day(t.periodEnd)}` : 'Today'}
                  {t.hours ? ` · ${t.hours}` : ''}
                </div>
              </div>
              <div style={{ margin: '6px 0 2px', fontSize: 22, fontWeight: 900, color: C.ink }}>
                {t.count}<span style={{ fontSize: 14, color: C.muted, fontWeight: 700 }}> / {goal?.orders ?? 0} orders</span>
                {goal && <span style={{ fontSize: 14, color: C.greenDeep, fontWeight: 800 }}> → {money(goal.amount)}</span>}
              </div>
              <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}
                style={{ height: 8, background: '#e6ede8', borderRadius: 99, overflow: 'hidden', margin: '4px 0 8px' }}>
                <div style={{
                  height: '100%', width: `${pct}%`, borderRadius: 99,
                  background: done ? C.greenDeep : `linear-gradient(90deg, ${C.green}, ${C.orange})`,
                  transition: 'width .6s ease',
                }} />
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                {t.slabs.map((s) => {
                  const hit = t.count >= s.orders;
                  return (
                    <span key={s.orders} style={{
                      fontSize: 11.5, fontWeight: 800, padding: '3px 8px', borderRadius: 99,
                      background: hit ? C.greenDeep : '#fff', color: hit ? '#fff' : C.ink,
                      border: `1px solid ${hit ? C.greenDeep : C.line}`,
                    }}>{hit ? '✓ ' : ''}{s.orders} → {money(s.amount)}</span>
                  );
                })}
              </div>
              <div style={{ fontSize: 12.5, color: done ? C.greenDeep : C.ink, fontWeight: 700 }}>
                {done
                  ? `Top slab reached! ${money(t.earned)} earned.`
                  : t.next && `${t.toNext} more order${t.toNext === 1 ? '' : 's'} for ${money(t.next.amount)}`
                    + (t.earned > 0 ? ` · ${money(t.earned)} earned so far` : '')}
              </div>
              {t.needAcceptPct > 0 && (
                <div style={{ fontSize: 11.5, marginTop: 4, color: t.eligible ? C.muted : '#a32d2d', fontWeight: t.eligible ? 500 : 700 }}>
                  {t.eligible
                    ? `Accept ${t.needAcceptPct}%+ of orders to keep it · you: ${t.acceptPct}%`
                    : `Your acceptance is ${t.acceptPct}%. Get it to ${t.needAcceptPct}% to be paid this bonus.`}
                </div>
              )}
            </div>
          );
        })}

        {data.perUnit.filter((u) => u.kind !== 'surge').length > 0 && (
          <div style={{ display: 'grid', gap: 6, marginBottom: 6 }}>
            {data.perUnit.filter((u) => u.kind !== 'surge').map((u) => (
              <div key={u.id} style={{
                display: 'flex', gap: 10, alignItems: 'center', fontSize: 12.5, padding: '8px 10px', borderRadius: 12,
                background: u.liveNow ? C.orangeSoft : '#f6f8f6', border: `1px solid ${u.liveNow ? '#f3d9a8' : C.line}`,
              }}>
                <span style={{ fontSize: 18 }} aria-hidden>{ICON[u.kind]}</span>
                <div style={{ flex: 1 }}>
                  <b>{u.name}</b>{u.hours && <span style={{ color: C.muted }}> · {u.hours}</span>}
                  <div style={{ color: C.muted, fontSize: 11.5 }}>{u.text}</div>
                </div>
                {u.kind === 'peak' && (
                  <span style={{
                    fontSize: 10.5, fontWeight: 900, padding: '3px 7px', borderRadius: 99,
                    background: u.liveNow ? C.orange : '#e3e9e5', color: u.liveNow ? '#fff' : C.muted,
                  }}>{u.liveNow ? 'LIVE' : 'Later'}</span>
                )}
              </div>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', gap: 14, marginTop: 6 }}>
          {data.recent.length > 0 && (
            <button onClick={() => setOpen(open === 'bonuses' ? 'none' : 'bonuses')} style={linkBtn}>
              {open === 'bonuses' ? 'Hide bonuses' : 'My bonuses ▾'}
            </button>
          )}
          <button onClick={() => setOpen(open === 'weeks' ? 'none' : 'weeks')} style={linkBtn}>
            {open === 'weeks' ? 'Hide payouts' : `Weekly payout${thisWeek && thisWeek.due > 0 ? ` · ${money(thisWeek.due)} due` : ''} ▾`}
          </button>
        </div>

        {open === 'bonuses' && (
          <div style={{ marginTop: 8 }}>
            {data.recent.map((b, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '6px 0', borderBottom: `1px solid ${C.line}`, fontSize: 12.5 }}>
                <div>
                  {ICON[b.kind] || '🎁'} {b.label}
                  <div style={{ color: C.muted, fontSize: 11 }}>{new Date(b.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</div>
                </div>
                <b style={{ color: C.greenDeep, whiteSpace: 'nowrap' }}>+{money(b.amount)}</b>
              </div>
            ))}
          </div>
        )}

        {open === 'weeks' && (
          <div style={{ marginTop: 8, display: 'grid', gap: 8 }}>
            {data.statements.filter((s, i) => i === 0 || s.earned > 0 || s.paid > 0).map((s) => (
              <div key={s.weekStart} style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 10, fontSize: 12.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <b>{day(s.weekStart)} – {day(s.weekEnd)}</b>
                  <span style={{
                    fontWeight: 800, fontSize: 11.5, padding: '2px 8px', borderRadius: 99,
                    background: s.due > 0 ? C.orangeSoft : C.greenSoft, color: s.due > 0 ? C.orangeDeep : C.greenDeep,
                  }}>{s.due > 0 ? `${money(s.due)} due` : s.earned > 0 ? 'Paid' : 'No deliveries'}</span>
                </div>
                <div style={{ color: C.muted, marginTop: 4, lineHeight: 1.6 }}>
                  {s.deliveries} deliveries · pay {money(s.deliveryPay)}{s.tips > 0 ? ` (tips ${money(s.tips)})` : ''}
                  {' · '}bonuses {money(s.bonuses)}<br />
                  Earned <b style={{ color: C.ink }}>{money(s.earned)}</b> · Paid {money(s.paidOut)}
                  {s.cashAdjusted > 0 && ` + ${money(s.cashAdjusted)} kept from COD cash`}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

const linkBtn: React.CSSProperties = {
  background: 'none', border: 'none', padding: 0, color: C.greenDeep, fontWeight: 800, fontSize: 12.5, cursor: 'pointer',
};
