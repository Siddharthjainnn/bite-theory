'use client';

/**
 * Pearl Platter's own app styles (light, premium): white and pearl surfaces,
 * navy ink, sapphire accents, Cormorant Garamond headings, Manrope text.
 * Every class is pp-*, so nothing here touches Bites Theory.
 */
export const PP = {
  ink: '#0B2545',
  sapphire: '#1D4E89',
  muted: '#5A6B82',
  line: '#E8EDF3',
  bg: '#FAFBFD',
  veg: '#1F7A3A',
};

export default function PearlStyle() {
  return (
    <style>{`
html[data-brand="pearl-platter"] .bt-app{background:${PP.bg};font-family:'Manrope',system-ui,-apple-system,'Segoe UI',sans-serif}
.pp-serif{font-family:'Cormorant Garamond',Georgia,'Times New Roman',serif}
.pp-root{color:${PP.ink};padding-bottom:20px}

/* header */
.pp-head{background:#fff;padding:16px 18px 14px;border-bottom:1px solid ${PP.line};display:flex;align-items:center;justify-content:space-between;gap:12px;position:relative;z-index:30}
.pp-brand{display:flex;align-items:center;gap:10px;min-width:0;color:${PP.ink};text-decoration:none}
.pp-logo{width:42px;height:42px;border-radius:13px;flex:none;display:block}
.pp-word{display:block;font-family:'Montserrat',system-ui,sans-serif;font-weight:600;font-size:12.5px;letter-spacing:.22em;white-space:nowrap}
.pp-loc{display:flex;align-items:center;gap:4px;margin-top:3px;font-size:13px;font-weight:700;color:${PP.ink};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pp-head-act{display:flex;align-items:center;gap:10px;flex:none}
.pp-avatar{width:44px;height:44px;border-radius:22px;border:0;background:${PP.ink};color:#fff;font-weight:800;font-size:15px;cursor:pointer;display:grid;place-items:center;overflow:hidden;padding:0}
.pp-avatar img{width:100%;height:100%;object-fit:cover}
.pp-iconbtn{width:44px;height:44px;border-radius:22px;border:1px solid #E3E9F1;background:#fff;display:grid;place-items:center;cursor:pointer;color:${PP.ink};flex:none;text-decoration:none}

/* greeting + search */
.pp-hello{padding:24px 20px 0}
.pp-hello h1{margin:0;text-wrap:balance;font-weight:700;font-size:36px;line-height:1.04;letter-spacing:-.01em;color:${PP.ink}}
.pp-hello h1 em{font-style:italic;font-weight:600;color:${PP.sapphire}}
.pp-search{margin-top:18px;display:flex;gap:10px}
.pp-search label{flex:1;height:54px;border-radius:18px;background:#fff;border:1px solid #E3E9F1;box-shadow:0 8px 24px rgba(11,37,69,.06);display:flex;align-items:center;gap:10px;padding:0 16px;min-width:0}
.pp-search input{flex:1;min-width:0;border:0;outline:0;background:transparent;font:500 16px 'Manrope',system-ui,sans-serif;color:${PP.ink}}
.pp-search input::placeholder{color:#7C8AA0}
.pp-search button{width:54px;height:54px;border-radius:18px;border:0;background:${PP.ink};display:grid;place-items:center;cursor:pointer;flex:none}

/* launch card */
.pp-launch{margin:20px 20px 0;border-radius:22px;background:${PP.ink};color:#fff;padding:18px 18px 18px 20px;position:relative;overflow:hidden}
.pp-launch::before{content:'';position:absolute;right:-50px;top:-70px;width:200px;height:200px;border-radius:50%;background:radial-gradient(circle,rgba(159,187,224,.35),rgba(159,187,224,0) 70%);pointer-events:none}
.pp-launch-row{position:relative;display:flex;align-items:center;gap:14px}
.pp-launch-k{font-size:10.5px;font-weight:800;letter-spacing:.16em;color:#9FBBE0;text-transform:uppercase}
.pp-launch-h{margin:6px 0 0;font-size:24px;font-weight:700;line-height:1.08;color:#fff;text-wrap:balance}
.pp-timer{margin-top:10px;display:flex;gap:6px;flex-wrap:wrap}
.pp-timer span{padding:5px 8px;border-radius:9px;background:rgba(255,255,255,.1);font-size:12px;font-weight:700;color:#DCE7F3;font-variant-numeric:tabular-nums}
.pp-timer b{font-size:15px;color:#fff;margin-right:2px}
.pp-btn-w{height:44px;padding:0 16px;border-radius:22px;border:0;background:#fff;color:${PP.ink};font:800 13.5px 'Manrope',sans-serif;cursor:pointer;flex:none;white-space:nowrap}
.pp-btn-w:disabled{opacity:.6}
.pp-launch-form{position:relative;margin-top:14px;display:flex;gap:8px}
.pp-launch-form label{flex:1;display:flex;align-items:center;gap:6px;height:44px;border-radius:14px;background:#fff;color:${PP.ink};padding:0 12px;font-weight:700;font-size:15px;min-width:0}
.pp-launch-form input{flex:1;min-width:0;border:0;outline:0;background:transparent;font:600 16px 'Manrope',sans-serif;color:${PP.ink}}
.pp-launch-done{position:relative;margin-top:12px;font-size:13.5px;font-weight:700;color:#DCE7F3;display:flex;align-items:center;gap:8px}
.pp-launch-err{position:relative;margin-top:8px;font-size:12.5px;color:#FFD1C2}
.pp-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}

/* sections */
.pp-sec-h{padding:28px 20px 0;display:flex;align-items:baseline;justify-content:space-between;gap:12px}
.pp-sec-h h2{margin:0;font-size:26px;font-weight:700;color:${PP.ink}}
.pp-sec-h a{font-size:13px;font-weight:800;color:${PP.sapphire};text-decoration:none}
.pp-hscroll{display:flex;gap:14px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-padding-inline:20px;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding:14px 20px 6px}
.pp-hscroll::-webkit-scrollbar{display:none}

/* cuisines */
.pp-cuisine{flex:none;width:72px;display:flex;flex-direction:column;align-items:center;gap:8px;color:${PP.ink};text-decoration:none;scroll-snap-align:start}
.pp-cuisine-ic{width:72px;height:72px;border-radius:36px;border:1px solid #ECE4DA;display:grid;place-items:center;overflow:hidden;font-family:'Cormorant Garamond',Georgia,serif;font-size:26px;font-weight:700}
.pp-cuisine-ic img{width:100%;height:100%;object-fit:cover}
.pp-cuisine span:last-child{font-size:12.5px;font-weight:700;text-align:center;line-height:1.2}

/* signature cards */
.pp-card{flex:none;width:228px;border-radius:22px;background:#fff;border:1px solid ${PP.line};box-shadow:0 10px 28px rgba(11,37,69,.07);overflow:hidden;scroll-snap-align:start;display:flex;flex-direction:column}
.pp-card-img{height:150px;position:relative;display:block}
.pp-card-tag{position:absolute;top:10px;left:10px;padding:4px 9px;border-radius:99px;background:rgba(255,255,255,.94);font-size:11px;font-weight:800;color:${PP.ink}}
.pp-card-b{padding:12px 14px 14px;display:flex;flex-direction:column;gap:5px;flex:1}
.pp-card-name{margin:0;font-size:21px;font-weight:700;line-height:1.1}
.pp-card-name a{color:${PP.ink};text-decoration:none}
.pp-card-f{margin-top:auto;padding-top:6px;display:flex;align-items:center;justify-content:space-between;gap:8px}

/* photo + placeholder */
.pp-photo{width:100%;height:100%;object-fit:cover;display:block}
.pp-ph{width:100%;height:100%;display:grid;place-items:center;background:radial-gradient(120% 120% at 30% 20%,#F7F1E8 0%,#EADFCF 60%,#DFD0BB 100%)}

/* veg mark + meta */
.pp-meta{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.pp-meta small{font-size:11.5px;font-weight:700;color:${PP.muted}}
.pp-veg{width:14px;height:14px;flex:none}
.pp-best{font-size:10.5px;font-weight:800;letter-spacing:.06em;color:${PP.sapphire};background:#EAF1FA;padding:3px 7px;border-radius:6px;text-transform:uppercase}
.pp-low{font-size:10.5px;font-weight:800;color:#9B1C1C;background:#FDECEC;padding:3px 7px;border-radius:6px}
.pp-price{font-size:16px;font-weight:800;color:${PP.ink}}
.pp-price s{margin-left:6px;font-size:13px;font-weight:600;color:#8A97A8}

/* add / stepper */
.pp-add{height:38px;min-width:92px;padding:0 14px;border-radius:12px;border:1px solid #D5DEEA;background:#fff;color:${PP.sapphire};font:800 14px 'Manrope',sans-serif;letter-spacing:.06em;cursor:pointer;box-shadow:0 6px 16px rgba(11,37,69,.1)}
.pp-add.round{min-width:0;width:38px;padding:0;border-radius:19px;border:0;background:${PP.ink};color:#fff;font-size:20px;letter-spacing:0;box-shadow:none}
.pp-step{height:38px;min-width:92px;border-radius:12px;background:${PP.ink};color:#fff;display:flex;align-items:center;justify-content:space-between;box-shadow:0 6px 16px rgba(11,37,69,.18)}
.pp-step button{width:32px;height:38px;border:0;background:none;color:#fff;font-size:19px;cursor:pointer;font-family:inherit}
.pp-step span{font-weight:800;font-size:14px;min-width:14px;text-align:center}
.pp-sold{font-size:12px;font-weight:800;color:${PP.muted};padding:8px 10px;border-radius:10px;background:#F1F4F8}

/* dish rows */
.pp-rows{padding:4px 20px 0}
.pp-row{display:flex;gap:14px;padding:16px 0;border-bottom:1px dashed #E1E7EF}
.pp-row:last-child{border-bottom:0}
.pp-row.out{opacity:.55}
.pp-row-i{flex:1;min-width:0;display:flex;flex-direction:column;gap:5px}
.pp-row-name{margin:0;font-size:21px;font-weight:700;line-height:1.12}
.pp-row-name a{color:${PP.ink};text-decoration:none}
.pp-row-d{margin:2px 0 0;font-size:12.5px;line-height:1.45;color:${PP.muted};display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.pp-row-m{flex:none;width:124px;display:flex;flex-direction:column;align-items:center}
.pp-row-img{display:block;width:124px;height:116px;border-radius:18px;overflow:hidden}
.pp-row-m .pp-row-act{margin-top:-20px;position:relative}
.pp-row-m.noimg{justify-content:center;width:auto}
.pp-row-m.noimg .pp-row-act{margin-top:0}

/* pure veg promise */
.pp-veg-card{margin:26px 20px 0;border-radius:20px;border:1px solid #DCEBDF;background:#F4FAF5;padding:16px 18px;display:flex;align-items:center;gap:14px}
.pp-veg-card b{display:block;font-size:15px;font-weight:800;color:#14532D}
.pp-veg-card span{display:block;margin-top:2px;font-size:13px;color:#3F5F48;line-height:1.4}

.pp-cta-out{display:flex;align-items:center;justify-content:center;gap:8px;margin:22px 20px 0;height:52px;border-radius:16px;border:1.5px solid ${PP.ink};color:${PP.ink};font-weight:800;font-size:14.5px;text-decoration:none;background:#fff}
.pp-empty{margin:28px 20px 0;padding:26px 20px;border-radius:20px;background:#fff;border:1px solid ${PP.line};text-align:center}
.pp-empty h3{margin:0;font-size:24px;font-weight:700}
.pp-empty p{margin:6px 0 0;font-size:13.5px;color:${PP.muted};line-height:1.5}
.pp-skel{background:linear-gradient(90deg,#EEF2F7 25%,#F7F9FC 50%,#EEF2F7 75%);background-size:200% 100%;animation:ppSk 1.2s infinite;border-radius:18px}
@keyframes ppSk{to{background-position:-200% 0}}

/* menu page */
.pp-mhead{background:#fff;border-bottom:1px solid ${PP.line};position:relative;z-index:30}
.pp-mhead-row{padding:14px 16px 0;display:flex;align-items:center;gap:12px}
.pp-mhead h1{margin:0;font-size:28px;font-weight:700;line-height:1}
.pp-mhead-sub{margin-top:3px;font-size:12.5px;font-weight:600;color:${PP.muted}}
.pp-msearch{padding:12px 16px 0}
.pp-msearch label{height:48px;border-radius:14px;background:${PP.bg};border:1px solid #DCE3EC;display:flex;align-items:center;gap:10px;padding:0 14px}
.pp-msearch input{flex:1;min-width:0;border:0;outline:0;background:transparent;font:500 16px 'Manrope',sans-serif;color:${PP.ink}}
.pp-filters{padding:12px 16px 0;display:flex;gap:8px;overflow-x:auto;scrollbar-width:none}
.pp-filters::-webkit-scrollbar{display:none}
.pp-pill{flex:none;display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 13px;border-radius:99px;border:1px solid #E3E9F1;background:#fff;font:700 12.5px 'Manrope',sans-serif;color:${PP.ink};cursor:pointer}
.pp-pill.on{background:${PP.ink};border-color:${PP.ink};color:#fff}
.pp-pill.veg{background:#F4FAF5;border-color:#DCEBDF;color:#14532D;cursor:default}
.pp-tabs{position:sticky;top:0;z-index:20;background:#fff;border-bottom:1px solid ${PP.line};padding:0 16px;display:flex;gap:22px;overflow-x:auto;scrollbar-width:none}
.pp-tabs::-webkit-scrollbar{display:none}
.pp-tab{flex:none;height:46px;padding:0;border:0;background:none;border-bottom:2.5px solid transparent;font:600 14px 'Manrope',sans-serif;color:${PP.muted};cursor:pointer;white-space:nowrap}
.pp-tab.on{border-bottom-color:${PP.ink};color:${PP.ink};font-weight:800}
.pp-msec{scroll-margin-top:56px}
.pp-msec-h{padding:22px 20px 0;display:flex;align-items:baseline;gap:8px}
.pp-msec-h h2{margin:0;font-size:26px;font-weight:700}
.pp-msec-h span{font-size:12.5px;font-weight:700;color:${PP.muted}}

/* dish page */
.pp-stage{min-height:100vh;background:#EEF2F7;display:flex;justify-content:center}
.pp-app{position:relative;width:100%;max-width:480px;min-height:100vh;background:${PP.bg};font-family:'Manrope',system-ui,sans-serif;color:${PP.ink};padding-bottom:110px}
.pp-hero{height:340px;position:relative;overflow:hidden}
.pp-hero-btn{position:absolute;top:16px;width:44px;height:44px;border-radius:22px;border:0;background:rgba(255,255,255,.94);display:grid;place-items:center;cursor:pointer;color:${PP.ink};box-shadow:0 4px 14px rgba(11,37,69,.12)}
.pp-sheet{margin-top:-28px;position:relative;background:${PP.bg};border-radius:28px 28px 0 0;padding:22px 20px 0}
.pp-sheet h1{margin:8px 0 0;font-size:34px;font-weight:700;line-height:1.02}
.pp-sheet-d{margin:10px 0 0;font-size:14.5px;line-height:1.6;color:#44546A}
.pp-facts{margin-top:16px;display:flex;gap:8px;flex-wrap:wrap}
.pp-facts span{padding:7px 11px;border-radius:10px;background:#fff;border:1px solid ${PP.line};font-size:12.5px;font-weight:700;color:#44546A}
.pp-bar{position:fixed;bottom:0;left:50%;transform:translateX(-50%);width:100%;max-width:480px;box-sizing:border-box;padding:14px 16px 22px;background:#fff;border-top:1px solid ${PP.line};display:flex;gap:12px;align-items:center;z-index:40}
.pp-bar .pp-step{height:52px;border-radius:16px;min-width:116px}
.pp-bar .pp-step button{width:40px;height:52px}
.pp-cta{flex:1;height:52px;border-radius:16px;border:0;background:${PP.ink};color:#fff;font:800 15px 'Manrope',sans-serif;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;text-decoration:none}
.pp-cta:disabled{opacity:.5;cursor:default}

/* reels: row on home */
.pp-reel{position:relative;display:block;width:150px;height:266px;border-radius:20px;overflow:hidden;border:0;padding:0;cursor:pointer;background:#0B2545;box-shadow:0 12px 28px rgba(11,37,69,.16);text-align:left}
.pp-reel-v{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.pp-reel-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(11,37,69,0) 45%,rgba(11,37,69,.85) 100%)}
.pp-reel-play{position:absolute;top:10px;right:10px;width:26px;height:26px;border-radius:13px;background:rgba(11,37,69,.55);display:grid;place-items:center;backdrop-filter:blur(4px)}
.pp-reel-t{position:absolute;left:12px;right:12px;bottom:12px;display:flex;flex-direction:column;gap:3px;color:#fff}
.pp-reel-t .pp-serif{font-size:18px;font-weight:700;line-height:1.1}
.pp-reel-t .pp-price{color:#fff;font-size:14px}
.pp-reel-t .pp-price s{color:#BFD3EE}

/* reels: full-screen viewer */
.pp-rv{position:fixed;inset:0;z-index:1200;background:#000;display:flex;justify-content:center}
.pp-rv-scroll{width:100%;max-width:480px;height:100dvh;overflow-y:auto;scroll-snap-type:y mandatory;scrollbar-width:none}
.pp-rv-scroll::-webkit-scrollbar{display:none}
.pp-rv-slide{position:relative;height:100dvh;scroll-snap-align:start;scroll-snap-stop:always;overflow:hidden}
.pp-rv-v{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.pp-rv-slide::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.35) 0%,rgba(0,0,0,0) 22%,rgba(0,0,0,0) 50%,rgba(0,0,0,.78) 100%);pointer-events:none}
.pp-rv-info{position:absolute;left:0;right:0;bottom:0;z-index:2;padding:0 20px 28px;color:#fff;font-family:'Manrope',sans-serif}
.pp-rv-info .pp-meta small{color:#DCE7F3}
.pp-rv-info .pp-veg rect{fill:#fff}
.pp-rv-info h2{margin:8px 0 0;font-size:32px;font-weight:700;line-height:1.05}
.pp-rv-info p{margin:8px 0 0;font-size:14px;line-height:1.5;color:#E6EDF6;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.pp-rv-buy{margin-top:14px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.pp-rv-buy .pp-price{color:#fff;font-size:20px}
.pp-rv-buy .pp-price s{color:#BFD3EE}
.pp-rv-link{height:38px;padding:0 14px;border-radius:12px;border:1px solid rgba(255,255,255,.5);color:#fff;font-weight:800;font-size:13.5px;display:inline-flex;align-items:center;text-decoration:none}
.pp-rv-x,.pp-rv-mute{position:absolute;z-index:3;width:44px;height:44px;border-radius:22px;border:0;background:rgba(0,0,0,.4);display:grid;place-items:center;cursor:pointer;backdrop-filter:blur(6px)}
.pp-rv-x{top:16px;right:calc(50% - min(240px,50%) + 16px)}
.pp-rv-mute{top:16px;left:16px}

/* a small play mark on photos of dishes that have a clip */
.pp-has-video{position:absolute;right:8px;bottom:8px;width:24px;height:24px;border-radius:12px;background:rgba(11,37,69,.6);display:grid;place-items:center;backdrop-filter:blur(4px)}
.pp-row-img,.pp-card-img{position:relative}
.pp-hero video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}

/* floating cart bar + bottom nav (shared shell) */
html[data-brand="pearl-platter"] .bt-cartbar{background:${PP.sapphire};border-radius:20px;box-shadow:0 14px 30px rgba(29,78,137,.35);margin:0 14px 10px}
html[data-brand="pearl-platter"] .bt-cartbar-c{color:#DCE7F3}
html[data-brand="pearl-platter"] .bt-cartbar-btn{background:#fff;color:${PP.ink};border-radius:14px}
html[data-brand="pearl-platter"] .bt-cartbar-x{background:#fff;color:${PP.ink};border:1px solid ${PP.line}}
html[data-brand="pearl-platter"] .bt-nav{border-radius:24px;border:1px solid ${PP.line};box-shadow:0 10px 30px rgba(11,37,69,.08)}
html[data-brand="pearl-platter"] .bt-nav-i{color:#6B7A90;font-family:'Manrope',sans-serif;font-weight:700}
html[data-brand="pearl-platter"] .bt-nav-i.on{background:#EEF3FA;color:${PP.ink};font-weight:800}
html[data-brand="pearl-platter"] .bt-nav-i.on::after{background:${PP.ink}}
html[data-brand="pearl-platter"] .bt-nav-badge{background:${PP.sapphire}}

/* cart & checkout (shared Bites Theory screens, Pearl colours) */
html[data-brand="pearl-platter"] .cart-item-img{background:radial-gradient(120% 120% at 30% 20%,#F7F1E8 0%,#EADFCF 60%,#DFD0BB 100%);box-shadow:inset 0 0 0 1px rgba(11,37,69,.06)}
html[data-brand="pearl-platter"] .cart-item-name{font-family:'Cormorant Garamond',Georgia,serif;font-size:19px;font-weight:700;letter-spacing:0}
html[data-brand="pearl-platter"] .bt-qty{background:${PP.ink};box-shadow:0 6px 16px rgba(11,37,69,.18)}
html[data-brand="pearl-platter"] .checkout-btn{background:${PP.ink};box-shadow:0 10px 24px rgba(11,37,69,.25)}
`}</style>
  );
}
