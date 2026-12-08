'use client';

/**
 * Rider app look: light, rounded cards, a green "today" hero, stat tiles and
 * a floating pill tab bar. Presentational pieces only; all the rider logic
 * (offers, trips, OTP, QR, GPS, cash) stays in page.tsx.
 */

import type { ReactNode } from 'react';

export const R = {
  bg: '#F6F7F3',
  card: '#FFFFFF',
  line: '#ECEFE9',
  ink: '#10231A',
  muted: '#66756C',
  green: '#1E8E4E',
  greenDeep: '#0F5C32',
  greenSoft: '#E7F4EC',
  dark: '#0D3B2E',
  orange: '#F08A24',
  orangeSoft: '#FFF3E6',
  red: '#C2362B',
  redSoft: '#FDECEA',
  blue: '#2563EB',
  blueSoft: '#E8F0FE',
  amber: '#B7791F',
  amberSoft: '#FFF7E0',
  purple: '#7C3AED',
  purpleSoft: '#F1EAFE',
};

export type Tab = 'home' | 'orders' | 'earnings' | 'profile';

const stroke = (d: ReactNode, size = 22, sw = 1.9) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);

export const Icon = {
  home: (s?: number) => stroke(<><rect x="3" y="3" width="7.5" height="9" rx="1.6" /><rect x="13.5" y="3" width="7.5" height="5.5" rx="1.6" /><rect x="3" y="15" width="7.5" height="6" rx="1.6" /><rect x="13.5" y="11.5" width="7.5" height="9.5" rx="1.6" /></>, s),
  orders: (s?: number) => stroke(<><path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21z" /><path d="M9 8h6M9 12h6M9 16h3" /></>, s),
  wallet: (s?: number) => stroke(<><rect x="3" y="6" width="18" height="14" rx="2.5" /><path d="M3 10h18M16 15h2" /><path d="M6 6V5a2 2 0 0 1 2-2h9" /></>, s),
  user: (s?: number) => stroke(<><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>, s),
  bag: (s?: number) => stroke(<><path d="M6 8h12l-1 12H7z" /><path d="M9 8a3 3 0 0 1 6 0" /></>, s),
  rupee: (s?: number) => stroke(<><path d="M7 4h10M7 8h10M7 4c5 0 7 1.5 7 4s-2 4-7 4l7 8" /></>, s),
  cash: (s?: number) => stroke(<><rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 9v.01M18 15v.01" /></>, s),
  bolt: (s?: number) => stroke(<path d="M13 2 4 14h7l-1 8 9-12h-7z" />, s),
  scooter: (s?: number) => stroke(<><circle cx="6" cy="17" r="3" /><circle cx="18" cy="17" r="3" /><path d="M9 17h5l2-6h-4M14 5h2l2 6" /></>, s),
  signal: (s?: number) => stroke(<><circle cx="12" cy="12" r="2" /><path d="M8.5 15.5a5 5 0 0 1 0-7M15.5 8.5a5 5 0 0 1 0 7M5.6 18.4a9 9 0 0 1 0-12.8M18.4 5.6a9 9 0 0 1 0 12.8" /></>, s),
  pin: (s?: number) => stroke(<><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>, s),
  check: (s?: number) => stroke(<path d="M5 12l5 5 9-10" />, s, 2.4),
  phone: (s?: number) => stroke(<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />, s),
  nav: (s?: number) => stroke(<path d="M3 11 21 3l-8 18-2-8z" />, s),
  search: (s?: number) => stroke(<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>, s),
  refresh: (s?: number) => stroke(<><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></>, s),
  shield: (s?: number) => stroke(<><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>, s),
  doc: (s?: number) => stroke(<><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></>, s),
  logout: (s?: number) => stroke(<><path d="M15 4h4v16h-4" /><path d="M10 8l-4 4 4 4M6 12h10" /></>, s),
  chevron: (s?: number) => stroke(<path d="M9 6l6 6-6 6" />, s, 2.2),
  gift: (s?: number) => stroke(<><rect x="3" y="9" width="18" height="12" rx="2" /><path d="M3 13h18M12 9v12M12 9S9 3 6.5 5.5 12 9 12 9zM12 9s3-6 5.5-3.5S12 9 12 9z" /></>, s),
};

/** A friendly delivery scooter for the "today" card. */
export function Scooter({ size = 132 }: { size?: number }) {
  return (
    <svg width={size} height={size * 0.78} viewBox="0 0 170 132" aria-hidden="true">
      <path d="M6 96h34M0 108h26M14 84h20" stroke="rgba(255,255,255,.35)" strokeWidth="4" strokeLinecap="round" />
      <rect x="44" y="34" width="38" height="34" rx="6" fill="#FFB547" />
      <rect x="44" y="34" width="38" height="9" rx="4" fill="#F59E0B" />
      <path d="M58 46h10" stroke="#B45309" strokeWidth="3" strokeLinecap="round" />
      <circle cx="100" cy="22" r="13" fill="#FFFFFF" />
      <path d="M88 20a12 12 0 0 1 24 0v4H88z" fill="#2FB45F" />
      <rect x="94" y="23" width="13" height="5" rx="2" fill="#0D3B2E" opacity=".75" />
      <path d="M92 36h18l8 30H96z" fill="#2FB45F" />
      <path d="M110 40l18 12-4 5-16-9" fill="#2FB45F" />
      <path d="M96 66l-8 22h10l10-22" fill="#0D3B2E" />
      <path d="M40 92c0-14 12-22 30-22h50l16-30h10l-14 34c8 4 13 11 13 18z" fill="#FFFFFF" />
      <path d="M58 84h60" stroke="#2FB45F" strokeWidth="6" strokeLinecap="round" />
      <path d="M134 34h12" stroke="#0D3B2E" strokeWidth="5" strokeLinecap="round" />
      <circle cx="54" cy="104" r="17" fill="#0D3B2E" />
      <circle cx="54" cy="104" r="7" fill="#D7E4DC" />
      <circle cx="140" cy="104" r="17" fill="#0D3B2E" />
      <circle cx="140" cy="104" r="7" fill="#D7E4DC" />
    </svg>
  );
}

export function TabBar({ tab, onTab, active }: { tab: Tab; onTab: (t: Tab) => void; active: number }) {
  const items: { key: Tab; label: string; icon: ReactNode }[] = [
    { key: 'home', label: 'Home', icon: Icon.home() },
    { key: 'orders', label: 'Orders', icon: Icon.orders() },
    { key: 'earnings', label: 'Earnings', icon: Icon.wallet() },
    { key: 'profile', label: 'Profile', icon: Icon.user() },
  ];
  return (
    <nav className="rp-tabbar" aria-label="Rider sections">
      {items.map((it) => (
        <button key={it.key} type="button" className={`rp-tab ${tab === it.key ? 'on' : ''}`}
          aria-current={tab === it.key ? 'page' : undefined} onClick={() => onTab(it.key)}>
          <span className="rp-tab-ic">
            {it.icon}
            {it.key === 'orders' && active > 0 && <span className="rp-tab-badge">{active}</span>}
          </span>
          <span className="rp-tab-l">{it.label}</span>
        </button>
      ))}
    </nav>
  );
}

export function Stat({ icon, tint, bg, label, value, sub }: {
  icon: ReactNode; tint: string; bg: string; label: string; value: ReactNode; sub?: ReactNode;
}) {
  return (
    <div className="rp-stat">
      <span className="rp-stat-ic" style={{ background: bg, color: tint }}>{icon}</span>
      <span className="rp-stat-l">{label}</span>
      <span className="rp-stat-v">{value}</span>
      {sub && <span className="rp-stat-s">{sub}</span>}
    </div>
  );
}

export function SectionHead({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="rp-sec">
      <h2>{title}</h2>
      {action}
    </div>
  );
}

export const RIDER_CSS = `
.rp{min-height:100vh;background:${R.bg};font-family:'Poppins',system-ui,-apple-system,'Segoe UI',sans-serif;color:${R.ink};
  max-width:480px;margin:0 auto;padding:0 0 118px;-webkit-tap-highlight-color:transparent}
.rp *{box-sizing:border-box}
.rp button{font-family:inherit}
.rp-pad{padding:0 16px}

/* header */
.rp-top{display:flex;align-items:center;gap:12px;padding:18px 16px 14px}
.rp-ava{width:58px;height:58px;border-radius:29px;flex:none;display:grid;place-items:center;font-weight:700;font-size:22px;
  color:${R.greenDeep};background:${R.greenSoft};border:3px solid #CFEBD9;overflow:hidden}
.rp-ava img{width:100%;height:100%;object-fit:cover}
.rp-hi{font-size:13.5px;color:${R.muted}}
.rp-name{font-size:20px;font-weight:700;line-height:1.2;display:flex;align-items:center;gap:6px}
.rp-role{font-size:13px;color:${R.muted}}
.rp-gps{margin-left:auto;flex:none;display:flex;align-items:center;gap:6px;height:36px;padding:0 12px;border-radius:18px;
  background:#fff;border:1px solid ${R.line};font-size:12px;font-weight:600;color:${R.muted}}
.rp-gps i{width:8px;height:8px;border-radius:4px;background:#B8C2BC}
.rp-gps[data-on="1"] i{background:#22C55E;box-shadow:0 0 0 4px rgba(34,197,94,.18)}

/* cards */
.rp-card{background:${R.card};border:1px solid ${R.line};border-radius:22px;padding:16px;box-shadow:0 4px 18px rgba(16,35,26,.04)}
.rp-mt{margin-top:14px}

/* duty switch */
.rp-duty{display:flex;align-items:center;gap:14px}
.rp-duty .rp-duty-ic{width:52px;height:52px;border-radius:26px;flex:none;display:grid;place-items:center;color:#fff;background:#9AA7B5}
.rp-duty[data-on="1"] .rp-duty-ic{color:#fff;background:${R.green};box-shadow:0 0 0 6px ${R.greenSoft}}
.rp-duty b{display:block;font-size:17px;font-weight:700}
.rp-duty div span{display:block;font-size:13px;color:${R.muted};line-height:1.35}
.rp-switch{margin-left:auto;flex:none;position:relative;width:118px;height:46px;border-radius:23px;border:0;cursor:pointer;
  background:#E9EEF3;color:#5B6B7B;font-weight:700;font-size:13px;letter-spacing:.06em;text-align:right;padding:0 16px 0 0;
  box-shadow:inset 0 2px 6px rgba(0,0,0,.06);transition:background .2s}
.rp-switch::before{content:'';position:absolute;top:5px;left:5px;width:36px;height:36px;border-radius:18px;background:#fff;
  box-shadow:0 3px 8px rgba(0,0,0,.18);transition:transform .22s}
.rp-switch[aria-checked="true"]{background:${R.green};color:#fff;text-align:left;padding:0 0 0 16px}
.rp-switch[aria-checked="true"]::before{transform:translateX(72px)}
.rp-switch:disabled{opacity:.6}

/* today hero */
.rp-hero{position:relative;overflow:hidden;border-radius:24px;padding:20px;color:#fff;
  background:radial-gradient(120% 140% at 100% 0%,#2FA35C 0%,#1E7F45 45%,#0F5C32 100%);box-shadow:0 14px 30px rgba(15,92,50,.25)}
.rp-hero-k{display:flex;align-items:center;gap:10px;font-size:15px;font-weight:600}
.rp-hero-k span{width:38px;height:38px;border-radius:19px;background:rgba(255,255,255,.18);display:grid;place-items:center}
.rp-hero-v{margin-top:16px;font-size:40px;font-weight:700;line-height:1;letter-spacing:-.01em}
.rp-hero-s{margin-top:12px;display:flex;flex-wrap:wrap;gap:8px}
.rp-hero-s span{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:12px;background:rgba(255,255,255,.14);
  font-size:12.5px;font-weight:600}
.rp-hero-art{position:absolute;right:-6px;bottom:6px;pointer-events:none}

/* stats */
.rp-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:14px}
.rp-stat{background:#fff;border:1px solid ${R.line};border-radius:20px;padding:13px 12px;display:flex;flex-direction:column;gap:3px;min-width:0}
.rp-stat-ic{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;margin-bottom:6px}
.rp-stat-l{font-size:12px;color:${R.muted};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-stat-v{font-size:19px;font-weight:700;white-space:nowrap}
.rp-stat-s{font-size:11px;color:${R.muted};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

/* section heads + quick tiles */
.rp-sec{display:flex;align-items:center;justify-content:space-between;margin:24px 16px 10px}
.rp-sec h2{margin:0;font-size:18px;font-weight:700}
.rp-link{background:none;border:0;color:${R.green};font-weight:600;font-size:13.5px;cursor:pointer;display:inline-flex;align-items:center;gap:2px;padding:8px 0}
.rp-quick{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding:0 16px}
.rp-qt{background:#fff;border:1px solid ${R.line};border-radius:20px;padding:14px 8px;display:flex;flex-direction:column;align-items:center;gap:6px;
  cursor:pointer;text-decoration:none;color:${R.ink};min-height:108px;justify-content:center}
.rp-qt span:first-child{width:44px;height:44px;border-radius:14px;display:grid;place-items:center}
.rp-qt b{font-size:13.5px;font-weight:600}
.rp-qt small{font-size:11.5px;color:${R.muted}}

/* cash card */
.rp-cashbar{height:8px;border-radius:4px;background:#EEF1EC;overflow:hidden;margin:10px 0 8px}
.rp-cashbar i{display:block;height:100%;border-radius:4px}

/* lists */
.rp-list{background:#fff;border:1px solid ${R.line};border-radius:22px;overflow:hidden;margin:0 16px}
.rp-li{display:flex;align-items:center;gap:12px;padding:14px 16px;border-top:1px solid ${R.line}}
.rp-li:first-child{border-top:0}
.rp-li-ic{width:44px;height:44px;border-radius:14px;flex:none;display:grid;place-items:center;background:#F3F5F1;color:${R.muted}}
.rp-li-b{flex:1;min-width:0}
.rp-li-t{font-size:14.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-li-s{font-size:12.5px;color:${R.muted};margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-li-r{flex:none;text-align:right;font-weight:700;font-size:14.5px}
.rp-li-r small{display:block;font-size:11px;font-weight:600;color:${R.green}}

/* orders page */
.rp-ph{display:flex;align-items:center;gap:12px;padding:18px 16px 6px}
.rp-ph h1{margin:0;font-size:24px;font-weight:700}
.rp-ph p{margin:2px 0 0;font-size:13px;color:${R.muted}}
.rp-round{width:46px;height:46px;border-radius:23px;border:1px solid ${R.line};background:#fff;display:grid;place-items:center;cursor:pointer;color:${R.ink};flex:none}
.rp-seg{display:flex;gap:6px;margin:12px 16px 0;padding:5px;background:#EDF0EA;border-radius:16px}
.rp-seg button{flex:1;height:42px;border:0;border-radius:12px;background:none;font-weight:600;font-size:13.5px;color:${R.muted};cursor:pointer;
  display:flex;align-items:center;justify-content:center;gap:6px}
.rp-seg button.on{background:#fff;color:${R.ink};box-shadow:0 2px 8px rgba(0,0,0,.06)}
.rp-seg em{font-style:normal;font-size:11.5px;min-width:20px;height:20px;border-radius:10px;padding:0 6px;display:grid;place-items:center;background:#E2E7DF}
.rp-seg button.on em{background:${R.greenSoft};color:${R.greenDeep}}
.rp-search{margin:12px 16px 0;height:52px;border-radius:18px;background:#fff;border:1px solid ${R.line};display:flex;align-items:center;gap:10px;padding:0 16px;color:${R.muted}}
.rp-search input{flex:1;min-width:0;border:0;outline:0;background:none;font:500 15px 'Poppins',system-ui,sans-serif;color:${R.ink}}
.rp-oc{position:relative;background:#fff;border:1px solid ${R.line};border-radius:22px;padding:16px 16px 16px 20px;margin:12px 16px 0;overflow:hidden}
.rp-oc::before{content:'';position:absolute;left:0;top:0;bottom:0;width:5px;background:${R.green}}
.rp-oc[data-k="active"]::before{background:${R.orange}}
.rp-oc-h{display:flex;align-items:center;justify-content:space-between;gap:10px}
.rp-oc-n{font-size:14px;color:${R.muted}}
.rp-oc-n b{color:${R.ink};font-size:16px}
.rp-pill{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 10px;border-radius:14px;font-size:11.5px;font-weight:700;letter-spacing:.04em;white-space:nowrap}
.rp-pill.done{background:${R.greenSoft};color:${R.greenDeep};border:1px solid #CFEBD9}
.rp-pill.cash{background:${R.redSoft};color:${R.red}}
.rp-pill.paid{background:${R.greenSoft};color:${R.greenDeep}}
.rp-pill.live{background:${R.orangeSoft};color:#9A4D00}
.rp-oc-b{display:flex;gap:12px;margin-top:12px;align-items:flex-start}
.rp-oc-b .rp-li-ic{background:${R.greenSoft};color:${R.greenDeep}}
.rp-oc-t{font-size:15.5px;font-weight:600}
.rp-oc-s{font-size:12.5px;color:${R.muted};margin-top:3px;display:flex;align-items:flex-start;gap:6px;line-height:1.45}
.rp-acts{display:grid;gap:8px;margin-top:14px}
.rp-acts2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px}
.rp-btn{display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 14px;border-radius:14px;border:0;
  font-weight:600;font-size:14px;cursor:pointer;text-decoration:none;text-align:center}
.rp-btn:disabled{opacity:.55;cursor:default}
.rp-btn.pri{background:${R.green};color:#fff}
.rp-btn.dark{background:${R.dark};color:#fff}
.rp-btn.orange{background:${R.orange};color:#fff}
.rp-btn.blue{background:${R.blue};color:#fff}
.rp-btn.purple{background:${R.purple};color:#fff}
.rp-btn.ghost{background:#fff;color:${R.ink};border:1px solid ${R.line}}
.rp-btn.ghost-g{background:${R.greenSoft};color:${R.greenDeep}}
.rp-btn.danger{background:${R.redSoft};color:${R.red};border:1px solid #F6C9C4}
.rp-empty{margin:14px 16px 0;padding:28px 20px;text-align:center;background:#fff;border:1px dashed #D9DFD5;border-radius:22px}
.rp-empty b{display:block;font-size:16px;margin-top:10px}
.rp-empty span{display:block;font-size:13px;color:${R.muted};margin-top:4px;line-height:1.5}

/* profile */
.rp-prof{position:relative;overflow:hidden;padding:24px 20px 34px;border-radius:0 0 30px 30px;color:#fff;
  background:radial-gradient(120% 140% at 100% 0%,#2FA35C 0%,#1E7F45 45%,#0F5C32 100%)}
.rp-prof::after{content:'';position:absolute;right:-60px;top:-60px;width:200px;height:200px;border-radius:50%;background:rgba(255,255,255,.08)}
.rp-prof-row{position:relative;display:flex;align-items:center;gap:16px}
.rp-prof .rp-ava{width:84px;height:84px;border-radius:42px;font-size:32px;background:rgba(255,255,255,.18);color:#fff;border:3px solid rgba(255,255,255,.85)}
.rp-prof h1{margin:0;font-size:22px;font-weight:700}
.rp-prof p{margin:4px 0 0;font-size:14px;opacity:.9;display:flex;align-items:center;gap:6px}
.rp-prof-pill{margin-top:10px;display:inline-flex;align-items:center;gap:8px;height:32px;padding:0 12px;border-radius:16px;
  background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.3);font-size:12.5px;font-weight:600}
.rp-prof-pill i{width:8px;height:8px;border-radius:4px;background:#86EFAC}
.rp-prof-pill[data-on="0"] i{background:#CBD5E1}
.rp-kv{display:grid;grid-template-columns:1fr 1fr;gap:0}
.rp-kv div{padding:4px 0}
.rp-kv div+div{border-left:1px solid ${R.line};padding-left:16px}
.rp-kv small{display:block;font-size:11.5px;font-weight:600;letter-spacing:.08em;color:${R.muted};text-transform:uppercase}
.rp-kv b{display:block;margin-top:4px;font-size:16px;font-weight:700}
.rp-row{display:flex;align-items:center;gap:14px;padding:14px 0;border-top:1px solid ${R.line};text-decoration:none;color:${R.ink}}
.rp-row:first-child{border-top:0;padding-top:4px}
.rp-row-ic{width:46px;height:46px;border-radius:15px;flex:none;display:grid;place-items:center;background:${R.greenSoft};color:${R.greenDeep}}
.rp-row b{display:block;font-size:15px;font-weight:600}
.rp-row small{display:block;font-size:12.5px;color:${R.muted};margin-top:2px}
.rp-row .rp-chev{margin-left:auto;color:#9AA59E}

/* alerts + tab bar */
.rp-alert{margin:12px 16px 0;padding:14px 16px;border-radius:18px;font-size:13.5px;line-height:1.5}
.rp-alert.err{background:${R.redSoft};color:${R.red};border:1px solid #F6C9C4;font-weight:600}
.rp-alert.warn{background:${R.amberSoft};border:1px solid #F1DFA6;color:#6B4E00}
.rp-tabbar{position:fixed;left:50%;transform:translateX(-50%);bottom:14px;width:calc(100% - 28px);max-width:452px;height:74px;z-index:50;
  background:rgba(255,255,255,.96);backdrop-filter:blur(10px);border:1px solid ${R.line};border-radius:28px;box-shadow:0 12px 34px rgba(16,35,26,.12);
  display:grid;grid-template-columns:repeat(4,minmax(0,1fr));padding:8px;gap:4px}
.rp-tab{border:0;background:none;border-radius:22px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
  color:#7D8A82;cursor:pointer;font-weight:600;font-size:11.5px;transition:background .2s,color .2s}
.rp-tab.on{background:${R.greenSoft};color:${R.greenDeep}}
.rp-tab-ic{position:relative;display:grid;place-items:center}
.rp-tab-badge{position:absolute;top:-6px;right:-10px;min-width:18px;height:18px;border-radius:9px;background:${R.orange};color:#fff;
  font-size:10.5px;font-weight:700;display:grid;place-items:center;padding:0 5px;border:2px solid #fff}

/* trip panel inside the new look */
.rp .rtp-card{border-radius:22px;border-top-width:5px}
.rp .rtp-task{border-radius:18px}
.rp .rtp-go,.rp .rtp-nav,.rp .rtp-call{border-radius:12px;min-height:42px;display:inline-flex;align-items:center}
.rp .rtp-pick{border-radius:16px;min-height:54px}

/* login */
.rp-login-hero{position:relative;overflow:hidden;padding:44px 24px 70px;color:#fff;border-radius:0 0 34px 34px;
  background:radial-gradient(120% 140% at 100% 0%,#2FA35C 0%,#1E7F45 45%,#0F5C32 100%)}
.rp-login-hero h1{margin:16px 0 4px;font-size:28px;font-weight:700}
.rp-login-hero p{margin:0;font-size:14px;opacity:.9}
.rp-field{display:block;margin-top:12px}
.rp-field span{display:block;font-size:12.5px;font-weight:600;color:${R.muted};margin-bottom:6px}
.rp-field input{width:100%;height:54px;border-radius:16px;border:1px solid #DCE3DA;background:#FAFBF9;padding:0 16px;
  font:500 16px 'Poppins',system-ui,sans-serif;color:${R.ink};outline:none}
.rp-field input:focus{border-color:${R.green};background:#fff;box-shadow:0 0 0 4px ${R.greenSoft}}
`;
