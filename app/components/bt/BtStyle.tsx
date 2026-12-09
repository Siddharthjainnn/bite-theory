'use client';

/**
 * Bites Theory's own app styles: fresh light surfaces, deep-green ink,
 * green actions and amber "you save" accents, Plus Jakarta Sans.
 * Classes are bx-*; shared shell overrides are scoped to
 * html[data-brand="bites-theory"], so nothing here touches Pearl Platter.
 */
export const BX = {
  ink: '#0D3B2E',
  green: '#2E7D32',
  greenInk: '#1B5E20',
  leaf: '#4CAF50',
  amber: '#F59E0B',
  muted: '#4B5563',
  soft: '#6B7280',
  line: '#E8ECE2',
  bg: '#F7F8F3',
};

export default function BtStyle() {
  return (
    <style>{`
html[data-brand="bites-theory"] .bt-app,html[data-brand="bites-theory"] .bt-scroll{background:${BX.bg}}
html[data-brand="bites-theory"] .bt-app,.bx-app{font-family:'Plus Jakarta Sans',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
.bx-root{color:${BX.ink};padding-bottom:22px}
.bx-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}

/* motion: sections rise in, buttons press, counters pop (all off for reduced motion) */
@keyframes bxUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes bxPop{0%{transform:scale(.86)}60%{transform:scale(1.06)}100%{transform:scale(1)}}
@keyframes bxFloat{0%,100%{transform:translate(0,0)}50%{transform:translate(-10px,8px)}}
@keyframes bxSk{to{background-position:-200% 0}}
@keyframes bxBar{from{transform:translateY(18px);opacity:0}to{transform:none;opacity:1}}
.bx-rise{animation:bxUp .5s cubic-bezier(.2,.7,.2,1) both}
.bx-press{transition:transform .14s ease,box-shadow .2s ease}
.bx-press:active{transform:scale(.96)}
@media (prefers-reduced-motion:reduce){
  .bx-rise,.bx-step,.bx-hero-glow,.bx-cartbar-in{animation:none!important}
  .bx-press:active{transform:none}
}

/* header */
.bx-head{background:rgba(247,248,243,.92);backdrop-filter:saturate(1.4) blur(12px);-webkit-backdrop-filter:saturate(1.4) blur(12px);padding:14px 18px 10px;display:flex;align-items:center;gap:12px;position:relative;z-index:30}
.bx-logo{width:44px;height:44px;border-radius:14px;flex:none;object-fit:cover;background:${BX.ink};box-shadow:0 4px 12px rgba(13,59,46,.18)}
.bx-loc{flex:1;min-width:0;color:${BX.ink}}
.bx-loc small{display:block;font-size:10.5px;font-weight:800;letter-spacing:.12em;color:${BX.green}}
.bx-loc b{display:flex;align-items:center;gap:4px;font-size:15px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bx-iconbtn{width:44px;height:44px;border-radius:22px;border:1px solid #E3E7DC;background:#fff;display:grid;place-items:center;cursor:pointer;color:${BX.ink};flex:none;padding:0;overflow:hidden;font:800 15px inherit}
.bx-iconbtn img{width:100%;height:100%;object-fit:cover}
.bx-head .bt-bell,.bx-head [aria-label*="otification"]{flex:none}

/* greeting + search */
.bx-hello{padding:10px 20px 0}
.bx-hello h1{margin:0;font-size:27px;line-height:1.18;font-weight:800;letter-spacing:-.02em;text-wrap:balance}
.bx-hello h1 em{font-style:normal;color:${BX.green}}
.bx-search{margin-top:14px;display:flex;align-items:center;gap:10px;height:52px;padding:0 6px 0 16px;border-radius:16px;background:#fff;border:1px solid #E3E7DC;box-shadow:0 6px 20px rgba(13,59,46,.06)}
.bx-search:focus-within{border-color:${BX.green};box-shadow:0 0 0 4px rgba(76,175,80,.15)}
.bx-search input{flex:1;min-width:0;border:0;outline:0;background:transparent;font:500 16px 'Plus Jakarta Sans',system-ui,sans-serif;color:${BX.ink}}
.bx-search input::placeholder{color:${BX.soft}}
.bx-search hr{width:1px;height:24px;border:0;background:#E3E7DC;margin:0}
.bx-mic{width:40px;height:40px;border:0;border-radius:12px;background:#EEF6EC;color:${BX.green};display:grid;place-items:center;cursor:pointer;flex:none}
.bx-mic.on{background:${BX.green};color:#fff}

/* savings hero */
.bx-hero{margin:18px 20px 0;border-radius:24px;background:${BX.ink};color:#fff;padding:20px;position:relative;overflow:hidden;box-shadow:0 18px 40px rgba(13,59,46,.22)}
.bx-hero-glow{position:absolute;right:-50px;top:-60px;width:200px;height:200px;border-radius:50%;background:radial-gradient(circle,rgba(76,175,80,.45),rgba(76,175,80,0) 70%);animation:bxFloat 7s ease-in-out infinite;pointer-events:none}
.bx-kick{position:relative;display:inline-flex;align-items:center;height:24px;padding:0 10px;border-radius:99px;background:${BX.amber};color:${BX.ink};font-size:11px;font-weight:800;letter-spacing:.07em}
.bx-hero h2{position:relative;margin:12px 0 0;font-size:22px;line-height:1.25;font-weight:800;letter-spacing:-.01em;text-wrap:balance}
.bx-hero-deal{position:relative;margin-top:14px;display:flex;align-items:center;gap:10px;padding:12px;border-radius:16px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.1);color:#fff;text-decoration:none}
.bx-hero-deal small{display:block;font-size:12px;color:#C8E6C9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bx-hero-deal b{font-size:21px;font-weight:800}
.bx-hero-deal .bx-apps{margin-top:3px}
.bx-hero-cta{flex:none;height:42px;padding:0 16px;border-radius:12px;background:#fff;color:${BX.ink};font-weight:800;font-size:13.5px;display:flex;align-items:center;gap:6px}

/* sections */
.bx-sec-h{padding:26px 20px 0;display:flex;align-items:baseline;justify-content:space-between;gap:12px}
.bx-sec-h h2{margin:0;font-size:19px;font-weight:800;letter-spacing:-.01em}
.bx-sec-h a{font-size:13px;font-weight:800;color:${BX.green};text-decoration:none}
.bx-hscroll{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-padding-inline:20px;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding:14px 20px 8px}
.bx-hscroll::-webkit-scrollbar{display:none}

/* categories */
.bx-cats{padding:14px 20px 0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px 10px}
.bx-cat{display:flex;flex-direction:column;align-items:center;gap:7px;color:${BX.ink};text-decoration:none;font-size:12px;font-weight:700;text-align:center;line-height:1.2}
.bx-cat-ic{width:66px;height:66px;border-radius:22px;display:grid;place-items:center;overflow:hidden;font-weight:800;font-size:20px;transition:transform .2s}
.bx-cat:active .bx-cat-ic{transform:scale(.94)}
.bx-cat-ic img{width:100%;height:100%;object-fit:cover}

/* dish cards (horizontal) */
.bx-card{flex:none;width:208px;border-radius:22px;background:#fff;border:1px solid ${BX.line};overflow:hidden;scroll-snap-align:start;display:flex;flex-direction:column;box-shadow:0 10px 26px rgba(13,59,46,.06)}
.bx-card-img{height:150px;position:relative;display:block}
.bx-card-tag{position:absolute;top:10px;left:10px;padding:4px 9px;border-radius:99px;background:rgba(255,255,255,.95);font-size:10.5px;font-weight:800;color:#92400E;letter-spacing:.04em;text-transform:uppercase}
.bx-card-b{padding:12px;display:flex;flex-direction:column;gap:7px;flex:1}
.bx-card-name{margin:0;font-size:14.5px;font-weight:800;line-height:1.3}
.bx-card-name a{color:${BX.ink};text-decoration:none}
.bx-card-f{margin-top:auto;padding-top:4px}
.bx-card-f .bx-add,.bx-card-f .bx-step{width:100%}

/* photo + placeholder */
.bx-photo{width:100%;height:100%;object-fit:cover;display:block}
.bx-ph{width:100%;height:100%;display:grid;place-items:center;background:radial-gradient(120% 120% at 30% 20%,#F3F7EE 0%,#E2EBD9 60%,#D3E1C8 100%);color:#7A9A80}

/* meta, prices, savings */
.bx-meta{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.bx-veg{width:14px;height:14px;flex:none}
.bx-tag{font-size:10.5px;font-weight:800;letter-spacing:.05em;color:#92400E;text-transform:uppercase}
.bx-low{font-size:10.5px;font-weight:800;color:#9B1C1C;background:#FDECEC;padding:3px 7px;border-radius:6px}
.bx-price{display:flex;align-items:baseline;gap:7px;flex-wrap:wrap}
.bx-price b{font-size:16.5px;font-weight:800;color:${BX.ink}}
.bx-price s{font-size:12.5px;font-weight:600;color:${BX.soft}}
.bx-save{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;border-radius:99px;background:#FEF3C7;color:#92400E;font-size:11px;font-weight:800;white-space:nowrap}
.bx-apps{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:11.5px;line-height:1.3}
.bx-ap{display:inline-flex;align-items:baseline;gap:4px;white-space:nowrap}
.bx-ap i{font-style:normal;font-weight:800}
.bx-ap s{font-weight:700;color:${BX.soft}}
.bx-apps.dark .bx-ap i{color:#C8E6C9}
.bx-apps.dark .bx-ap s{color:#A5C9B5}
.bx-macro{font-size:11.5px;font-weight:700;color:${BX.muted}}

/* add / stepper */
.bx-add{height:38px;min-width:96px;padding:0 16px;border-radius:12px;border:1.5px solid ${BX.green};background:#fff;color:${BX.greenInk};font:800 13.5px 'Plus Jakarta Sans',sans-serif;letter-spacing:.05em;cursor:pointer;box-shadow:0 6px 16px rgba(13,59,46,.1)}
.bx-add:hover{background:#F2F8F0}
.bx-step{height:38px;min-width:96px;border-radius:12px;background:${BX.green};color:#fff;display:flex;align-items:center;justify-content:space-between;box-shadow:0 6px 16px rgba(46,125,50,.28);animation:bxPop .28s ease}
.bx-step button{width:34px;height:38px;border:0;background:none;color:#fff;font-size:19px;font-weight:800;cursor:pointer;font-family:inherit}
.bx-step span{font-weight:800;font-size:14px;min-width:16px;text-align:center}
.bx-sold{font-size:12px;font-weight:800;color:${BX.muted};padding:9px 12px;border-radius:10px;background:#EEF1E8}

/* dish rows */
.bx-rows{padding:2px 20px 0}
.bx-row{display:flex;gap:14px;padding:16px 0;border-bottom:1px dashed #DDE3D5}
.bx-row:last-child{border-bottom:0}
.bx-row.out{opacity:.55}
.bx-row-i{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}
.bx-row-name{margin:0;font-size:16px;font-weight:800;line-height:1.3}
.bx-row-name a{color:${BX.ink};text-decoration:none}
.bx-row-d{margin:0;font-size:12.5px;line-height:1.45;color:${BX.muted};display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.bx-row-m{flex:none;width:122px;display:flex;flex-direction:column;align-items:center}
.bx-row-img{display:block;width:122px;height:110px;border-radius:18px;overflow:hidden;position:relative}
.bx-row-m .bx-row-act{margin-top:-19px;position:relative}
.bx-row-m.noimg{justify-content:center;width:auto}
.bx-row-m.noimg .bx-row-act{margin-top:0}

/* trust strip, value list, footer link */
.bx-trust{margin:24px 20px 0;padding:14px 10px;border-radius:18px;background:#fff;border:1px solid ${BX.line};display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;text-align:center;font-size:11.5px;font-weight:700;color:#374151}
.bx-trust svg{display:block;margin:0 auto 5px}
.bx-cta-out{display:flex;align-items:center;justify-content:center;gap:8px;margin:22px 20px 0;height:52px;border-radius:16px;border:1.5px solid ${BX.ink};color:${BX.ink};font-weight:800;font-size:14.5px;text-decoration:none;background:#fff}
.bx-empty{margin:28px 20px 0;padding:26px 20px;border-radius:20px;background:#fff;border:1px solid ${BX.line};text-align:center}
.bx-empty h3{margin:0;font-size:19px;font-weight:800}
.bx-empty p{margin:6px 0 0;font-size:13.5px;color:${BX.muted};line-height:1.5}
.bx-skel{background:linear-gradient(90deg,#ECEFE6 25%,#F6F8F2 50%,#ECEFE6 75%);background-size:200% 100%;animation:bxSk 1.2s infinite;border-radius:18px}

/* menu page */
.bx-mhead{background:${BX.bg};position:relative;z-index:30}
.bx-mhead-row{padding:14px 18px 0;display:flex;align-items:center;gap:12px}
.bx-mhead h1{margin:0;font-size:25px;font-weight:800;letter-spacing:-.02em;line-height:1.1}
.bx-mhead-sub{margin-top:2px;font-size:12.5px;font-weight:600;color:${BX.muted}}
.bx-msearch{padding:12px 18px 0}
.bx-msearch label{height:48px;border-radius:14px;background:#fff;border:1px solid #DDE3D5;display:flex;align-items:center;gap:10px;padding:0 14px}
.bx-msearch input{flex:1;min-width:0;border:0;outline:0;background:transparent;font:500 16px 'Plus Jakarta Sans',sans-serif;color:${BX.ink}}
.bx-filters{padding:12px 18px 12px;display:flex;gap:8px;overflow-x:auto;scrollbar-width:none}
.bx-filters::-webkit-scrollbar{display:none}
.bx-pill{flex:none;display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px;border-radius:99px;border:1px solid #DDE3D5;background:#fff;font:700 13px 'Plus Jakarta Sans',sans-serif;color:${BX.ink};cursor:pointer;transition:background .15s,color .15s}
.bx-pill.on{background:${BX.ink};border-color:${BX.ink};color:#fff}
.bx-tabs{position:sticky;top:0;z-index:20;background:#fff;border-top:1px solid ${BX.line};border-bottom:1px solid ${BX.line};padding:0 18px;display:flex;gap:22px;overflow-x:auto;scrollbar-width:none}
.bx-tabs::-webkit-scrollbar{display:none}
.bx-tab{flex:none;height:48px;padding:0;border:0;background:none;border-bottom:3px solid transparent;font:700 14px 'Plus Jakarta Sans',sans-serif;color:${BX.muted};cursor:pointer;white-space:nowrap;transition:color .15s,border-color .15s}
.bx-tab.on{border-bottom-color:${BX.green};color:${BX.ink};font-weight:800}
.bx-note{margin:16px 20px 0;display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:16px;background:${BX.ink};color:#fff;font-size:13px;line-height:1.4}
.bx-note b{font-weight:800}
.bx-msec{scroll-margin-top:56px}
.bx-msec-h{padding:22px 20px 0;display:flex;align-items:baseline;gap:8px}
.bx-msec-h h2{margin:0;font-size:19px;font-weight:800}
.bx-msec-h span{font-size:12.5px;font-weight:600;color:${BX.soft}}

/* dish page */
.bx-stage{min-height:100vh;background:#E9EEE4;display:flex;justify-content:center}
.bx-app{position:relative;width:100%;max-width:480px;min-height:100vh;background:${BX.bg};color:${BX.ink};padding-bottom:116px}
.bx-hero-img{height:340px;position:relative;overflow:hidden;background:#E3E8DA}
.bx-hero-img video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.bx-hero-btn{position:absolute;top:16px;width:44px;height:44px;border-radius:22px;border:0;background:rgba(255,255,255,.94);display:grid;place-items:center;cursor:pointer;color:${BX.ink};box-shadow:0 4px 14px rgba(0,0,0,.12)}
.bx-sheet{margin-top:-30px;position:relative;background:${BX.bg};border-radius:28px 28px 0 0;padding:22px 20px 0}
.bx-sheet h1{margin:8px 0 0;font-size:27px;font-weight:800;letter-spacing:-.02em;line-height:1.15}
.bx-sheet-d{margin:8px 0 0;font-size:14.5px;line-height:1.6;color:${BX.muted}}
.bx-rating{display:inline-flex;align-items:center;gap:4px;margin-top:8px;font-size:12.5px;font-weight:800;color:${BX.ink};background:#fff;border:1px solid ${BX.line};padding:4px 9px;border-radius:99px}
.bx-cmp{margin-top:16px;border-radius:18px;background:#fff;border:1px solid ${BX.line};overflow:hidden}
.bx-cmp-row{display:grid}
.bx-cmp-row>div{padding:12px 8px;min-width:0;text-align:center}
.bx-cmp-row>div+div{border-left:1px solid ${BX.line}}
.bx-cmp small{display:block;font-size:11.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bx-cmp s{display:block;margin-top:4px;font-size:17px;font-weight:700;color:${BX.soft}}
.bx-cmp .ours{background:#E8F5E9}
.bx-cmp .ours small{color:${BX.greenInk}}
.bx-cmp .ours b{display:block;margin-top:2px;font-size:21px;font-weight:800;color:${BX.ink}}
.bx-cmp-save{background:#FEF3C7;color:#92400E;font-size:13px;font-weight:800;padding:10px 16px;display:flex;align-items:center;gap:8px}
.bx-macros{margin-top:10px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.bx-macros div{border-radius:14px;background:#fff;border:1px solid ${BX.line};padding:10px 4px;text-align:center}
.bx-macros div.hi{background:#E8F5E9;border-color:#C8E6C9}
.bx-macros b{display:block;font-size:16px;font-weight:800}
.bx-macros span{font-size:11px;font-weight:700;color:${BX.muted}}
.bx-h3{margin:24px 0 0;font-size:16px;font-weight:800}
.bx-review{background:#fff;border:1px solid ${BX.line};border-radius:14px;padding:12px 14px;margin-top:10px}
.bx-stars{color:#B45309;font-size:15px;letter-spacing:1px}
.bx-rate{background:#fff;border:1px solid ${BX.line};border-radius:16px;padding:14px;margin-top:12px}
.bx-rate textarea{width:100%;box-sizing:border-box;border:1px solid #DDE3D5;border-radius:12px;padding:10px 12px;font:500 15px 'Plus Jakarta Sans',sans-serif;color:${BX.ink};outline:0;resize:vertical;background:#fff}
.bx-rate textarea:focus{border-color:${BX.green}}
.bx-star-btn{background:none;border:0;cursor:pointer;font-size:30px;line-height:1;padding:0 2px;color:#D6DDD0}
.bx-star-btn.on{color:${BX.amber}}
.bx-btn{height:46px;width:100%;border-radius:13px;border:0;background:${BX.green};color:#fff;font:800 14px 'Plus Jakarta Sans',sans-serif;cursor:pointer}
.bx-btn:disabled{opacity:.6;cursor:default}
.bx-bar{position:fixed;bottom:0;left:50%;transform:translateX(-50%);width:100%;max-width:480px;box-sizing:border-box;padding:12px 16px calc(16px + env(safe-area-inset-bottom));background:#fff;border-top:1px solid ${BX.line};display:flex;gap:12px;align-items:center;z-index:40;box-shadow:0 -10px 30px rgba(13,59,46,.08)}
.bx-bar .bx-step{height:54px;border-radius:16px;min-width:120px}
.bx-bar .bx-step button{width:42px;height:54px}
.bx-cta{flex:1;height:54px;border-radius:16px;border:0;background:${BX.green};color:#fff;font:800 15px 'Plus Jakarta Sans',sans-serif;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;text-decoration:none;box-shadow:0 10px 24px rgba(46,125,50,.3)}
.bx-cta:disabled{opacity:.5;cursor:default;box-shadow:none}

/* cart savings banner (cart page) */
.bx-cart-save{display:flex;align-items:center;gap:12px;margin:0 0 12px;padding:14px 16px;border-radius:18px;background:${BX.ink};color:#fff;animation:bxUp .45s ease both}
.bx-cart-save i{width:44px;height:44px;border-radius:12px;background:${BX.amber};color:${BX.ink};display:grid;place-items:center;flex:none}
.bx-cart-save b{display:block;font-size:16px;font-weight:800}
.bx-cart-save span{display:block;font-size:12px;color:#C8E6C9;margin-top:2px}
.bx-on-apps{display:block;margin-top:3px}

/* laptop: dishes in two columns */
@media(min-width:1024px){
  .bx-rows{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:40px}
  .bx-row:last-child{border-bottom:1px dashed #DDE3D5}
}

/* shared shell, Bites Theory look */
html[data-brand="bites-theory"] .bt-cartbar{background:${BX.green};border-radius:18px;box-shadow:0 14px 30px rgba(46,125,50,.35);animation:bxBar .35s cubic-bezier(.2,.7,.2,1)}
html[data-brand="bites-theory"] .bt-cartbar-c{color:#DCEFDD;font-weight:700}
html[data-brand="bites-theory"] .bt-cartbar-btn{border-radius:13px;color:${BX.greenInk}}
html[data-brand="bites-theory"] .bt-cartbar-x{background:#fff;color:${BX.ink};border:1px solid ${BX.line}}
html[data-brand="bites-theory"] .bt-nav{border-radius:24px;border:1px solid ${BX.line};box-shadow:0 10px 30px rgba(13,59,46,.1)}
html[data-brand="bites-theory"] .bt-nav-i{color:#5B6B63;font-weight:700;font-size:10.5px}
html[data-brand="bites-theory"] .bt-nav-i.on{background:#E8F5E9;color:${BX.ink};font-weight:800}
html[data-brand="bites-theory"] .bt-nav-badge{background:${BX.amber};color:${BX.ink}}
html[data-brand="bites-theory"] .cart-item{border-radius:18px;border:1px solid ${BX.line};box-shadow:0 6px 18px rgba(13,59,46,.04)}
html[data-brand="bites-theory"] .cart-item-name{font-weight:800;letter-spacing:-.1px}
html[data-brand="bites-theory"] .bt-qty{background:${BX.green};box-shadow:0 6px 16px rgba(46,125,50,.25)}
html[data-brand="bites-theory"] .checkout-btn{background:${BX.green};border-radius:14px;box-shadow:0 10px 24px rgba(46,125,50,.3)}
html[data-brand="bites-theory"] .bill{border-radius:18px}
`}</style>
  );
}
