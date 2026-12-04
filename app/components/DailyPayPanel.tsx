'use client';

/**
 * Admin → Rider Incentives & Pay → Daily pay.
 *  - settings: off / approve each day / automatic, run time, minimum, daily
 *    limit, netting, "pay earnings from" date; RazorpayX + UPI deposit status
 *  - next run preview per rider: unpaid pay, cash held, kept as pay, to send,
 *    cash still owed, and why anything is held; "Send all" / "Send" / "Paid by hand"
 *  - UPI ID approvals, last 7 days of payouts (UTR, retry failed), runs
 * Backend: /api/rider-pay (src/riderpay).
 */
import { useCallback, useEffect, useState } from 'react';
import { API_BASE, C, money } from '../lib/bite';

type Line = {
  riderId: number; name: string; mobile: string; active: boolean; vpa: string | null; vpaPending: string | null;
  earned: number; paid: number; due: number; cash: number; exposure: number;
  keep: number; transfer: number; rollover: number; cashOwed: number;
  action: 'transfer' | 'manual' | 'hold' | 'none'; reason: string;
};
type Payout = {
  id: number; riderId: number; name: string; amount: number; cashAdjusted: number; provider: string;
  status: string; utr: string | null; failure: string | null; vpa: string | null; createdAt: string;
};
type Run = { id: number; run_date: string; trigger: string; actor: string; riders: number; netted: string; sent: string; held: number; created_at: string };
type VpaReq = { id: number; name: string; mobile: string; current: string | null; pending: string; pendingName: string; requestedAt: string };
type Cfg = { mode: 'off' | 'approve' | 'auto'; runAtMin: number; minPayout: number; maxAuto: number; netting: boolean; startAt: string };
type Settlement = {
  config: Cfg; nextRunAt: string | null; ranToday: boolean; payoutsReady: boolean; upiReady: boolean;
  lines: Line[]; payouts: Payout[]; runs: Run[]; vpaRequests: VpaReq[];
  totals: { due: number; cash: number; keep: number; transfer: number; cashOwed: number; held: number; manual: number };
};

