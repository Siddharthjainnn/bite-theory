'use client';

/**
 * Rider screen: "My pay & cash" (daily pay).
 *  - what happens at the next daily run: keep ₹X of your cash as pay, ₹Y sent
 *    to your UPI ID, or ₹Z cash still to hand over
 *  - UPI ID for daily pay (admin approves new / changed IDs)
 *  - hand in COD cash: pay by UPI (Razorpay) or a 6-digit code at the counter
 *  - payouts (with UTR) and cash hand-ins
 * Data: /api/rider-pay/me (rider token).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { C, money } from '../lib/bite';
import { openRazorpay } from '../lib/razorpay';

type Payout = {
  id: number; date: string | null; amount: number; cashAdjusted: number; provider: string;
  status: string; utr: string | null; failure: string | null; vpa: string | null; createdAt: string;
};
type Deposit = { amount: number; via: string; note: string | null; createdAt: string };
type Handover = {
  id: number; code: string; amount: number; received: number | null; status: 'open' | 'received';
  expiresAt: string; receivedAt: string | null; receivedBy: string | null; outlet: string | null;
};
export type Wallet = {
  balance: { earned: number; paid: number; due: number; cash: number; exposure: number; owed: number };
  cashCap: number;
  next: {
    keep: number; transfer: number; rollover: number; cashOwed: number;
    action: 'transfer' | 'manual' | 'hold' | 'none'; reason: string;
    mode: 'off' | 'approve' | 'auto'; at: string | null; minPayout: number;
  };
  vpa: { current: string | null; name: string | null; pending: string | null; pendingName: string | null };
  payouts: Payout[]; deposits: Deposit[]; handover: Handover | null;
  upi: { ready: boolean; keyId: string };
  payoutsReady: boolean;
};

const STATUS: Record<string, { t: string; bg: string; fg: string }> = {
  processed: { t: 'Paid', bg: C.greenSoft, fg: C.greenDeep },
  processing: { t: 'Sending', bg: C.orangeSoft, fg: C.orangeDeep },
  queued: { t: 'Queued', bg: C.orangeSoft, fg: C.orangeDeep },
  pending: { t: 'Sending', bg: C.orangeSoft, fg: C.orangeDeep },
  failed: { t: 'Failed', bg: '#fdecea', fg: '#a32d2d' },
  reversed: { t: 'Returned', bg: '#fdecea', fg: '#a32d2d' },
  cancelled: { t: 'Cancelled', bg: '#f1f3f2', fg: C.muted },
};
const VIA: Record<string, string> = {
  upi: '📲 UPI', counter: '🏪 Counter', netting: '🔁 Kept as pay', admin: '🧾 Kitchen',
};

const when = (s: string) =>
  new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function RiderWallet({
  api, refreshKey, riderName, riderMobile,
}: {
  api: (path: string, init?: RequestInit) => Promise<unknown>;
  refreshKey: number;
  riderName?: string;
  riderMobile?: string;
}) {
  const [w, setW] = useState<Wallet | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'none' | 'vpa' | 'upi' | 'counter' | 'history'>('none');
  const [amount, setAmount] = useState('');
  const [vpa, setVpa] = useState('');
  const [vpaName, setVpaName] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const last = useRef(0);

  const load = useCallback(async () => {
    try { setW((await api('/rider-pay/me')) as Wallet); setErr(''); }
    catch { /* older backend: hide */ }
  }, [api]);

  useEffect(() => {
    if (Date.now() - last.current < 20_000 && refreshKey > 1) return;
    last.current = Date.now();
    void Promise.resolve().then(load);
  }, [load, refreshKey]);

  /* While a counter code is open: tick the countdown and watch for the cashier. */
  const open = w?.handover?.status === 'open';
  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => { setNow(Date.now()); void load(); }, 4000);
    return () => clearInterval(t);
  }, [open, load]);

  if (!w) return null;
  const b = w.balance;
  const n = w.next;
  const owe = n.cashOwed;
  const runAt = n.at ? new Date(n.at).toLocaleString('en-IN', { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : null;

  const call = async (path: string, body: unknown, method = 'POST') =>
    api(path, { method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });

  const saveVpa = async () => {
    setBusy(true); setErr('');
    try { await call('/rider-pay/me/vpa', { vpa: vpa.trim(), name: vpaName.trim() }, 'PUT'); setMode('none'); await load(); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not save'); }
    finally { setBusy(false); }
  };

  const payUpi = async () => {
    const amt = Number(amount);
    setBusy(true); setErr('');
    try {
      const o = (await call('/rider-pay/me/deposit/upi', { amount: amt })) as {
        keyId: string; orderId: string; amountPaise: number; name?: string; mobile?: string;
      };
      const r = await openRazorpay({
        keyId: o.keyId, amount: o.amountPaise, currency: 'INR', orderId: o.orderId,
        name: 'Bites Theory', description: 'COD cash deposit',
        prefill: { name: o.name || riderName, contact: o.mobile || riderMobile },
      });
      await call('/rider-pay/me/deposit/upi/verify', {
        orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature,
      });
      setMode('none'); setAmount(''); await load();
    } catch (e) { setErr(e instanceof Error ? e.message : 'Payment failed'); }
    finally { setBusy(false); }
  };

  const makeCode = async () => {
    setBusy(true); setErr('');
    try { await call('/rider-pay/me/handover', { amount: Number(amount) }); await load(); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not create a code'); }
    finally { setBusy(false); }
  };

  const cancelCode = async () => {
    try { await call('/rider-pay/me/handover/cancel', {}); await load(); setMode('none'); } catch { /* ignore */ }
  };

  const startHandIn = (m: 'upi' | 'counter') => {
    setMode(m); setErr('');
    setAmount(String(Math.round((owe > 0 ? owe : b.cash) * 100) / 100));
  };

  /* headline */
  let head: { icon: string; title: string; sub: string; tone: 'green' | 'orange' | 'grey' };
  if (owe > 0) {
    head = {
      icon: '💵', tone: 'orange', title: `Hand in ${money(owe)} cash`,
      sub: n.keep > 0 ? `You keep ${money(n.keep)} of your cash as pay. Hand in the rest by UPI or at the counter.`
        : 'Pay it by UPI from here, or hand it over at the kitchen counter.',
    };
  } else if (n.transfer > 0 || n.rollover > 0) {
    const amt = n.transfer || n.rollover;
    head = {
      icon: '💸', tone: 'green', title: `${money(amt)} coming to you`,
      sub: n.action === 'hold' && !w.vpa.current ? 'Add your UPI ID to get paid daily.'
        : n.action === 'hold' ? n.reason
          : n.action === 'manual' ? 'The kitchen will pay you by hand.'
            : n.reason ? n.reason
              : runAt && n.mode === 'auto' ? `Sent to your UPI ID ${runAt}${n.keep > 0 ? ` · you keep ${money(n.keep)} cash as pay` : ''}`
                : `Sent to your UPI ID with the next daily payout${n.keep > 0 ? ` · you keep ${money(n.keep)} cash as pay` : ''}`,
    };
  } else {
    head = { icon: '✅', tone: 'grey', title: 'All settled', sub: 'Nothing owed either way right now.' };
  }
  const toneBg = head.tone === 'orange' ? C.orangeSoft : head.tone === 'green' ? C.greenSoft : '#f3f6f4';
  const toneBd = head.tone === 'orange' ? '#f3d9a8' : head.tone === 'green' ? '#b9dfbb' : C.line;
  const h = w.handover;
  const left = h?.status === 'open' ? Math.max(0, Math.round((new Date(h.expiresAt).getTime() - now) / 1000)) : 0;

  return (
    <div id="wallet" style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 16, padding: 14, margin: '0 14px 12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
        <b style={{ fontSize: 14 }}>👛 My pay &amp; cash</b>
        <button onClick={() => setMode(mode === 'history' ? 'none' : 'history')} style={link}>
          {mode === 'history' ? 'Hide' : 'History ▾'}
        </button>
      </div>

      <div style={{ background: toneBg, border: `1px solid ${toneBd}`, borderRadius: 14, padding: 12, display: 'flex', gap: 10 }}>
        <span style={{ fontSize: 24 }} aria-hidden>{head.icon}</span>
        <div>
          <div style={{ fontWeight: 900, fontSize: 16, color: C.ink }}>{head.title}</div>
          <div style={{ fontSize: 12.5, color: C.muted, marginTop: 2 }}>{head.sub}</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, margin: '10px 0' }}>
        <div style={tile}><div style={k}>Unpaid pay</div><div style={v}>{money(b.due)}</div></div>
        <div style={tile}><div style={k}>Cash with you</div><div style={v}>{money(b.cash)}</div></div>
      </div>

      {/* hand in cash */}
      {b.cash > 0 && h?.status !== 'open' && mode !== 'upi' && mode !== 'counter' && (
        <div style={{ display: 'grid', gridTemplateColumns: w.upi.ready ? '1fr 1fr' : '1fr', gap: 8 }}>
          {w.upi.ready && <button style={btn} onClick={() => startHandIn('upi')}>📲 Pay cash by UPI</button>}
          <button style={{ ...btn, background: '#fff', color: C.ink, border: `1px solid ${C.line}` }} onClick={() => startHandIn('counter')}>
            🏪 Hand over at counter
          </button>
        </div>
      )}

      {(mode === 'upi' || (mode === 'counter' && h?.status !== 'open')) && (
        <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 12, display: 'grid', gap: 8 }}>
          <div style={{ fontSize: 12.5, color: C.muted }}>
            {mode === 'upi'
              ? 'Pay from your own UPI app. You keep the cash. It is marked deposited at once.'
              : 'Get a code, show it at the kitchen counter and hand over the cash. The cashier enters the code and the amount counted.'}
          </div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 800 }}>₹
            <input type="number" inputMode="decimal" min={1} max={b.cash} value={amount}
              onChange={(e) => setAmount(e.target.value)} aria-label="Amount" style={input} />
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button style={{ ...btn, flex: 1 }} disabled={busy || !(Number(amount) > 0)} onClick={mode === 'upi' ? payUpi : makeCode}>
              {busy ? 'Please wait…' : mode === 'upi' ? `Pay ${money(Number(amount) || 0)}` : 'Get hand-over code'}
            </button>
            <button style={{ ...btn, background: '#fff', color: C.ink, border: `1px solid ${C.line}` }} onClick={() => setMode('none')}>Cancel</button>
          </div>
        </div>
      )}

      {h?.status === 'open' && (
        <div style={{ border: `2px dashed ${C.green}`, borderRadius: 14, padding: 14, textAlign: 'center', background: C.greenSoft }}>
          <div style={{ fontSize: 12.5, color: C.muted }}>Show this at the counter with {money(h.amount)} cash</div>
          <div style={{ fontSize: 40, fontWeight: 900, letterSpacing: 8, color: C.greenDeep, margin: '6px 0' }}>{h.code}</div>
          <div style={{ fontSize: 12, color: C.muted }}>
            Valid {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} · waiting for the cashier…
          </div>
          <button style={{ ...link, marginTop: 8 }} onClick={cancelCode}>Cancel code</button>
        </div>
      )}
      {h?.status === 'received' && (
        <div style={{ border: `1px solid #b9dfbb`, borderRadius: 14, padding: 12, background: C.greenSoft, fontSize: 13 }}>
          ✅ <b>{money(Number(h.received))} received</b>{h.outlet ? ` at ${h.outlet}` : ''}{h.receivedBy ? ` by ${h.receivedBy}` : ''}
          {h.receivedAt ? ` · ${when(h.receivedAt)}` : ''}
          {Number(h.received) !== Number(h.amount) && (
            <div style={{ color: '#a32d2d', fontWeight: 700, marginTop: 4 }}>
              You said {money(h.amount)}. If this is wrong, tell the kitchen now.
            </div>
          )}
        </div>
      )}

      {/* UPI ID for daily pay */}
      <div style={{ marginTop: 10, fontSize: 12.5, display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
        <div>
          <span style={{ color: C.muted }}>Daily pay to: </span>
          {w.vpa.current ? <b>{w.vpa.current}</b> : <b style={{ color: '#a32d2d' }}>no UPI ID yet</b>}
          {w.vpa.pending && <div style={{ color: C.orangeDeep, fontWeight: 700 }}>{w.vpa.pending}: waiting for approval</div>}
        </div>
        {mode !== 'vpa' && (
          <button style={link} onClick={() => { setMode('vpa'); setVpa(w.vpa.pending || w.vpa.current || ''); setVpaName(w.vpa.pendingName || w.vpa.name || riderName || ''); }}>
            {w.vpa.current || w.vpa.pending ? 'Change' : 'Add UPI ID'}
          </button>
        )}
      </div>
      {mode === 'vpa' && (
        <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 12, display: 'grid', gap: 8, marginTop: 8 }}>
          <input placeholder="UPI ID, e.g. 98xxxxxx10@ybl" value={vpa} onChange={(e) => setVpa(e.target.value)} style={input} aria-label="UPI ID" autoCapitalize="none" />
          <input placeholder="Name on bank account" value={vpaName} onChange={(e) => setVpaName(e.target.value)} style={input} aria-label="Name on bank account" />
          <div style={{ fontSize: 11.5, color: C.muted }}>For your safety the kitchen approves a new or changed UPI ID before money is sent to it.</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button style={{ ...btn, flex: 1 }} disabled={busy} onClick={saveVpa}>Save</button>
            <button style={{ ...btn, background: '#fff', color: C.ink, border: `1px solid ${C.line}` }} onClick={() => setMode('none')}>Cancel</button>
          </div>
        </div>
      )}

      {err && <div style={{ color: '#a32d2d', fontSize: 12.5, fontWeight: 700, marginTop: 8 }}>{err}</div>}

      {mode === 'history' && (
        <div style={{ marginTop: 10 }}>
          <div style={{ fontWeight: 800, fontSize: 12.5, margin: '4px 0' }}>Payouts</div>
          {w.payouts.length === 0 && <div style={{ fontSize: 12, color: C.muted }}>No payouts yet.</div>}
          {w.payouts.map((p) => {
            const st = STATUS[p.status] || STATUS.processed;
            const isNet = p.provider === 'netting';
            return (
              <div key={p.id} style={row}>
                <div>
                  <b>{isNet ? `Kept ${money(p.cashAdjusted)} cash as pay` : `${money(p.amount)} ${p.provider === 'razorpayx' ? `to ${p.vpa || 'UPI'}` : 'paid'}`}</b>
                  {p.cashAdjusted > 0 && !isNet && <span> + {money(p.cashAdjusted)} cash kept</span>}
                  <div style={{ color: C.muted, fontSize: 11 }}>
                    {when(p.createdAt)}{p.utr ? ` · UTR ${p.utr}` : ''}{p.failure && p.status === 'failed' ? ` · ${p.failure}` : ''}
                  </div>
                </div>
                <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 99, background: st.bg, color: st.fg, height: 'fit-content' }}>{st.t}</span>
              </div>
            );
          })}
          <div style={{ fontWeight: 800, fontSize: 12.5, margin: '12px 0 4px' }}>Cash handed in</div>
          {w.deposits.length === 0 && <div style={{ fontSize: 12, color: C.muted }}>Nothing yet.</div>}
          {w.deposits.map((d, i) => (
            <div key={i} style={row}>
              <div>
                {VIA[d.via] || '🧾 Kitchen'} · <b>{money(d.amount)}</b>
                <div style={{ color: C.muted, fontSize: 11 }}>{when(d.createdAt)}{d.note ? ` · ${d.note}` : ''}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const link: React.CSSProperties = { background: 'none', border: 'none', padding: 0, color: C.greenDeep, fontWeight: 800, fontSize: 12.5, cursor: 'pointer' };
const btn: React.CSSProperties = { background: C.green, color: '#fff', border: 'none', borderRadius: 12, padding: '11px 12px', fontWeight: 800, fontSize: 13.5, cursor: 'pointer' };
const input: React.CSSProperties = { border: `1px solid ${C.line}`, borderRadius: 10, padding: '10px 12px', fontSize: 15, width: '100%', boxSizing: 'border-box' };
const tile: React.CSSProperties = { background: '#f7faf8', border: `1px solid ${C.line}`, borderRadius: 12, padding: 10 };
const k: React.CSSProperties = { fontSize: 11, color: C.muted, fontWeight: 700 };
const v: React.CSSProperties = { fontSize: 18, fontWeight: 900, color: C.ink };
const row: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', gap: 8, padding: '7px 0', borderBottom: `1px solid ${C.line}`, fontSize: 12.5 };
