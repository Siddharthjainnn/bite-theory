'use client';

/**
 * /t/<token> — the customer's tracking page for a partner kitchen's order
 * delivered by a Bites Theory rider. No sign-in: the long random token in the
 * link is the key. Refreshes every 10 s while the order is moving.
 */
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { API_BASE, C } from '../../lib/bite';

type Track = {
  merchantName: string; merchantPhone: string | null; orderNumber: string; merchantRef: string | null;
  status: string; statusText: string; test: boolean;
  steps: { key: string; label: string; at: string | null }[];
  rider: { name: string; phone: string | null } | null;
  riderPos: { lat: number; lng: number } | null; etaMin: number | null;
  pickup: { name: string; lat: number | null; lng: number | null };
  drop: { address: string; lat: number | null; lng: number | null };
  otp: string | null; cashToPay: number; updatedAt: string;
};

const time = (s: string | null) => (s ? new Date(s).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '');

export default function TrackPage() {
  const params = useParams<{ token: string }>();
  const token = String(params?.token || '');
  const [t, setT] = useState<Track | null>(null);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${API_BASE}/merchant-track/${encodeURIComponent(token)}`, { cache: 'no-store' });
      if (r.status === 404) { setErr('This tracking link is not valid. Check the message from the restaurant.'); return; }
      if (!r.ok) throw new Error('busy');
      setT(await r.json()); setErr('');
    } catch { setErr((e) => e || 'Could not refresh. Retrying…'); }
  }, [token]);

  useEffect(() => {
    void Promise.resolve().then(load);
    const id = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 10_000);
    return () => clearInterval(id);
  }, [load]);

  const live = t && !['delivered', 'cancelled'].includes(t.status);
  const centre = t?.riderPos || (t?.drop.lat != null ? { lat: t.drop.lat, lng: t.drop.lng! } : null);
  const d = 0.01;

  return (
    <div className="tk">
      <style>{CSS}</style>
      <header className="tk-top">
        <div className="tk-eyebrow">Delivery by Bites Theory</div>
        <div className="tk-brand">{t?.merchantName || 'Your order'}</div>
        {t && <div className="tk-order">Order {t.merchantRef || t.orderNumber}</div>}
      </header>
      <main className="tk-main">
        {!t && !err && <div className="tk-card tk-center">Loading…</div>}
        {err && !t && <div className="tk-card tk-center">{err}</div>}
        {t && (
          <>
            {t.test && <div className="tk-test">Test order: no rider is coming.</div>}
            <div className="tk-card tk-status" data-s={t.status}>
              <div className="tk-big">{t.statusText}</div>
              {live && t.etaMin != null && <div className="tk-eta">About {t.etaMin} min away</div>}
              {t.status === 'delivered' && <div className="tk-eta">Enjoy your meal!</div>}
            </div>

            {live && t.otp && (
              <div className="tk-card tk-otp">
                <div>Give this code to the rider</div>
                <b aria-label={`Code ${t.otp.split('').join(' ')}`}>{t.otp}</b>
                {t.cashToPay > 0 && <div className="tk-cash">Pay ₹{t.cashToPay.toLocaleString('en-IN')} to the rider (cash or UPI)</div>}
              </div>
            )}
            {live && !t.otp && t.cashToPay > 0 && (
              <div className="tk-card tk-otp"><div className="tk-cash">Pay ₹{t.cashToPay.toLocaleString('en-IN')} to the rider (cash or UPI)</div></div>
            )}

            {live && t.rider && (
              <div className="tk-card tk-rider">
                <div><div className="tk-muted">Your rider</div><b>{t.rider.name}</b></div>
                {t.rider.phone && <a href={`tel:${t.rider.phone}`} className="tk-call">Call</a>}
              </div>
            )}

            {live && centre && (
              <div className="tk-card tk-map">
                <iframe
                  title="Where your order is"
                  src={`https://www.openstreetmap.org/export/embed.html?bbox=${centre.lng - d},${centre.lat - d},${centre.lng + d},${centre.lat + d}&layer=mapnik&marker=${centre.lat},${centre.lng}`}
                  loading="lazy"
                />
                <div className="tk-muted">{t.riderPos ? 'Rider\'s last location' : 'Delivery location'}</div>
              </div>
            )}

            <div className="tk-card">
              <ol className="tk-steps">
                {t.steps.map((s) => (
                  <li key={s.key} data-done={s.at ? '1' : '0'}>
                    <span className="tk-dot" aria-hidden />
                    <span>{s.label}</span>
                    <span className="tk-muted">{time(s.at)}</span>
                  </li>
                ))}
              </ol>
              <div className="tk-muted tk-addr">To: {t.drop.address}</div>
            </div>

            {live && t.merchantPhone && (
              <a className="tk-help" href={`tel:${t.merchantPhone}`}>Question about your food? Call {t.merchantName}</a>
            )}
            <div className="tk-muted tk-center tk-foot">Updated {time(t.updatedAt)}{err ? ` · ${err}` : ''}</div>
          </>
        )}
      </main>
    </div>
  );
}

const CSS = `
.tk{min-height:100vh;background:${C.bg};color:${C.ink};font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
.tk *{box-sizing:border-box}
.tk-top{background:${C.dark};color:#fff;padding:18px 16px 22px}
.tk-eyebrow{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.green}}
.tk-brand{font-size:21px;font-weight:900;margin-top:2px}
.tk-order{color:#b9d3c6;font-size:13px;margin-top:2px}
.tk-main{max-width:520px;margin:-10px auto 0;padding:0 12px 30px}
.tk-card{background:#fff;border:1px solid ${C.line};border-radius:16px;padding:14px;margin-bottom:10px}
.tk-center{text-align:center}
.tk-muted{color:${C.muted};font-size:12.5px}
.tk-test{background:${C.orangeSoft};color:${C.orangeDeep};font-weight:800;padding:10px 12px;border-radius:12px;margin:12px 0 10px;text-align:center}
.tk-status{text-align:center;border:2px solid ${C.green}}
.tk-status[data-s="cancelled"]{border-color:#e6b3ad}
.tk-big{font-size:22px;font-weight:900}
.tk-eta{color:${C.greenDeep};font-weight:800;margin-top:4px}
.tk-otp{text-align:center;background:${C.orangeSoft};border-color:#f5d9a8}
.tk-otp b{display:block;font-size:38px;letter-spacing:10px;margin:4px 0;color:${C.dark}}
.tk-cash{font-weight:800;color:${C.orangeDeep}}
.tk-rider{display:flex;justify-content:space-between;align-items:center}
.tk-rider b{font-size:17px}
.tk-call{padding:10px 18px;border-radius:12px;background:${C.green};color:#fff;font-weight:900;text-decoration:none}
.tk-map iframe{width:100%;height:220px;border:0;border-radius:12px;display:block;margin-bottom:6px}
.tk-steps{list-style:none;margin:0;padding:0}
.tk-steps li{display:grid;grid-template-columns:18px 1fr auto;gap:10px;align-items:center;padding:7px 0;color:${C.muted};font-weight:700}
.tk-steps li[data-done="1"]{color:${C.ink}}
.tk-dot{width:12px;height:12px;border-radius:50%;border:2px solid ${C.line};background:#fff}
.tk-steps li[data-done="1"] .tk-dot{background:${C.green};border-color:${C.green}}
.tk-addr{margin-top:6px}
.tk-help{display:block;text-align:center;padding:12px;border-radius:12px;border:1.5px solid ${C.line};background:#fff;color:${C.ink};font-weight:800;text-decoration:none;margin-bottom:10px}
.tk-foot{margin-top:6px}
`;
