'use client';

/**
 * POS → "Rider cash": a rider hands over the COD cash they collected.
 * The rider's app shows a 6-digit code; the cashier types it, counts the
 * notes, enters what was counted and confirms. The rider's app shows the
 * receipt; the amount is marked deposited at once.
 */
import { useState } from 'react';
import { C } from '../../lib/bite';
import type { PosApi, RiderHandover } from '../../lib/pos';

const rs = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export default function RiderCashDrawer({
  api, outletId, outletName, onClose, showToast,
}: { api: PosApi; outletId: number | null; outletName?: string; onClose: () => void; showToast: (m: string) => void }) {
  const [code, setCode] = useState('');
  const [h, setH] = useState<RiderHandover | null>(null);
  const [counted, setCounted] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ name: string; amount: number; cashLeft: number } | null>(null);

  const find = async () => {
    if (!/^\d{6}$/.test(code)) { showToast('The code has 6 digits'); return; }
    setBusy(true);
    try { const r = await api.riderHandover(code); setH(r); setCounted(String(r.amount)); }
    catch (e) { showToast(e instanceof Error ? e.message : 'Code not found'); }
    finally { setBusy(false); }
  };

  const receive = async () => {
    if (!h) return;
    const amt = Number(counted);
    if (!(amt > 0)) { showToast('Enter the amount you counted'); return; }
    setBusy(true);
    try {
      const r = await api.receiveRiderCash(code, amt, outletId);
      setDone({ name: h.name, amount: r.amount, cashLeft: r.cashLeft });
      showToast(`${rs(r.amount)} received from ${h.name}`);
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not record'); }
    finally { setBusy(false); }
  };

  const reset = () => { setCode(''); setH(null); setCounted(''); setDone(null); };
  const differs = h && Math.abs(Number(counted) - h.amount) > 0.5;

  return (
    <div className="pos-drawer-bg" onClick={onClose} role="presentation">
      <div className="pos-drawer" role="dialog" aria-label="Receive rider cash" onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 420, padding: 18, overflowY: 'auto', display: 'block' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ margin: 0, color: C.dark }}>🛵 Rider cash{outletName ? ` · ${outletName}` : ''}</h3>
          <button className="pos-ghost" onClick={onClose} aria-label="Close">✕</button>
        </div>

        {done ? (
          <div style={{ textAlign: 'center', padding: '10px 0' }}>
            <div style={{ fontSize: 40 }}>✅</div>
            <div style={{ fontWeight: 900, fontSize: 20, color: C.dark }}>{rs(done.amount)} received</div>
            <div style={{ color: C.muted, margin: '4px 0 14px' }}>from {done.name} · still holding {rs(done.cashLeft)}</div>
            <button className="pos-go pos-press" onClick={reset}>Next rider</button>
          </div>
        ) : !h ? (
          <>
            <p style={{ color: C.muted, fontSize: 13, margin: '0 0 10px' }}>
              Ask the rider to open <b>My pay &amp; cash → Hand over at counter</b> and read out the 6-digit code.
            </p>
            <input autoFocus inputMode="numeric" maxLength={6} placeholder="6-digit code" value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => e.key === 'Enter' && find()}
              style={{ width: '100%', boxSizing: 'border-box', fontSize: 28, letterSpacing: 8, textAlign: 'center', padding: 12, borderRadius: 12, border: `1px solid ${C.line}` }}
              aria-label="Hand-over code" />
            <button className="pos-go pos-press" style={{ width: '100%', marginTop: 10 }} disabled={busy || code.length !== 6} onClick={find}>
              {busy ? 'Checking…' : 'Find'}
            </button>
          </>
        ) : (
          <>
            <div style={{ background: '#f6f9f7', border: `1px solid ${C.line}`, borderRadius: 12, padding: 12, marginBottom: 10 }}>
              <div style={{ fontWeight: 900, fontSize: 16, color: C.dark }}>{h.name}</div>
              <div style={{ color: C.muted, fontSize: 12.5 }}>{h.mobile} · holding {rs(h.cashHeld)} in cash</div>
              <div style={{ marginTop: 6, fontSize: 14 }}>Says he is handing over <b>{rs(h.amount)}</b></div>
            </div>
            <label style={{ display: 'grid', gap: 4, fontSize: 12.5, fontWeight: 700, color: C.muted }}>
              Count the notes. Amount you counted (₹)
              <input autoFocus type="number" inputMode="decimal" min={1} value={counted} onChange={(e) => setCounted(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && receive()}
                style={{ fontSize: 24, fontWeight: 900, padding: 10, borderRadius: 12, border: `1px solid ${C.line}` }} />
            </label>
            {differs && (
              <div style={{ color: RED, fontWeight: 700, fontSize: 12.5, marginTop: 6 }}>
                Differs from what the rider said ({rs(h.amount)}). Only the counted amount is recorded; the rider sees it.
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button className="pos-ghost" onClick={reset}>Back</button>
              <button className="pos-go pos-press" style={{ flex: 1 }} disabled={busy} onClick={receive}>
                {busy ? 'Saving…' : `Received ${rs(Number(counted) || 0)}`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const RED = '#d64545';