const ST: Record<string, [string, string, string]> = {
  processed: ['Paid', C.greenSoft, C.greenDeep],
  processing: ['Sending', C.orangeSoft, C.orangeDeep],
  queued: ['Queued (low balance)', C.orangeSoft, C.orangeDeep],
  pending: ['Pending', C.orangeSoft, C.orangeDeep],
  failed: ['Failed', '#fdecea', '#a32d2d'],
  reversed: ['Returned', '#fdecea', '#a32d2d'],
  cancelled: ['Cancelled', '#f1f3f2', C.muted],
};
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const when = (s: string) => new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function DailyPayPanel({
  adminHeaders, showToast,
}: { adminHeaders: () => Record<string, string>; showToast: (m: string) => void }) {
  const [d, setD] = useState<Settlement | null>(null);
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState<{ line: Line; amount: string; method: string; utr: string } | null>(null);

  const call = useCallback(async (path: string, init?: RequestInit) => {
    const r = await fetch(`${API_BASE}${path}`, {
      cache: 'no-store', ...init,
      headers: { 'Content-Type': 'application/json', ...adminHeaders(), ...(init?.headers || {}) },
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(Array.isArray(j?.message) ? j.message[0] : j?.message || 'Request failed');
    return j;
  }, [adminHeaders]);

  const load = useCallback(async () => {
    try { const s = (await call('/rider-pay/settlement')) as Settlement; setD(s); setCfg(s.config); setErr(''); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not load daily pay'); }
  }, [call]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); showToast(ok); await load(); }
    catch (e) { showToast(e instanceof Error ? e.message : 'Failed'); }
    finally { setBusy(false); }
  };

  if (!d || !cfg) return err ? <div className="dp-err">{err}</div> : <div style={{ color: C.muted, padding: 20 }}>Loading…</div>;
  const t = d.totals;
  const dirty = JSON.stringify(cfg) !== JSON.stringify(d.config);

  const saveCfg = () => act(() => call('/rider-pay/config', {
    method: 'PUT', body: JSON.stringify({ ...cfg, startAt: cfg.startAt }),
  }), 'Daily pay settings saved');

  const sendAll = () => {
    if (!window.confirm(`Settle every rider now?\n\n• ${money(t.keep)} of cash kept as pay\n• ${money(t.transfer)} sent by RazorpayX UPI\n\nHeld riders (${t.held}) are skipped.`)) return;
    void act(() => call('/rider-pay/run', { method: 'POST', body: '{}' }), 'Settlement run done');
  };

  const sendOne = (l: Line) => {
    if (!window.confirm(`Send ${money(l.rollover || l.transfer)} to ${l.name} (${l.vpa}) now?`)) return;
    void act(() => call('/rider-pay/run', { method: 'POST', body: JSON.stringify({ riderIds: [l.riderId] }) }), `${l.name} settled`);
  };

  return (
    <div className="dp">
      <style>{CSS}</style>
      {err && <div className="dp-err">{err}</div>}

      <div className="dp-status">
        <span className={d.payoutsReady ? 'ok' : 'bad'}>{d.payoutsReady ? '✓ RazorpayX connected' : '✕ RazorpayX not connected: pay by hand for now'}</span>
        <span className={d.upiReady ? 'ok' : 'bad'}>{d.upiReady ? '✓ Riders can pay cash by UPI' : '✕ UPI cash deposits off (Razorpay keys missing)'}</span>
        <span className="ok">✓ Counter hand-over codes on POS</span>
      </div>

      <section className="dp-card">
        <h3>How daily pay runs</h3>
        <div className="dp-modes" role="radiogroup" aria-label="Mode">
          {([['off', 'Off', 'No runs. Pay by hand.'], ['approve', 'Approve each day', 'You tap "Send all" once a day.'], ['auto', 'Automatic', `Runs every day at ${hhmm(cfg.runAtMin)}.`]] as const).map(([k, l, s]) => (
            <button key={k} role="radio" aria-checked={cfg.mode === k} data-on={cfg.mode === k ? '1' : '0'}
              disabled={k === 'auto' && !d.payoutsReady} onClick={() => setCfg({ ...cfg, mode: k })}>
              <b>{l}</b><span>{s}</span>
            </button>
          ))}
        </div>
        <div className="dp-grid">
          <label>Run time (India)
            <input type="time" value={hhmm(cfg.runAtMin)} onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); setCfg({ ...cfg, runAtMin: h * 60 + (m || 0) }); }} />
          </label>
          <label>Smallest payout (₹)
            <input type="number" min={1} value={cfg.minPayout} onChange={(e) => setCfg({ ...cfg, minPayout: Number(e.target.value) })} />
          </label>
          <label>Daily limit per rider (₹)
            <input type="number" min={1} value={cfg.maxAuto} onChange={(e) => setCfg({ ...cfg, maxAuto: Number(e.target.value) })} />
          </label>
          <label>Pay earnings from
            <input type="date" value={cfg.startAt.slice(0, 10)} onChange={(e) => setCfg({ ...cfg, startAt: new Date(`${e.target.value}T00:00:00+05:30`).toISOString() })} />
          </label>
        </div>
        <label className="dp-check">
          <input type="checkbox" checked={cfg.netting} onChange={(e) => setCfg({ ...cfg, netting: e.target.checked })} />
          Riders keep COD cash as part of their pay (netting). Only the difference moves.
        </label>
        <div className="dp-row">
          <span className="dp-sub">
            {d.config.mode === 'auto' && d.nextRunAt ? `Next automatic run: ${when(d.nextRunAt)}` : d.config.mode === 'approve' ? (d.ranToday ? 'Ran today.' : 'Not run today yet.') : 'Daily pay is off.'}
            {' '}Earnings before {new Date(d.config.startAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} are treated as already paid.
          </span>
          <span style={{ flex: 1 }} />
          <button className="dp-btn" disabled={!dirty || busy} onClick={saveCfg}>Save settings</button>
        </div>
      </section>

      <div className="dp-tiles">
        <div><div className="k">Owed to riders</div><div className="v">{money(t.due)}</div></div>
        <div><div className="k">Cash with riders</div><div className="v">{money(t.cash)}</div></div>
        <div><div className="k">Kept as pay</div><div className="v">{money(t.keep)}</div></div>
        <div className="go"><div className="k">To send now</div><div className="v">{money(t.transfer)}</div></div>
        <div className="owe"><div className="k">Cash riders still owe</div><div className="v">{money(t.cashOwed)}</div></div>
      </div>

      <div className="dp-row" style={{ margin: '4px 0 10px' }}>
        <h3 style={{ margin: 0 }}>Next run</h3>
        <span style={{ flex: 1 }} />
        <button className="dp-btn" disabled={busy || d.config.mode === 'off' || (t.transfer <= 0 && t.keep <= 0)} onClick={sendAll}>
          Send all now ({money(t.transfer)})
        </button>
      </div>
      <div className="dp-tablewrap">
        <table className="dp-table">
          <thead><tr><th>Rider</th><th>Unpaid pay</th><th>Cash held</th><th>Keeps as pay</th><th>Send</th><th>Still owes cash</th><th>Status</th><th /></tr></thead>
          <tbody>
            {d.lines.length === 0 && <tr><td colSpan={8} className="dp-sub">Nothing owed either way.</td></tr>}
            {d.lines.map((l) => (
              <tr key={l.riderId}>
                <td><b>{l.name}</b><div className="dp-sub">{l.vpa || (l.vpaPending ? `${l.vpaPending} (pending)` : 'no UPI ID')}</div></td>
                <td>{money(l.due)}</td>
                <td>{money(l.cash)}</td>
                <td>{l.keep > 0 ? money(l.keep) : '—'}</td>
                <td><b>{l.transfer > 0 ? money(l.transfer) : l.rollover > 0 ? <span className="dp-sub">{money(l.rollover)} later</span> : '—'}</b></td>
                <td className={l.cashOwed > 0 ? 'dp-owe' : ''}>{l.cashOwed > 0 ? money(l.cashOwed) : '—'}</td>
                <td className="dp-sub">{l.action === 'transfer' ? 'Ready' : l.reason || '—'}</td>
                <td className="dp-actions">
                  {l.action === 'hold' && l.vpa && <button className="dp-btn small" disabled={busy} onClick={() => sendOne(l)}>Send</button>}
                  {(l.action === 'manual' || l.action === 'hold' || l.action === 'transfer') && (
                    <button className="dp-link" onClick={() => setManual({ line: l, amount: String(l.rollover || l.transfer), method: 'upi', utr: '' })}>Paid by hand</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {manual && (
        <section className="dp-card">
          <h3>Paid {manual.line.name} by hand</h3>
          <p className="dp-sub">Record money you sent from your own UPI app or bank. Unpaid pay: {money(manual.line.due)}.</p>
          <div className="dp-grid">
            <label>Amount (₹)<input type="number" min={1} value={manual.amount} onChange={(e) => setManual({ ...manual, amount: e.target.value })} /></label>
            <label>Method
              <select value={manual.method} onChange={(e) => setManual({ ...manual, method: e.target.value })}>
                <option value="upi">UPI</option><option value="bank">Bank transfer</option><option value="cash">Cash</option>
              </select>
            </label>
            <label>UTR / reference<input value={manual.utr} maxLength={40} onChange={(e) => setManual({ ...manual, utr: e.target.value })} /></label>
          </div>
          <div className="dp-row">
            <span style={{ flex: 1 }} />
            <button className="dp-btn ghost" onClick={() => setManual(null)}>Cancel</button>
            <button className="dp-btn" disabled={busy} onClick={() => act(async () => {
              await call('/rider-pay/manual', { method: 'POST', body: JSON.stringify({ riderId: manual.line.riderId, amount: Number(manual.amount), method: manual.method, utr: manual.utr }) });
              setManual(null);
            }, 'Payout recorded')}>Record</button>
          </div>
        </section>
      )}

      {d.vpaRequests.length > 0 && (
        <section className="dp-card">
          <h3>UPI IDs waiting for approval</h3>
          <p className="dp-sub">Check the name matches the rider before approving: daily pay goes to this ID.</p>
          {d.vpaRequests.map((r) => (
            <div key={r.id} className="dp-req">
              <div><b>{r.name}</b> · {r.mobile}<div className="dp-sub">{r.current ? `${r.current} → ` : ''}<b>{r.pending}</b> · name on account: {r.pendingName} · {when(r.requestedAt)}</div></div>
              <span style={{ flex: 1 }} />
              <button className="dp-btn small" disabled={busy} onClick={() => act(() => call(`/rider-pay/riders/${r.id}/vpa`, { method: 'POST', body: JSON.stringify({ action: 'approve' }) }), `${r.name}'s UPI ID approved`)}>Approve</button>
              <button className="dp-link danger" disabled={busy} onClick={() => act(() => call(`/rider-pay/riders/${r.id}/vpa`, { method: 'POST', body: JSON.stringify({ action: 'reject' }) }), 'Rejected')}>Reject</button>
            </div>
          ))}
        </section>
      )}

      <h3 className="dp-h3">Payouts, last 7 days</h3>
      <div className="dp-tablewrap">
        <table className="dp-table">
          <thead><tr><th>When</th><th>Rider</th><th>How</th><th>Amount</th><th>Status</th><th>UTR</th><th /></tr></thead>
          <tbody>
            {d.payouts.length === 0 && <tr><td colSpan={7} className="dp-sub">No payouts yet.</td></tr>}
            {d.payouts.map((p) => {
              const s = ST[p.status] || ST.processed;
              return (
                <tr key={p.id}>
                  <td>{when(p.createdAt)}</td>
                  <td>{p.name}</td>
                  <td>{p.provider === 'razorpayx' ? `UPI → ${p.vpa}` : p.provider === 'netting' ? 'Kept cash as pay' : 'By hand'}</td>
                  <td><b>{money(p.provider === 'netting' ? p.cashAdjusted : p.amount + p.cashAdjusted)}</b></td>
                  <td><span className="dp-chip" style={{ background: s[1], color: s[2] }}>{s[0]}</span>{p.failure && p.status === 'failed' && <div className="dp-sub">{p.failure}</div>}</td>
                  <td className="dp-sub">{p.utr || '—'}</td>
                  <td>{p.provider === 'razorpayx' && ['failed', 'reversed'].includes(p.status) && (
                    <button className="dp-link" disabled={busy} onClick={() => act(() => call(`/rider-pay/payouts/${p.id}/retry`, { method: 'POST' }), 'Retried')}>Retry</button>
                  )}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {d.runs.some((r) => Number(r.sent) > 0 || Number(r.netted) > 0) && (
        <p className="dp-sub" style={{ marginTop: 8 }}>
          Recent runs: {d.runs.filter((r) => Number(r.sent) > 0 || Number(r.netted) > 0).slice(0, 5).map((r) => `${when(r.created_at)} (${r.trigger === 'auto' ? 'automatic' : r.actor}: sent ${money(Number(r.sent))}, kept ${money(Number(r.netted))})`).join(' · ')}
        </p>
      )}
    </div>
  );
}

const CSS = `
.dp h3{font-size:15px;color:${C.ink};margin:0 0 8px}
.dp-h3{margin:16px 0 8px!important}
.dp-err{background:#fdecea;color:#a32d2d;border-radius:10px;padding:10px 12px;font-size:13px;margin-bottom:12px}
.dp-status{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.dp-status span{font-size:12px;font-weight:800;padding:5px 10px;border-radius:99px}
.dp-status .ok{background:${C.greenSoft};color:${C.greenDeep}}
.dp-status .bad{background:#fdecea;color:#a32d2d}
.dp-card{background:#fff;border:1px solid ${C.line};border-radius:16px;padding:14px;margin-bottom:12px;display:grid;gap:10px}
.dp-modes{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px}
.dp-modes button{text-align:left;border:1px solid ${C.line};background:#fff;border-radius:12px;padding:10px 12px;cursor:pointer;display:grid;gap:2px}
.dp-modes button b{font-size:13.5px;color:${C.ink}}
.dp-modes button span{font-size:12px;color:${C.muted}}
.dp-modes button[data-on="1"]{border-color:${C.green};background:${C.greenSoft};box-shadow:inset 0 0 0 1px ${C.green}}
.dp-modes button:disabled{opacity:.5;cursor:not-allowed}
.dp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}
.dp-grid label{display:grid;gap:4px;font-size:12px;font-weight:700;color:${C.muted}}
.dp input,.dp select{border:1px solid ${C.line};border-radius:9px;padding:8px 10px;font-size:13px;background:#fff;color:${C.ink};min-width:0}
.dp-check{display:flex;gap:8px;align-items:center;font-size:13px;color:${C.ink};font-weight:600}
.dp-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.dp-sub{font-size:11.5px;color:${C.muted}}
.dp-btn{background:${C.green};color:#fff;border:none;border-radius:10px;padding:9px 14px;font-weight:800;font-size:13px;cursor:pointer}
.dp-btn.ghost{background:#fff;color:${C.ink};border:1px solid ${C.line}}
.dp-btn.small{padding:6px 12px;font-size:12px}
.dp-btn:disabled{opacity:.5;cursor:default}
.dp-link{background:none;border:none;padding:0 4px;color:${C.greenDeep};font-weight:800;font-size:12.5px;cursor:pointer}
.dp-link.danger{color:#a32d2d}
.dp-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:12px}
.dp-tiles>div{background:#fff;border:1px solid ${C.line};border-radius:14px;padding:12px}
.dp-tiles .k{font-size:11.5px;color:${C.muted};font-weight:700}
.dp-tiles .v{font-size:21px;font-weight:900;color:${C.ink};font-variant-numeric:tabular-nums}
.dp-tiles .go{background:${C.greenSoft};border-color:#b9dfbb}
.dp-tiles .owe{background:${C.orangeSoft};border-color:#f3d9a8}
.dp-tablewrap{overflow-x:auto;background:#fff;border:1px solid ${C.line};border-radius:14px;margin-bottom:12px}
.dp-table{width:100%;border-collapse:collapse;font-size:12.5px;font-variant-numeric:tabular-nums}
.dp-table th{text-align:left;font-size:11px;color:${C.muted};font-weight:800;padding:8px 10px;border-bottom:1px solid ${C.line};white-space:nowrap}
.dp-table td{padding:8px 10px;border-bottom:1px solid ${C.line};color:${C.ink};vertical-align:top}
.dp-owe{color:${C.orangeDeep};font-weight:900}
.dp-actions{white-space:nowrap}
.dp-chip{font-size:11px;font-weight:800;padding:2px 8px;border-radius:99px;white-space:nowrap}
.dp-req{display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-top:1px solid ${C.line};padding-top:8px}
`;
