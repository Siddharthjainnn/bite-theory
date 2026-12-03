'use client';

/**
 * Admin → Rider Incentives & Payouts (Phase 2).
 *  Schemes — rain switch, monthly budget, incentive schemes (create / edit /
 *            pause / delete), with this month's spend and the worst-case cost.
 *  Payouts — one row per rider per week: earned (delivery pay + bonuses),
 *            paid, due, COD cash in hand; record a UPI / bank / cash payout,
 *            optionally letting the rider keep COD cash as part of it.
 * Backend: /api/incentives (src/incentives).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { API_BASE, C, money } from '../lib/bite';

type Kind = 'daily_target' | 'weekly_target' | 'peak' | 'surge' | 'long_distance' | 'wait_pay';
type Slab = { orders: number; amount: number };
type Scheme = {
  id: number; name: string; kind: Kind; kindText: string; active: boolean; liveNow: boolean;
  startsOn: string | null; endsOn: string | null; days: number[] | null;
  startMin: number | null; endMin: number | null; hours: string;
  slabs: Slab[]; amount: number | null; threshold: number | null; capPerOrder: number | null;
  minAcceptPct: number; monthSpent: number; monthRiders: number; monthCredits: number; exposure: number;
};
type Budget = { month: string; budget: number; spent: number; projected: number; usedPct: number | null; warning: boolean };
type PayRow = {
  riderId: number; name: string; mobile: string; cashInHand: number; weekStart: string;
  deliveries: number; deliveryPay: number; tips: number; bonuses: number; earned: number;
  paidOut: number; cashAdjusted: number; paid: number; due: number;
};
type Payouts = {
  weekStart: string; weekEnd: string; rows: PayRow[];
  totals: { earned: number; paid: number; due: number; bonuses: number; deliveries: number };
  history: { id: number; riderId: number; name: string; amount: number; cashAdjusted: number; method: string; ref: string | null; note: string | null; createdAt: string }[];
};

const ICON: Record<Kind, string> = {
  daily_target: '🎯', weekly_target: '🏆', peak: '🔥', surge: '🌧️', long_distance: '🛣️', wait_pay: '⏱️',
};
const KIND_LABEL: Record<Kind, string> = {
  daily_target: 'Daily target (orders in a day → ₹)',
  weekly_target: 'Weekly target (orders Mon–Sun → ₹)',
  peak: 'Peak-hour bonus (₹ per order in set hours)',
  surge: 'Rain / surge (₹ per order while switched on)',
  long_distance: 'Long-distance pay (₹ per km after X km)',
  wait_pay: 'Wait-time pay (₹ per minute waiting at the store)',
};
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

type Draft = {
  id?: number; name: string; kind: Kind; active: boolean;
  startsOn: string; endsOn: string; days: number[];
  start: string; end: string; slabs: { orders: string; amount: string }[];
  amount: string; threshold: string; capPerOrder: string; minAcceptPct: string;
};

const TEMPLATES: { label: string; d: Partial<Draft> }[] = [
  { label: 'Daily 10 / 15 / 20 orders', d: { name: 'Daily target', kind: 'daily_target', slabs: [{ orders: '10', amount: '50' }, { orders: '15', amount: '120' }, { orders: '20', amount: '200' }], minAcceptPct: '80' } },
  { label: 'Weekly 100 orders', d: { name: 'Weekly target', kind: 'weekly_target', slabs: [{ orders: '100', amount: '700' }], minAcceptPct: '80' } },
  { label: 'Lunch rush 12–3 pm', d: { name: 'Lunch rush', kind: 'peak', amount: '10', start: '12:00', end: '15:00' } },
  { label: 'Dinner rush 7–10 pm', d: { name: 'Dinner rush', kind: 'peak', amount: '10', start: '19:00', end: '22:00' } },
  { label: 'Far orders (5 km+)', d: { name: 'Long-distance pay', kind: 'long_distance', amount: '5', threshold: '5', capPerOrder: '40' } },
  { label: 'Wait pay after 10 min', d: { name: 'Wait-time pay', kind: 'wait_pay', amount: '1', threshold: '10', capPerOrder: '30' } },
];

const blank = (): Draft => ({
  name: '', kind: 'daily_target', active: true, startsOn: '', endsOn: '', days: [],
  start: '', end: '', slabs: [{ orders: '', amount: '' }], amount: '', threshold: '', capPerOrder: '', minAcceptPct: '0',
});
const toHHMM = (m: number | null) =>
  m == null ? '' : `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const toMin = (s: string) => {
  if (!s) return null;
  const [h, m] = s.split(':').map(Number);
  return h * 60 + (m || 0);
};
const fmtDay = (ymd: string) =>
  new Date(`${ymd}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const addDays = (ymd: string, n: number) => {
  const d = new Date(`${ymd}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

function rule(s: Scheme): string {
  const parts: string[] = [];
  if (s.kind === 'daily_target' || s.kind === 'weekly_target') {
    parts.push(s.slabs.map((x) => `${x.orders} → ${money(x.amount)}`).join(' · '));
  } else if (s.kind === 'long_distance') {
    parts.push(`+${money(s.amount || 0)}/km after ${s.threshold ?? 0} km${s.capPerOrder ? `, max ${money(s.capPerOrder)}` : ''}`);
  } else if (s.kind === 'wait_pay') {
    parts.push(`${money(s.amount || 0)}/min after ${s.threshold ?? 0} min${s.capPerOrder ? `, max ${money(s.capPerOrder)} a trip` : ''}`);
  } else {
    parts.push(`+${money(s.amount || 0)} per order`);
  }
  if (s.hours) parts.push(s.hours);
  if (s.days && s.days.length) parts.push(s.days.map((d) => DAYS[d - 1]).join(', '));
  if (s.startsOn || s.endsOn) parts.push(`${s.startsOn ? fmtDay(s.startsOn) : '…'} – ${s.endsOn ? fmtDay(s.endsOn) : '…'}`);
  if (s.minAcceptPct) parts.push(`needs ${s.minAcceptPct}% acceptance`);
  return parts.join(' · ');
}

export default function RiderPayPanel({
  adminHeaders, showToast,
}: { adminHeaders: () => Record<string, string>; showToast: (m: string) => void }) {
  const [tab, setTab] = useState<'schemes' | 'payouts'>('schemes');
  const [schemes, setSchemes] = useState<Scheme[] | null>(null);
  const [budget, setBudget] = useState<Budget | null>(null);
  const [budgetDraft, setBudgetDraft] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [week, setWeek] = useState('');
  const [pay, setPay] = useState<Payouts | null>(null);
  const [payFor, setPayFor] = useState<{ row: PayRow; amount: string; cash: string; method: string; ref: string } | null>(null);
  const [rainAmt, setRainAmt] = useState('15');

  const call = useCallback(async (path: string, init?: RequestInit) => {
    const r = await fetch(`${API_BASE}${path}`, {
      cache: 'no-store', ...init,
      headers: { 'Content-Type': 'application/json', ...adminHeaders(), ...(init?.headers || {}) },
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(Array.isArray(j?.message) ? j.message[0] : j?.message || 'Request failed');
    return j;
  }, [adminHeaders]);

  const loadSchemes = useCallback(async () => {
    try {
      const [s, b] = await Promise.all([call('/incentives'), call('/incentives/budget')]);
      setSchemes(s); setBudget(b); setErr('');
      const rain = (s as Scheme[]).find((x) => x.kind === 'surge');
      if (rain?.amount) setRainAmt(String(rain.amount));
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not load incentives'); }
  }, [call]);

  const loadPayouts = useCallback(async () => {
    try { setPay(await call(`/incentives/payouts${week ? `?week=${week}` : ''}`)); setErr(''); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not load payouts'); }
  }, [call, week]);

  useEffect(() => {
    void Promise.resolve().then(() => (tab === 'schemes' ? loadSchemes() : loadPayouts()));
  }, [tab, loadSchemes, loadPayouts]);

  const rain = schemes?.find((s) => s.kind === 'surge') || null;

  const toggleRain = async (on: boolean) => {
    setBusy(true);
    try {
      await call('/incentives/surge', { method: 'POST', body: JSON.stringify({ on, amount: Number(rainAmt) || undefined }) });
      showToast(on ? `Rain bonus ON: +₹${rainAmt} per order` : 'Rain bonus OFF');
      await loadSchemes();
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not switch'); }
    finally { setBusy(false); }
  };

  const saveBudget = async () => {
    setBusy(true);
    try {
      setBudget(await call('/incentives/budget', { method: 'PUT', body: JSON.stringify({ budget: Number(budgetDraft) || 0 }) }));
      setBudgetDraft(''); showToast('Budget saved');
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not save'); }
    finally { setBusy(false); }
  };

  const edit = (s: Scheme) => setDraft({
    id: s.id, name: s.name, kind: s.kind, active: s.active,
    startsOn: s.startsOn || '', endsOn: s.endsOn || '', days: s.days || [],
    start: toHHMM(s.startMin), end: toHHMM(s.endMin),
    slabs: s.slabs.length ? s.slabs.map((x) => ({ orders: String(x.orders), amount: String(x.amount) })) : [{ orders: '', amount: '' }],
    amount: s.amount == null ? '' : String(s.amount), threshold: s.threshold == null ? '' : String(s.threshold),
    capPerOrder: s.capPerOrder == null ? '' : String(s.capPerOrder), minAcceptPct: String(s.minAcceptPct || 0),
  });

  const saveDraft = async () => {
    if (!draft) return;
    const isTarget = draft.kind === 'daily_target' || draft.kind === 'weekly_target';
    const body = {
      name: draft.name, kind: draft.kind, active: draft.active,
      startsOn: draft.startsOn || null, endsOn: draft.endsOn || null,
      days: draft.days.length ? draft.days : null,
      startMin: draft.end ? toMin(draft.start) : null,
      endMin: draft.start ? (toMin(draft.end) === 0 ? 1440 : toMin(draft.end)) : null,
      slabs: isTarget ? draft.slabs.filter((x) => x.orders && x.amount).map((x) => ({ orders: Number(x.orders), amount: Number(x.amount) })) : [],
      amount: isTarget ? null : draft.amount === '' ? null : Number(draft.amount),
      threshold: draft.threshold === '' ? null : Number(draft.threshold),
      capPerOrder: draft.capPerOrder === '' ? null : Number(draft.capPerOrder),
      minAcceptPct: isTarget ? Number(draft.minAcceptPct) || 0 : 0,
    };
    setBusy(true);
    try {
      if (draft.id) await call(`/incentives/${draft.id}`, { method: 'PATCH', body: JSON.stringify(body) });
      else await call('/incentives', { method: 'POST', body: JSON.stringify(body) });
      showToast(draft.id ? 'Scheme updated: riders see it now' : 'Scheme created: riders see it now');
      setDraft(null); await loadSchemes();
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not save'); }
    finally { setBusy(false); }
  };

  const setActive = async (s: Scheme, active: boolean) => {
    try {
      await call(`/incentives/${s.id}`, { method: 'PATCH', body: JSON.stringify({ active }) });
      showToast(active ? `${s.name} resumed` : `${s.name} paused`); await loadSchemes();
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not update'); }
  };

  const remove = async (s: Scheme) => {
    if (!window.confirm(`Delete "${s.name}"? Bonuses already paid stay in the riders' history.`)) return;
    try {
      const r = await call(`/incentives/${s.id}`, { method: 'DELETE' });
      showToast(r.archived ? `${s.name} removed (kept in history)` : `${s.name} deleted`); await loadSchemes();
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not delete'); }
  };

  const recordPay = async () => {
    if (!payFor || !pay) return;
    setBusy(true);
    try {
      await call('/incentives/payouts', {
        method: 'POST',
        body: JSON.stringify({
          riderId: payFor.row.riderId, weekStart: pay.weekStart,
          amount: Number(payFor.amount) || 0, cashAdjusted: Number(payFor.cash) || 0,
          method: payFor.method, ref: payFor.ref,
        }),
      });
      showToast(`Payout recorded for ${payFor.row.name}`);
      setPayFor(null); await loadPayouts();
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not record the payout'); }
    finally { setBusy(false); }
  };

  const csv = useMemo(() => {
    if (!pay) return '';
    const head = 'Rider,Mobile,Week,Deliveries,Delivery pay,Bonuses,Earned,Paid,Due,COD cash in hand';
    const lines = pay.rows.filter((r) => r.earned > 0).map((r) =>
      [r.name, r.mobile, `${pay.weekStart} to ${pay.weekEnd}`, r.deliveries, r.deliveryPay, r.bonuses, r.earned, r.paid, r.due, r.cashInHand]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
    return [head, ...lines].join('\n');
  }, [pay]);

  const isTarget = draft && (draft.kind === 'daily_target' || draft.kind === 'weekly_target');

  return (
    <div className="rp">
      <style>{CSS}</style>
      <div className="rp-head">
        <div>
          <h2>Rider incentives &amp; payouts</h2>
          <p>Bonuses riders see on their screen, and what each rider is owed this week.</p>
        </div>
        <div className="rp-tabs" role="tablist">
          {(['schemes', 'payouts'] as const).map((k) => (
            <button key={k} role="tab" aria-selected={tab === k} data-on={tab === k ? '1' : '0'} onClick={() => setTab(k)}>
              {k === 'schemes' ? 'Incentives' : 'Weekly payouts'}
            </button>
          ))}
        </div>
      </div>
      {err && <div className="rp-err">{err}</div>}

      {tab === 'schemes' && (
        <>
          <div className="rp-top">
            <section className={`rp-rain ${rain?.active ? 'on' : ''}`}>
              <div className="rp-rain-title">🌧️ Rain bonus {rain?.active ? <b>ON</b> : 'off'}</div>
              <p>One tap when it rains: every order pays the rider extra until you switch it off. Riders already on an order keep the bonus.</p>
              <div className="rp-row">
                <label className="rp-inline">+₹
                  <input type="number" min={1} max={500} value={rainAmt} onChange={(e) => setRainAmt(e.target.value)} aria-label="Rain bonus per order" />
                  per order</label>
                <button className={rain?.active ? 'rp-btn ghost' : 'rp-btn blue'} disabled={busy} onClick={() => toggleRain(!rain?.active)}>
                  {rain?.active ? 'Switch off' : 'Switch on'}
                </button>
              </div>
            </section>
            <section className="rp-budget">
              <div className="rp-k">Incentives paid in {budget ? new Date(`${budget.month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : '…'}</div>
              <div className="rp-v">{money(budget?.spent || 0)}
                {budget && budget.budget > 0 && <span> / {money(budget.budget)}</span>}
              </div>
              {budget && budget.budget > 0 && (
                <div className="rp-bar" role="progressbar" aria-valuenow={budget.usedPct || 0} aria-valuemin={0} aria-valuemax={100}>
                  <div style={{ width: `${Math.min(100, budget.usedPct || 0)}%`, background: budget.warning ? '#c2410c' : C.green }} />
                </div>
              )}
              <div className="rp-sub">
                On pace for {money(budget?.projected || 0)} this month
                {budget?.warning && <b className="rp-warn"> · over budget pace</b>}
              </div>
              <div className="rp-row">
                <input type="number" min={0} placeholder={budget?.budget ? `Budget ₹${budget.budget}` : 'Monthly budget ₹'} value={budgetDraft} onChange={(e) => setBudgetDraft(e.target.value)} aria-label="Monthly budget" />
                <button className="rp-btn ghost" disabled={busy || budgetDraft === ''} onClick={saveBudget}>Set budget</button>
              </div>
            </section>
          </div>

          <div className="rp-listhead">
            <h3>Schemes</h3>
            {!draft && <button className="rp-btn" onClick={() => setDraft(blank())}>+ New scheme</button>}
          </div>

          {draft && (
            <section className="rp-form">
              {!draft.id && (
                <div className="rp-templates">
                  <span>Start from:</span>
                  {TEMPLATES.map((t) => (
                    <button key={t.label} onClick={() => setDraft({ ...blank(), ...t.d } as Draft)}>{t.label}</button>
                  ))}
                </div>
              )}
              <div className="rp-grid">
                <label>Type
                  <select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as Kind })} disabled={!!draft.id}>
                    {(Object.keys(KIND_LABEL) as Kind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                  </select>
                </label>
                <label>Name riders see
                  <input value={draft.name} maxLength={80} placeholder="e.g. Daily target" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                </label>
              </div>

              {isTarget ? (
                <div className="rp-slabs">
                  <div className="rp-lbl">Slabs: the rider gets the highest slab reached (not the sum)</div>
                  {draft.slabs.map((x, i) => (
                    <div key={i} className="rp-row">
                      <input type="number" min={1} placeholder="orders" value={x.orders} aria-label={`Slab ${i + 1} orders`}
                        onChange={(e) => setDraft({ ...draft, slabs: draft.slabs.map((y, j) => (j === i ? { ...y, orders: e.target.value } : y)) })} />
                      <span>orders →  ₹</span>
                      <input type="number" min={1} placeholder="amount" value={x.amount} aria-label={`Slab ${i + 1} amount`}
                        onChange={(e) => setDraft({ ...draft, slabs: draft.slabs.map((y, j) => (j === i ? { ...y, amount: e.target.value } : y)) })} />
                      {draft.slabs.length > 1 && (
                        <button className="rp-x" aria-label="Remove slab" onClick={() => setDraft({ ...draft, slabs: draft.slabs.filter((_, j) => j !== i) })}>×</button>
                      )}
                    </div>
                  ))}
                  <button className="rp-link" onClick={() => setDraft({ ...draft, slabs: [...draft.slabs, { orders: '', amount: '' }] })}>+ add slab</button>
                  <label className="rp-inline">Only pay if the rider accepts at least
                    <input type="number" min={0} max={100} value={draft.minAcceptPct} onChange={(e) => setDraft({ ...draft, minAcceptPct: e.target.value })} aria-label="Minimum acceptance percent" />
                    % of ring offers</label>
                </div>
              ) : (
                <div className="rp-grid">
                  <label>{draft.kind === 'long_distance' ? '₹ per extra km' : draft.kind === 'wait_pay' ? '₹ per minute' : '₹ per order'}
                    <input type="number" min={1} value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} />
                  </label>
                  {(draft.kind === 'long_distance' || draft.kind === 'wait_pay') && (
                    <label>{draft.kind === 'long_distance' ? 'Pays after (km)' : 'Free waiting (min)'}
                      <input type="number" min={0} value={draft.threshold} onChange={(e) => setDraft({ ...draft, threshold: e.target.value })} />
                    </label>
                  )}
                  {(draft.kind === 'long_distance' || draft.kind === 'wait_pay') && (
                    <label>Max ₹ {draft.kind === 'wait_pay' ? 'per trip' : 'per order'} (optional)
                      <input type="number" min={0} value={draft.capPerOrder} onChange={(e) => setDraft({ ...draft, capPerOrder: e.target.value })} />
                    </label>
                  )}
                </div>
              )}

              {draft.kind !== 'surge' && (
                <div className="rp-grid">
                  <label>From time (optional)
                    <input type="time" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} />
                  </label>
                  <label>To time
                    <input type="time" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} />
                  </label>
                  <label>Start date (optional)
                    <input type="date" value={draft.startsOn} onChange={(e) => setDraft({ ...draft, startsOn: e.target.value })} />
                  </label>
                  <label>End date (optional)
                    <input type="date" value={draft.endsOn} onChange={(e) => setDraft({ ...draft, endsOn: e.target.value })} />
                  </label>
                </div>
              )}
              {draft.kind !== 'surge' && (
                <div className="rp-days" role="group" aria-label="Days">
                  <span className="rp-lbl">Days</span>
                  {DAYS.map((d, i) => {
                    const on = draft.days.includes(i + 1);
                    return (
                      <button key={d} data-on={on ? '1' : '0'} aria-pressed={on}
                        onClick={() => setDraft({ ...draft, days: on ? draft.days.filter((x) => x !== i + 1) : [...draft.days, i + 1] })}>{d}</button>
                    );
                  })}
                  <span className="rp-hint">{draft.days.length ? '' : 'every day'}</span>
                </div>
              )}
              {(draft.start || draft.end) && isTarget && (
                <div className="rp-hint">Only deliveries inside these hours count towards the target.</div>
              )}
              <div className="rp-row rp-actions">
                <label className="rp-inline"><input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} /> Live (riders see it)</label>
                <span style={{ flex: 1 }} />
                <button className="rp-btn ghost" onClick={() => setDraft(null)}>Cancel</button>
                <button className="rp-btn" disabled={busy} onClick={saveDraft}>{draft.id ? 'Save changes' : 'Create scheme'}</button>
              </div>
            </section>
          )}

          {schemes && schemes.filter((s) => s.kind !== 'surge').length === 0 && !draft && (
            <div className="rp-empty">No schemes yet. Start with a daily target and a lunch/dinner rush bonus.</div>
          )}
          <div className="rp-cards">
            {schemes?.filter((s) => s.kind !== 'surge').map((s) => (
              <article key={s.id} className={`rp-card ${s.active ? '' : 'off'}`}>
                <div className="rp-card-top">
                  <span className="rp-ico" aria-hidden>{ICON[s.kind]}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="rp-name">{s.name}</div>
                    <div className="rp-kind">{s.kindText}</div>
                  </div>
                  <span className={`rp-badge ${s.active ? (s.liveNow ? 'live' : 'on') : ''}`}>
                    {s.active ? (s.liveNow ? 'Live now' : 'Scheduled') : 'Paused'}
                  </span>
                </div>
                <div className="rp-rule">{rule(s)}</div>
                <div className="rp-stats">
                  <span>This month <b>{money(s.monthSpent)}</b> to {s.monthRiders} rider{s.monthRiders === 1 ? '' : 's'}</span>
                  <span title="If every active rider reaches the top slab / every order qualifies">Worst case ≈ {money(s.exposure)}/month</span>
                </div>
                <div className="rp-row">
                  <button className="rp-link" onClick={() => edit(s)}>Edit</button>
                  <button className="rp-link" onClick={() => setActive(s, !s.active)}>{s.active ? 'Pause' : 'Resume'}</button>
                  <button className="rp-link danger" onClick={() => remove(s)}>Delete</button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {tab === 'payouts' && pay && (
        <>
          <div className="rp-week">
            <button className="rp-btn ghost" aria-label="Previous week" onClick={() => setWeek(addDays(pay.weekStart, -7))}>‹</button>
            <b>{fmtDay(pay.weekStart)} – {fmtDay(pay.weekEnd)}</b>
            <button className="rp-btn ghost" aria-label="Next week" onClick={() => setWeek(addDays(pay.weekStart, 7))}>›</button>
            <span style={{ flex: 1 }} />
            <a className="rp-btn ghost" download={`rider-payouts-${pay.weekStart}.csv`}
              href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`}>Download CSV</a>
          </div>
          <div className="rp-tiles">
            <div><div className="rp-k">Deliveries</div><div className="rp-v">{pay.totals.deliveries}</div></div>
            <div><div className="rp-k">Riders earned</div><div className="rp-v">{money(pay.totals.earned)}</div></div>
            <div><div className="rp-k">of which bonuses</div><div className="rp-v">{money(pay.totals.bonuses)}</div></div>
            <div><div className="rp-k">Paid</div><div className="rp-v">{money(pay.totals.paid)}</div></div>
            <div className="due"><div className="rp-k">Still due</div><div className="rp-v">{money(pay.totals.due)}</div></div>
          </div>
          <div className="rp-tablewrap">
            <table className="rp-table">
              <thead>
                <tr><th>Rider</th><th>Deliveries</th><th>Delivery pay</th><th>Bonuses</th><th>Earned</th><th>Paid</th><th>Due</th><th>COD cash held</th><th /></tr>
              </thead>
              <tbody>
                {pay.rows.filter((r) => r.earned > 0 || r.paid > 0).map((r) => (
                  <tr key={r.riderId}>
                    <td><b>{r.name}</b><div className="rp-sub">{r.mobile}</div></td>
                    <td>{r.deliveries}</td>
                    <td>{money(r.deliveryPay)}{r.tips > 0 && <div className="rp-sub">tips {money(r.tips)}</div>}</td>
                    <td>{money(r.bonuses)}</td>
                    <td><b>{money(r.earned)}</b></td>
                    <td>{money(r.paid)}{r.cashAdjusted > 0 && <div className="rp-sub">{money(r.cashAdjusted)} from cash</div>}</td>
                    <td className={r.due > 0 ? 'rp-due' : ''}>{r.due > 0 ? money(r.due) : '✓ Paid'}</td>
                    <td>{money(r.cashInHand)}</td>
                    <td>{r.due > 0 && (
                      <button className="rp-btn small" onClick={() => setPayFor({ row: r, amount: String(r.due), cash: '0', method: 'upi', ref: '' })}>Pay</button>
                    )}</td>
                  </tr>
                ))}
                {pay.rows.every((r) => r.earned === 0 && r.paid === 0) && (
                  <tr><td colSpan={9} className="rp-sub">No deliveries this week.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {payFor && (
            <section className="rp-form">
              <h3>Pay {payFor.row.name} · {money(payFor.row.due)} due</h3>
              {payFor.row.cashInHand > 0 && (
                <p className="rp-hint">
                  {payFor.row.name} holds {money(payFor.row.cashInHand)} of COD cash. You can let them keep part of it as pay
                  instead of collecting it: that amount is marked deposited.{' '}
                  <button className="rp-link" onClick={() => {
                    const keep = Math.min(payFor.row.cashInHand, payFor.row.due);
                    setPayFor({ ...payFor, cash: String(keep), amount: String(Math.round((payFor.row.due - keep) * 100) / 100) });
                  }}>Use cash first</button>
                </p>
              )}
              <div className="rp-grid">
                <label>Sent now (₹)
                  <input type="number" min={0} value={payFor.amount} onChange={(e) => setPayFor({ ...payFor, amount: e.target.value })} />
                </label>
                <label>Kept from COD cash (₹)
                  <input type="number" min={0} max={payFor.row.cashInHand} value={payFor.cash} onChange={(e) => setPayFor({ ...payFor, cash: e.target.value })} />
                </label>
                <label>Method
                  <select value={payFor.method} onChange={(e) => setPayFor({ ...payFor, method: e.target.value })}>
                    <option value="upi">UPI</option><option value="bank">Bank transfer</option><option value="cash">Cash</option>
                  </select>
                </label>
                <label>UTR / reference
                  <input value={payFor.ref} maxLength={80} onChange={(e) => setPayFor({ ...payFor, ref: e.target.value })} />
                </label>
              </div>
              <div className="rp-row rp-actions">
                <span className="rp-sub">Total settled: {money((Number(payFor.amount) || 0) + (Number(payFor.cash) || 0))}</span>
                <span style={{ flex: 1 }} />
                <button className="rp-btn ghost" onClick={() => setPayFor(null)}>Cancel</button>
                <button className="rp-btn" disabled={busy} onClick={recordPay}>Record payout</button>
              </div>
            </section>
          )}

          {pay.history.length > 0 && (
            <>
              <h3 className="rp-h3">Payouts recorded for this week</h3>
              <div className="rp-tablewrap">
                <table className="rp-table">
                  <thead><tr><th>When</th><th>Rider</th><th>Sent</th><th>From cash</th><th>Method</th><th>Reference</th></tr></thead>
                  <tbody>
                    {pay.history.map((h) => (
                      <tr key={h.id}>
                        <td>{new Date(h.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</td>
                        <td>{h.name}</td><td>{money(h.amount)}</td><td>{money(h.cashAdjusted)}</td>
                        <td>{h.method.toUpperCase()}</td><td>{h.ref || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

const CSS = `
.rp h2{margin:0;font-size:22px;color:${C.ink}}
.rp h3{margin:0;font-size:15px;color:${C.ink}}
.rp-h3{margin:18px 0 8px!important}
.rp-head{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;margin-bottom:14px}
.rp-head p{margin:4px 0 0;color:${C.muted};font-size:13px}
.rp-tabs{display:flex;gap:6px}
.rp-tabs button{padding:8px 14px;border-radius:20px;border:1px solid ${C.line};background:#fff;color:${C.muted};font-weight:800;font-size:12.5px;cursor:pointer}
.rp-tabs button[data-on="1"]{border-color:${C.green};background:${C.greenSoft};color:${C.greenDeep}}
.rp-err{background:#fdecea;color:#a32d2d;border-radius:10px;padding:10px 12px;font-size:13px;margin-bottom:12px}
.rp-top{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;margin-bottom:16px}
.rp-top section,.rp-form,.rp-card{background:#fff;border:1px solid ${C.line};border-radius:16px;padding:14px}
.rp-rain.on{background:linear-gradient(135deg,#e6f0fb,#fff);border-color:#9ec3ec}
.rp-rain-title{font-weight:900;font-size:15px;color:${C.ink}}
.rp-rain-title b{color:#1e5aa8}
.rp-rain p,.rp-hint{color:${C.muted};font-size:12.5px;margin:6px 0 10px}
.rp-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.rp-inline{display:flex;gap:6px;align-items:center;font-size:13px;color:${C.ink};font-weight:600}
.rp input,.rp select{border:1px solid ${C.line};border-radius:9px;padding:8px 10px;font-size:13px;background:#fff;color:${C.ink};min-width:0}
.rp-inline input[type=number]{width:74px}
.rp-btn{background:${C.green};color:#fff;border:none;border-radius:10px;padding:9px 14px;font-weight:800;font-size:13px;cursor:pointer;text-decoration:none;display:inline-block}
.rp-btn.blue{background:#1e5aa8}
.rp-btn.ghost{background:#fff;color:${C.ink};border:1px solid ${C.line}}
.rp-btn.small{padding:6px 12px;font-size:12px}
.rp-btn:disabled{opacity:.55;cursor:default}
.rp-link{background:none;border:none;padding:0;color:${C.greenDeep};font-weight:800;font-size:12.5px;cursor:pointer}
.rp-link.danger{color:#a32d2d}
.rp-k{font-size:11.5px;color:${C.muted};font-weight:700}
.rp-v{font-size:22px;font-weight:900;color:${C.ink};font-variant-numeric:tabular-nums}
.rp-v span{font-size:14px;color:${C.muted}}
.rp-bar{height:7px;background:#e8eeea;border-radius:99px;overflow:hidden;margin:6px 0}
.rp-bar div{height:100%;border-radius:99px}
.rp-sub{font-size:11.5px;color:${C.muted}}
.rp-warn{color:#c2410c}
.rp-budget .rp-row{margin-top:8px}
.rp-budget input{width:150px}
.rp-listhead{display:flex;justify-content:space-between;align-items:center;margin:4px 0 10px}
.rp-form{margin-bottom:14px;display:grid;gap:12px}
.rp-templates{display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:12px;color:${C.muted}}
.rp-templates button{border:1px dashed ${C.green};background:${C.greenSoft};color:${C.greenDeep};border-radius:99px;padding:5px 10px;font-weight:800;font-size:12px;cursor:pointer}
.rp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}
.rp-grid label{display:grid;gap:4px;font-size:12px;font-weight:700;color:${C.muted}}
.rp-lbl{font-size:12px;font-weight:700;color:${C.muted}}
.rp-slabs{display:grid;gap:8px}
.rp-slabs input[type=number]{width:96px}
.rp-slabs>.rp-link,.rp-slabs>.rp-inline{justify-self:start}
.rp-x{border:none;background:#f3f5f4;border-radius:8px;width:28px;height:28px;cursor:pointer;font-size:16px;color:${C.muted}}
.rp-days{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.rp-days button{border:1px solid ${C.line};background:#fff;border-radius:99px;padding:5px 10px;font-size:12px;font-weight:800;color:${C.muted};cursor:pointer}
.rp-days button[data-on="1"]{background:${C.dark};border-color:${C.dark};color:#fff}
.rp-actions{border-top:1px solid ${C.line};padding-top:10px}
.rp-empty{background:#fff;border:1px dashed ${C.line};border-radius:14px;padding:18px;color:${C.muted};font-size:13px;text-align:center}
.rp-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:12px}
.rp-card{display:grid;gap:8px}
.rp-card.off{opacity:.65}
.rp-card-top{display:flex;gap:10px;align-items:center}
.rp-ico{font-size:24px}
.rp-name{font-weight:900;font-size:14.5px;color:${C.ink}}
.rp-kind{font-size:11.5px;color:${C.muted}}
.rp-badge{font-size:11px;font-weight:900;padding:3px 9px;border-radius:99px;background:#eef1ef;color:${C.muted};white-space:nowrap}
.rp-badge.on{background:${C.greenSoft};color:${C.greenDeep}}
.rp-badge.live{background:${C.orange};color:#fff}
.rp-rule{font-size:13px;color:${C.ink};font-weight:600}
.rp-stats{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:11.5px;color:${C.muted}}
.rp-stats b{color:${C.ink}}
.rp-week{display:flex;gap:10px;align-items:center;margin-bottom:12px;flex-wrap:wrap}
.rp-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:12px}
.rp-tiles>div{background:#fff;border:1px solid ${C.line};border-radius:14px;padding:12px}
.rp-tiles>div.due{background:${C.orangeSoft};border-color:#f3d9a8}
.rp-tablewrap{overflow-x:auto;background:#fff;border:1px solid ${C.line};border-radius:14px;margin-bottom:12px}
.rp-table{width:100%;border-collapse:collapse;font-size:12.5px;font-variant-numeric:tabular-nums}
.rp-table th{text-align:left;font-size:11px;color:${C.muted};font-weight:800;padding:8px 10px;border-bottom:1px solid ${C.line};white-space:nowrap}
.rp-table td{padding:8px 10px;border-bottom:1px solid ${C.line};color:${C.ink};vertical-align:top}
.rp-due{color:${C.orangeDeep};font-weight:900}
@media (max-width:600px){.rp-head{align-items:flex-start}.rp-v{font-size:19px}}
`;
