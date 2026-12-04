'use client';

/**
 * Admin → Rider Onboarding. Built for an admin standing with the rider, on a
 * phone: 7 short steps, live camera photos only, then submit; a second admin
 * (or the super admin) reviews and approves, which creates / activates the
 * delivery partner. Backend: /api/rider-onboarding (src/onboarding).
 *
 * Security: photos are captured live and stamped (LiveCamera), uploaded as raw
 * bytes, stored encrypted; saved photos are only fetched when an admin taps
 * them (each view is logged). PAN / DL / account numbers are typed once and
 * come back only as their last 4 digits unless an admin taps "Show" (logged).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE, C } from '../lib/bite';
import LiveCamera, { type Captured } from './LiveCamera';

type Doc = { kind: string; size: number; capturedAt: string; uploadedAt: string; lat: number | null; lng: number | null; uploadedBy: string };
type Dup = { field: string; with: string; status: string; reason?: string };
type App = {
  id: number; status: 'draft' | 'submitted' | 'approved' | 'rejected'; riderId: number | null;
  fullName: string; dob: string; gender: string | null; bloodGroup: string | null; mobile: string; altMobile: string; email: string | null;
  currentAddress: string; currentPincode: string; permanentAddress: string; permanentPincode: string;
  emergencyName: string; emergencyRelation: string; emergencyMobile: string;
  aadhaarLast4: string; panLast4: string; hasPan: boolean;
  vehicleType: string; vehicleNumber: string; vehicleModel: string; dlLast4: string; hasDl: boolean; dlExpiry: string; insuranceExpiry: string;
  bankHolder: string; bankLast4: string; hasBank: boolean; bankIfsc: string; bankName: string | null; bankBranch: string | null; upiVpa: string;
  consentAt: string | null; notes: string | null;
  createdBy: string; createdAt: string; submittedAt: string | null; decidedBy: string | null; decidedAt: string | null; rejectReason: string | null;
  docs: Doc[]; required: string[]; labels: Record<string, string>; problems: string[]; duplicates: Dup[]; keyReady: boolean;
};
type Row = {
  id: number; status: App['status']; name: string | null; mobile: string | null; vehicleType: string | null; vehicleNumber: string | null;
  riderId: number | null; docs: number; docsNeeded: number; expiring: { what: string; days: number }[];
  createdBy: string; decidedBy: string | null; rejectReason: string | null; updatedAt: string;
};
type Rider = { id: number; name: string | null; mobile: string | null };

const MOTOR = ['bike', 'scooter', 'ev_scooter'];
const VEHICLES: [string, string][] = [
  ['bike', 'Motorcycle'], ['scooter', 'Scooter'], ['ev_scooter', 'Electric scooter (registered)'],
  ['ev_lowspeed', 'Low-speed e-bike (no RC needed)'], ['bicycle', 'Bicycle'],
];
const STEPS = ['Rider details', 'Address & emergency', 'Rider photos', 'Aadhaar & PAN', 'Vehicle & licence', 'Bank & UPI', 'Consent & submit'];
const STATUS: Record<App['status'], [string, string, string]> = {
  draft: ['Draft', '#eef1ef', C.muted],
  submitted: ['Waiting for approval', C.orangeSoft, C.orangeDeep],
  approved: ['Approved', C.greenSoft, C.greenDeep],
  rejected: ['Rejected', '#fdecea', '#a32d2d'],
};
const CARD_DOCS = ['aadhaar_front', 'aadhaar_back', 'pan', 'dl_front', 'dl_back', 'rc', 'insurance', 'bank_proof', 'police_verification'];

function adminName(): string {
  try { const s = JSON.parse(sessionStorage.getItem('bt_admin_session') || '{}'); return s.name || s.email || 'Admin'; } catch { return 'Admin'; }
}
const when = (s: string | null) => (s ? new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');

export default function RiderOnboardingPanel({
  adminHeaders, showToast,
}: { adminHeaders: () => Record<string, string>; showToast: (m: string) => void }) {
  const [view, setView] = useState<'list' | 'edit' | 'review'>('list');
  const [tab, setTab] = useState<'submitted' | 'draft' | 'approved' | 'rejected'>('submitted');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [app, setApp] = useState<App | null>(null);
  const [step, setStep] = useState(0);
  const [f, setF] = useState<Record<string, string>>({});
  const [sameAddr, setSameAddr] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [cam, setCam] = useState<{ kind: string; label: string; facing: 'user' | 'environment'; guide: 'card' | 'face' | 'none' } | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [reveal, setReveal] = useState<Record<string, string>>({});
  const [rejectWhy, setRejectWhy] = useState('');
  const thumbsRef = useRef(thumbs);
  thumbsRef.current = thumbs;

  const call = useCallback(async (path: string, init?: RequestInit) => {
    const r = await fetch(`${API_BASE}/rider-onboarding${path}`, {
      cache: 'no-store', ...init,
      headers: { 'Content-Type': 'application/json', ...adminHeaders(), ...(init?.headers || {}) },
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(Array.isArray(j?.message) ? j.message[0] : j?.message || 'Request failed');
    return j;
  }, [adminHeaders]);

  const loadList = useCallback(async () => {
    try { setRows(await call(`?status=${tab}`)); } catch (e) { showToast(e instanceof Error ? e.message : 'Could not load'); }
  }, [call, tab, showToast]);

  useEffect(() => { if (view === 'list') void Promise.resolve().then(loadList); }, [view, loadList]);
  useEffect(() => () => { Object.values(thumbsRef.current).forEach((u) => URL.revokeObjectURL(u)); }, []);

  /* where the admin is standing: stamped on every photo */
  useEffect(() => {
    if (view !== 'edit' || coords || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (p) => setCoords({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) }),
      () => { /* photos say "location off" */ }, { enableHighAccuracy: true, timeout: 10000 });
  }, [view, coords]);

  const fill = (a: App) => {
    setApp(a);
    setF({
      fullName: a.fullName || '', dob: a.dob || '', gender: a.gender || '', bloodGroup: a.bloodGroup || '',
      mobile: a.mobile || '', altMobile: a.altMobile || '', email: a.email || '',
      currentAddress: a.currentAddress || '', currentPincode: a.currentPincode || '',
      permanentAddress: a.permanentAddress || '', permanentPincode: a.permanentPincode || '',
      emergencyName: a.emergencyName || '', emergencyRelation: a.emergencyRelation || '', emergencyMobile: a.emergencyMobile || '',
      aadhaar: '', pan: '', vehicleType: a.vehicleType || '', vehicleNumber: a.vehicleNumber || '', vehicleModel: a.vehicleModel || '',
      dl: '', dlExpiry: a.dlExpiry || '', insuranceExpiry: a.insuranceExpiry || '',
      bankHolder: a.bankHolder || '', bankAccount: '', bankAccountConfirm: '', bankIfsc: a.bankIfsc || '', upiVpa: a.upiVpa || '',
    });
    setConsent(!!a.consentAt);
  };

  const open = async (id: number, toReview = false) => {
    setErr(''); setReveal({});
    try {
      const a = (await call(`/${id}`)) as App;
      fill(a);
      setView(toReview || a.status !== 'draft' ? 'review' : 'edit');
      setStep(0);
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not open'); }
  };

  const start = async (riderId?: number) => {
    setBusy(true);
    try { const r = await call('', { method: 'POST', body: JSON.stringify(riderId ? { riderId } : {}) }); await open(r.id); }
    catch (e) { showToast(e instanceof Error ? e.message : 'Could not start'); }
    finally { setBusy(false); }
  };

  const loadRiders = async () => {
    try {
      const r = await fetch(`${API_BASE}/delivery-partners`, { headers: adminHeaders(), cache: 'no-store' });
      if (r.ok) setRiders(await r.json());
    } catch { /* optional */ }
  };

  const STEP_FIELDS: string[][] = [
    ['fullName', 'dob', 'gender', 'bloodGroup', 'mobile', 'altMobile', 'email'],
    ['currentAddress', 'currentPincode', 'permanentAddress', 'permanentPincode', 'emergencyName', 'emergencyRelation', 'emergencyMobile'],
    [],
    ['aadhaar', 'pan'],
    ['vehicleType', 'vehicleNumber', 'vehicleModel', 'dl', 'dlExpiry', 'insuranceExpiry'],
    ['bankHolder', 'bankAccount', 'bankAccountConfirm', 'bankIfsc', 'upiVpa'],
    [],
  ];

  const saveStep = async (next: number) => {
    if (!app) return;
    setErr('');
    const body: Record<string, unknown> = {};
    for (const k of STEP_FIELDS[step]) {
      const v = f[k] ?? '';
      if (['aadhaar', 'pan', 'dl', 'bankAccount', 'bankAccountConfirm'].includes(k) && !v) continue; // keep what's saved
      body[k] = v;
    }
    if (step === 1 && sameAddr) { body.permanentAddress = f.currentAddress; body.permanentPincode = f.currentPincode; }
    if (step === 5 && f.bankAccount && f.bankAccount !== f.bankAccountConfirm) { setErr('Account numbers do not match'); return; }
    if (coords) { body.captureLat = coords.lat; body.captureLng = coords.lng; }
    setBusy(true);
    try {
      const a = Object.keys(body).length ? (await call(`/${app.id}`, { method: 'PATCH', body: JSON.stringify(body) })) as App : app;
      fill(a);
      setStep(next);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not save'); }
    finally { setBusy(false); }
  };

  const uploaded = async (c: Captured) => {
    if (!app || !cam) return;
    const kind = cam.kind;
    setCam(null);
    setBusy(true);
    try {
      const r = await fetch(`${API_BASE}/rider-onboarding/${app.id}/documents/${kind}`, {
        method: 'POST',
        headers: {
          ...adminHeaders(), 'Content-Type': 'image/jpeg', 'x-source': 'camera', 'x-captured-at': c.capturedAt,
          'x-width': String(c.width), 'x-height': String(c.height),
          ...(c.lat != null ? { 'x-lat': String(c.lat), 'x-lng': String(c.lng), 'x-accuracy': String(c.accuracy ?? '') } : {}),
        },
        body: c.blob,
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.message || 'Upload failed');
      setThumbs((t) => { if (t[kind]) URL.revokeObjectURL(t[kind]); return { ...t, [kind]: c.url }; });
      if (j.duplicateOf) showToast(`⚠ This exact photo is already saved on application #${j.duplicateOf.applicationId}. Take a fresh one.`);
      else showToast(`${app.labels[kind]} saved`);
      /* refresh the photo list only: never reset what's typed on this step */
      setApp((await call(`/${app.id}`)) as App);
    } catch (e) { showToast(e instanceof Error ? e.message : 'Upload failed'); URL.revokeObjectURL(c.url); }
    finally { setBusy(false); }
  };

  /** Fetch a saved photo (logged on the server) only when someone taps it. */
  const viewDoc = async (kind: string) => {
    if (!app || thumbs[kind]) return;
    try {
      const r = await fetch(`${API_BASE}/rider-onboarding/${app.id}/documents/${kind}`, { headers: adminHeaders(), cache: 'no-store' });
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j?.message || 'Could not open the photo'); }
      const url = URL.createObjectURL(await r.blob());
      setThumbs((t) => ({ ...t, [kind]: url }));
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not open'); }
  };

  const doReveal = async (field: 'pan' | 'dl' | 'bank') => {
    if (!app) return;
    try {
      const r = await call(`/${app.id}/reveal/${field}`);
      setReveal((x) => ({ ...x, [field]: r.value }));
      setTimeout(() => setReveal((x) => { const y = { ...x }; delete y[field]; return y; }), 30_000);
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not show'); }
  };

  const act = async (path: string, body: unknown, ok: string, after: 'list' | 'reload' = 'reload') => {
    if (!app) return;
    setBusy(true);
    try {
      await call(`/${app.id}${path}`, { method: path ? 'POST' : 'DELETE', body: body ? JSON.stringify(body) : undefined });
      showToast(ok);
      if (after === 'list') { setView('list'); setApp(null); } else await open(app.id, true);
    } catch (e) { showToast(e instanceof Error ? e.message : 'Failed'); }
    finally { setBusy(false); }
  };

  const submit = async () => {
    if (!app) return;
    setBusy(true); setErr('');
    try {
      if (consent !== !!app.consentAt) await call(`/${app.id}`, { method: 'PATCH', body: JSON.stringify({ consent }) });
      await call(`/${app.id}/submit`, { method: 'POST' });
      showToast('Submitted for approval');
      await open(app.id, true);
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not submit'); }
    finally { setBusy(false); }
  };

  const input = (k: string, label: string, opt: { type?: string; ph?: string; mode?: React.HTMLAttributes<HTMLInputElement>['inputMode']; help?: string; upper?: boolean; max?: number } = {}) => (
    <label className="ro-field">
      <span>{label}</span>
      <input type={opt.type || 'text'} value={f[k] ?? ''} placeholder={opt.ph} inputMode={opt.mode} maxLength={opt.max}
        autoComplete="off" autoCapitalize={opt.upper ? 'characters' : undefined}
        onChange={(e) => setF({ ...f, [k]: opt.upper ? e.target.value.toUpperCase() : e.target.value })} />
      {opt.help && <small>{opt.help}</small>}
    </label>
  );

  const docTile = (kind: string, facing: 'user' | 'environment' = 'environment', optional = false) => {
    if (!app) return null;
    const have = app.docs.find((d) => d.kind === kind);
    const guide = kind === 'selfie' ? 'face' : CARD_DOCS.includes(kind) ? 'card' : 'none';
    return (
      <div className={`ro-doc ${have ? 'done' : ''}`} key={kind}>
        <button className="ro-doc-img" onClick={() => (have ? viewDoc(kind) : setCam({ kind, label: app.labels[kind], facing, guide }))}
          aria-label={have ? `View ${app.labels[kind]}` : `Take ${app.labels[kind]}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- blob preview */}
          {thumbs[kind] ? <img src={thumbs[kind]} alt={app.labels[kind]} />
            : have ? <span>✓ Saved<br /><small>tap to view</small></span> : <span className="ro-cam-ico" aria-hidden>📷</span>}
        </button>
        <div className="ro-doc-meta">
          <b>{app.labels[kind]}</b>{optional && <span className="ro-opt"> optional</span>}
          {have && <small>{when(have.capturedAt)}{have.lat != null ? ' · GPS ✓' : ''}</small>}
          <button className="ro-link" onClick={() => setCam({ kind, label: app.labels[kind], facing, guide })} disabled={busy}>
            {have ? 'Retake' : 'Take photo'}
          </button>
        </div>
      </div>
    );
  };

  /* ── list ── */
  if (view === 'list') {
    return (
      <div className="ro">
        <style>{CSS}</style>
        <div className="ro-head">
          <div><h2>Rider onboarding</h2><p>Live photos, documents and bank details, checked and approved before a rider can log in.</p></div>
          <button className="ro-btn" disabled={busy} onClick={() => start()}>+ New rider</button>
        </div>
        <details className="ro-existing" onToggle={(e) => { if ((e.target as HTMLDetailsElement).open && !riders.length) void loadRiders(); }}>
          <summary>Complete KYC for a rider who already works with you</summary>
          <div className="ro-row">
            <select aria-label="Existing rider" onChange={(e) => e.target.value && start(Number(e.target.value))} defaultValue="">
              <option value="">Choose rider…</option>
              {riders.map((r) => <option key={r.id} value={r.id}>{r.name} · {r.mobile}</option>)}
            </select>
          </div>
        </details>
        <div className="ro-tabs" role="tablist">
          {(['submitted', 'draft', 'approved', 'rejected'] as const).map((k) => (
            <button key={k} role="tab" aria-selected={tab === k} data-on={tab === k ? '1' : '0'} onClick={() => setTab(k)}>{STATUS[k][0]}</button>
          ))}
        </div>
        {rows && rows.length === 0 && <div className="ro-empty">Nothing here.</div>}
        <div className="ro-list">
          {rows?.map((r) => (
            <button key={r.id} className="ro-card" onClick={() => open(r.id)}>
              <div className="ro-card-top">
                <b>{r.name || 'New rider'}</b>
                <span className="ro-chip" style={{ background: STATUS[r.status][1], color: STATUS[r.status][2] }}>{STATUS[r.status][0]}</span>
              </div>
              <div className="ro-sub">{r.mobile || 'no mobile yet'} · {r.vehicleNumber || r.vehicleType || 'no vehicle yet'} · photos {r.docs}/{r.docsNeeded}</div>
              <div className="ro-sub">by {r.createdBy} · {when(r.updatedAt)}{r.decidedBy ? ` · ${r.status} by ${r.decidedBy}` : ''}</div>
              {r.rejectReason && <div className="ro-warn">Rejected: {r.rejectReason}</div>}
              {r.expiring.map((x) => <div key={x.what} className="ro-warn">{x.what} {x.days < 0 ? 'expired' : `expires in ${x.days} days`}</div>)}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (!app) return null;
  const motor = MOTOR.includes(f.vehicleType);
  const stat = STATUS[app.status];

  /* ── review (submitted / approved / rejected) ── */
  if (view === 'review') {
    const row = (k: string, v: React.ReactNode) => <div className="ro-kv"><span>{k}</span><b>{v || '—'}</b></div>;
    return (
      <div className="ro">
        <style>{CSS}</style>
        <button className="ro-link" onClick={() => { setView('list'); setApp(null); }}>← All riders</button>
        <div className="ro-head">
          <div><h2>{app.fullName || 'New rider'}</h2><p>Application #{app.id} · filled in by {app.createdBy} · {when(app.createdAt)}</p></div>
          <span className="ro-chip big" style={{ background: stat[1], color: stat[2] }}>{stat[0]}</span>
        </div>
        {!app.keyReady && <div className="ro-err">Document encryption key is missing on the server (RIDER_DOC_KEY). Photos can&apos;t be saved or opened.</div>}
        {app.duplicates.length > 0 && (
          <div className="ro-err">
            <b>Matches with other riders. Check before approving:</b>
            {app.duplicates.map((d, i) => <div key={i}>• {d.field} same as {d.with} ({d.status}){d.reason ? `: rejected for "${d.reason}"` : ''}</div>)}
          </div>
        )}
        {app.status === 'rejected' && <div className="ro-err">Rejected by {app.decidedBy}: {app.rejectReason}</div>}
        {app.status === 'approved' && <div className="ro-ok">Approved by {app.decidedBy} · {when(app.decidedAt)}. Rider #{app.riderId} can log in to the rider app.</div>}
        {app.status === 'draft' && app.problems.length > 0 && <div className="ro-err">Still needed: {app.problems.join(', ')}</div>}

        <section className="ro-sec">
          <h3>Rider</h3>
          {row('Mobile', app.mobile)}{row('Alternate mobile', app.altMobile)}{row('Date of birth', app.dob)}
          {row('Gender / blood group', [app.gender, app.bloodGroup].filter(Boolean).join(' · '))}
          {row('Current address', `${app.currentAddress} ${app.currentPincode}`)}{row('Permanent address', `${app.permanentAddress} ${app.permanentPincode || ''}`)}
          {row('Emergency contact', `${app.emergencyName} (${app.emergencyRelation}) · ${app.emergencyMobile}`)}
        </section>
        <section className="ro-sec">
          <h3>Identity &amp; vehicle</h3>
          {row('Aadhaar', app.aadhaarLast4 ? `XXXX XXXX ${app.aadhaarLast4}` : '')}
          {row('PAN', app.hasPan ? (reveal.pan || `XXXXXX${app.panLast4}`) : '')}
          {app.hasPan && !reveal.pan && <button className="ro-link" onClick={() => doReveal('pan')}>Show PAN</button>}
          {row('Vehicle', `${VEHICLES.find((v) => v[0] === app.vehicleType)?.[1] || app.vehicleType} · ${app.vehicleNumber} ${app.vehicleModel ? `· ${app.vehicleModel}` : ''}`)}
          {app.hasDl && row('Driving licence', `${reveal.dl || `XXXXXXXX${app.dlLast4}`} · valid till ${app.dlExpiry}`)}
          {app.hasDl && !reveal.dl && <button className="ro-link" onClick={() => doReveal('dl')}>Show licence number</button>}
          {app.insuranceExpiry && row('Insurance valid till', app.insuranceExpiry)}
        </section>
        <section className="ro-sec">
          <h3>Bank</h3>
          {row('Account holder', app.bankHolder)}
          {row('Account', app.hasBank ? (reveal.bank || `XXXXXXXX${app.bankLast4}`) : '')}
          {app.hasBank && !reveal.bank && <button className="ro-link" onClick={() => doReveal('bank')}>Show account number</button>}
          {row('IFSC', `${app.bankIfsc}${app.bankName ? ` · ${app.bankName}${app.bankBranch ? `, ${app.bankBranch}` : ''}` : ''}`)}
          {row('UPI ID (daily pay)', app.upiVpa)}
          {row('Consent', app.consentAt ? `Given ${when(app.consentAt)}` : 'Not given')}
        </section>
        <section className="ro-sec">
          <h3>Photos <small>(tap to open; each view is logged)</small></h3>
          <div className="ro-docs">
            {[...app.required, ...['pan', 'police_verification'].filter((k) => !app.required.includes(k) && app.docs.some((d) => d.kind === k))].map((k) => {
              const have = app.docs.find((d) => d.kind === k);
              return (
                <div key={k} className={`ro-doc ${have ? 'done' : 'missing'}`}>
                  <button className="ro-doc-img" onClick={() => have && viewDoc(k)} disabled={!have} aria-label={`View ${app.labels[k]}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- blob preview */}
                    {thumbs[k] ? <img src={thumbs[k]} alt={app.labels[k]} /> : <span>{have ? 'Tap to view' : 'Missing'}</span>}
                  </button>
                  <div className="ro-doc-meta"><b>{app.labels[k]}</b>{have && <small>{when(have.capturedAt)} · by {have.uploadedBy}{have.lat != null ? ` · ${have.lat.toFixed(4)}, ${have.lng?.toFixed(4)}` : ''}</small>}</div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="ro-actions">
          {app.status === 'draft' && <button className="ro-btn" onClick={() => setView('edit')}>Continue filling in</button>}
          {app.status === 'submitted' && (
            <>
              <button className="ro-btn" disabled={busy} onClick={() => {
                if (window.confirm(`Approve ${app.fullName}? They become an active rider and can log in.`)) void act('/approve', null, `${app.fullName} approved`);
              }}>Approve rider</button>
              <div className="ro-reject">
                <input placeholder="Reason, if rejecting" value={rejectWhy} onChange={(e) => setRejectWhy(e.target.value)} aria-label="Reject reason" />
                <button className="ro-btn danger" disabled={busy || rejectWhy.trim().length < 5} onClick={() => act('/reject', { reason: rejectWhy }, 'Rejected')}>Reject</button>
              </div>
              <button className="ro-link" disabled={busy} onClick={() => act('/reopen', null, 'Back to draft')}>Send back to fix something</button>
            </>
          )}
          {app.status === 'rejected' && <button className="ro-btn ghost" disabled={busy} onClick={() => act('/reopen', null, 'Reopened')}>Reopen</button>}
          {app.status !== 'approved' && (
            <button className="ro-link danger" disabled={busy} onClick={() => {
              if (window.confirm('Delete this application and all its photos permanently?')) void act('', null, 'Deleted', 'list');
            }}>Delete application and photos</button>
          )}
        </div>
      </div>
    );
  }

  /* ── wizard ── */
  return (
    <div className="ro">
      <style>{CSS}</style>
      {cam && (
        <LiveCamera label={cam.label} facing={cam.facing} guide={cam.guide} adminName={adminName()} coords={coords}
          onDone={uploaded} onClose={() => setCam(null)} />
      )}
      <button className="ro-link" onClick={() => { setView('list'); setApp(null); }}>← All riders</button>
      <div className="ro-progress" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
        {STEPS.map((s, i) => <div key={s} data-on={i <= step ? '1' : '0'} />)}
      </div>
      <div className="ro-stephead">
        <small>Step {step + 1} of {STEPS.length}</small>
        <h2>{STEPS[step]}</h2>
      </div>
      {!app.keyReady && <div className="ro-err">Document encryption key is missing on the server (RIDER_DOC_KEY). Ask your developer to add it before onboarding.</div>}

      {step === 0 && (
        <section className="ro-sec">
          {input('fullName', 'Full name (as on Aadhaar)', { max: 80 })}
          <div className="ro-2">
            {input('dob', 'Date of birth', { type: 'date' })}
            <label className="ro-field"><span>Blood group</span>
              <select value={f.bloodGroup} onChange={(e) => setF({ ...f, bloodGroup: e.target.value })}>
                <option value="">—</option>{['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((b) => <option key={b}>{b}</option>)}
              </select>
            </label>
          </div>
          <label className="ro-field"><span>Gender</span>
            <select value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })}>
              <option value="">—</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
            </select>
          </label>
          {input('mobile', 'Mobile (rider logs in with this)', { type: 'tel', mode: 'numeric', max: 14, ph: '98xxxxxx10' })}
          {input('altMobile', 'Alternate mobile (family / second SIM)', { type: 'tel', mode: 'numeric', max: 14 })}
          {input('email', 'Email (optional)', { type: 'email', max: 120 })}
        </section>
      )}

      {step === 1 && (
        <section className="ro-sec">
          {input('currentAddress', 'Current address (where the rider lives now)', { max: 300 })}
          {input('currentPincode', 'Pincode', { mode: 'numeric', max: 6 })}
          <label className="ro-check"><input type="checkbox" checked={sameAddr} onChange={(e) => setSameAddr(e.target.checked)} /> Permanent address is the same</label>
          {!sameAddr && <>{input('permanentAddress', 'Permanent address (as on Aadhaar)', { max: 300 })}{input('permanentPincode', 'Permanent pincode', { mode: 'numeric', max: 6 })}</>}
          <h3>Emergency contact</h3>
          {input('emergencyName', 'Name', { max: 80 })}
          <label className="ro-field"><span>Relation</span>
            <select value={f.emergencyRelation} onChange={(e) => setF({ ...f, emergencyRelation: e.target.value })}>
              <option value="">—</option>{['Father', 'Mother', 'Spouse', 'Brother', 'Sister', 'Son', 'Daughter', 'Friend', 'Other'].map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          {input('emergencyMobile', 'Their mobile (not the rider\'s)', { type: 'tel', mode: 'numeric', max: 14 })}
        </section>
      )}

      {step === 2 && (
        <section className="ro-sec">
          <p className="ro-hint">Photos open the camera directly. Gallery pictures can&apos;t be used.</p>
          {docTile('selfie', 'user')}
          {docTile('rider_with_vehicle')}
        </section>
      )}

      {step === 3 && (
        <section className="ro-sec">
          {input('aadhaar', app.aadhaarLast4 ? `Aadhaar number (saved: XXXX XXXX ${app.aadhaarLast4}; type again to change)` : 'Aadhaar number (12 digits)',
            { mode: 'numeric', max: 14, help: 'Checked and then only the last 4 digits are kept.' })}
          {docTile('aadhaar_front')}
          {docTile('aadhaar_back')}
          <p className="ro-hint">A masked Aadhaar (first 8 digits hidden) from the UIDAI site is preferred.</p>
          {input('pan', app.hasPan ? `PAN (saved: XXXXXX${app.panLast4}; type again to change)` : 'PAN number (optional, for tax)', { upper: true, max: 10, ph: 'ABCDE1234F' })}
          {docTile('pan', 'environment', true)}
        </section>
      )}

      {step === 4 && (
        <section className="ro-sec">
          <label className="ro-field"><span>Vehicle type</span>
            <select value={f.vehicleType} onChange={(e) => setF({ ...f, vehicleType: e.target.value })}>
              <option value="">Choose…</option>{VEHICLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          {f.vehicleType !== 'bicycle' && input('vehicleNumber', 'Vehicle number', { upper: true, max: 13, ph: 'MP09AB1234' })}
          {input('vehicleModel', 'Model (optional)', { max: 60, ph: 'Hero Splendor' })}
          {motor && (
            <>
              {input('dl', app.hasDl ? `Driving licence (saved: …${app.dlLast4}; type again to change)` : 'Driving licence number', { upper: true, max: 20, ph: 'MP09 20150012345' })}
              {input('dlExpiry', 'Licence valid till', { type: 'date' })}
              {input('insuranceExpiry', 'Insurance valid till', { type: 'date' })}
            </>
          )}
          {f.vehicleType && app.vehicleType !== f.vehicleType && <p className="ro-hint">Save this step to see the photos this vehicle needs.</p>}
          {app.vehicleType && motor && <>{docTile('dl_front')}{docTile('dl_back')}{docTile('rc')}{docTile('insurance')}</>}
          {app.vehicleType && <>{docTile('vehicle_front')}{motor && docTile('vehicle_side')}</>}
        </section>
      )}

      {step === 5 && (
        <section className="ro-sec">
          {input('bankHolder', 'Account holder name (as in bank)', { max: 80 })}
          {input('bankAccount', app.hasBank ? `Account number (saved: …${app.bankLast4}; type again to change)` : 'Account number', { type: 'password', mode: 'numeric', max: 18 })}
          {f.bankAccount && input('bankAccountConfirm', 'Type the account number again', { mode: 'numeric', max: 18 })}
          {input('bankIfsc', 'IFSC', { upper: true, max: 11, ph: 'SBIN0001234', help: app.bankName ? `${app.bankName}${app.bankBranch ? `, ${app.bankBranch}` : ''}` : undefined })}
          {input('upiVpa', 'UPI ID for daily pay', { max: 100, ph: '98xxxxxx10@ybl' })}
          {docTile('bank_proof')}
          <h3>Police verification</h3>
          {docTile('police_verification', 'environment', true)}
        </section>
      )}

      {step === 6 && (
        <section className="ro-sec">
          <div className="ro-consent">
            <p><b>राइडर को पढ़कर सुनाएँ:</b> मैं Bites Theory को अपनी फोटो, दस्तावेज़ और बैंक जानकारी delivery partner के रूप में
              verification, payment और सुरक्षा के लिए रखने की अनुमति देता/देती हूँ। ये जानकारी किसी और को नहीं दी जाएगी, सिवाय कानूनी ज़रूरत के।</p>
            <p>I allow Bites Theory to keep my photos, documents and bank details for verification, payments and safety as a delivery partner.
              I have read or been told the <a href="/rider/terms" target="_blank">Rider Terms</a> and <a href="/rider/privacy" target="_blank">Privacy Policy</a>.</p>
            <label className="ro-check big"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> The rider heard this and agreed</label>
          </div>
          {app.problems.filter((p) => p !== 'Rider consent').length > 0 ? (
            <div className="ro-err">
              <b>Still needed before submitting:</b>
              {app.problems.filter((p) => p !== 'Rider consent').map((p) => <div key={p}>• {p}</div>)}
            </div>
          ) : <div className="ro-ok">Everything is filled in.</div>}
          {app.duplicates.length > 0 && <div className="ro-err">{app.duplicates.map((d, i) => <div key={i}>⚠ {d.field} same as {d.with}</div>)}</div>}
        </section>
      )}

      {err && <div className="ro-err" role="alert">{err}</div>}
      <div className="ro-nav">
        {step > 0 && <button className="ro-btn ghost" disabled={busy} onClick={() => saveStep(step - 1)}>Back</button>}
        {step < STEPS.length - 1
          ? <button className="ro-btn" disabled={busy} onClick={() => saveStep(step + 1)}>{busy ? 'Saving…' : 'Save & next'}</button>
          : <button className="ro-btn" disabled={busy || !consent} onClick={submit}>{busy ? 'Submitting…' : 'Submit for approval'}</button>}
      </div>
    </div>
  );
}

const CSS = `
.ro{max-width:760px}
.ro h2{margin:0;font-size:22px;color:${C.ink}}
.ro h3{margin:10px 0 4px;font-size:15px;color:${C.ink}}
.ro h3 small{font-weight:500;color:${C.muted};font-size:12px}
.ro-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin:6px 0 12px}
.ro-head p{margin:4px 0 0;color:${C.muted};font-size:13px}
.ro-btn{background:${C.green};color:#fff;border:none;border-radius:12px;padding:12px 18px;font-weight:800;font-size:15px;cursor:pointer;min-height:48px}
.ro-btn.ghost{background:#fff;color:${C.ink};border:1px solid ${C.line}}
.ro-btn.danger{background:#c0392b}
.ro-btn:disabled{opacity:.5;cursor:default}
.ro-link{background:none;border:none;padding:6px 0;color:${C.greenDeep};font-weight:800;font-size:13.5px;cursor:pointer;text-align:left}
.ro-link.danger{color:#a32d2d}
.ro-existing{background:#fff;border:1px solid ${C.line};border-radius:12px;padding:10px 12px;margin-bottom:12px;font-size:13.5px}
.ro-existing summary{cursor:pointer;font-weight:700;color:${C.ink}}
.ro-row{display:flex;gap:8px;margin-top:8px}
.ro select,.ro input[type=text],.ro input[type=tel],.ro input[type=date],.ro input[type=email],.ro input[type=password],.ro input:not([type]){border:1px solid ${C.line};border-radius:10px;padding:12px;font-size:16px;background:#fff;color:${C.ink};width:100%;box-sizing:border-box;min-height:48px}
.ro-tabs{display:flex;gap:6px;overflow-x:auto;margin-bottom:12px}
.ro-tabs button{white-space:nowrap;padding:9px 14px;border-radius:20px;border:1px solid ${C.line};background:#fff;color:${C.muted};font-weight:800;font-size:13px;cursor:pointer}
.ro-tabs button[data-on="1"]{border-color:${C.green};background:${C.greenSoft};color:${C.greenDeep}}
.ro-list{display:grid;gap:10px}
.ro-card{text-align:left;background:#fff;border:1px solid ${C.line};border-radius:14px;padding:12px 14px;cursor:pointer;display:grid;gap:3px;font:inherit;color:inherit}
.ro-card-top{display:flex;justify-content:space-between;gap:8px;align-items:center}
.ro-chip{font-size:11.5px;font-weight:800;padding:3px 9px;border-radius:99px;white-space:nowrap}
.ro-chip.big{font-size:13px;padding:6px 12px}
.ro-sub{font-size:12.5px;color:${C.muted}}
.ro-warn{font-size:12.5px;color:#a32d2d;font-weight:700}
.ro-empty{color:${C.muted};font-size:13.5px;padding:20px;text-align:center;background:#fff;border:1px dashed ${C.line};border-radius:14px}
.ro-progress{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin:8px 0}
.ro-progress div{height:6px;border-radius:99px;background:#e2e9e4}
.ro-progress div[data-on="1"]{background:${C.green}}
.ro-stephead small{color:${C.muted};font-weight:700}
.ro-sec{background:#fff;border:1px solid ${C.line};border-radius:16px;padding:14px;margin:10px 0;display:grid;gap:12px}
.ro-field{display:grid;gap:5px;font-size:13px;font-weight:700;color:${C.muted}}
.ro-field small{font-weight:500;color:${C.muted};font-size:12px}
.ro-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.ro-check{display:flex;gap:10px;align-items:center;font-size:14px;font-weight:600;color:${C.ink}}
.ro-check input{width:22px;height:22px}
.ro-check.big{font-size:15px;font-weight:800;margin-top:6px}
.ro-hint{margin:0;font-size:12.5px;color:${C.muted}}
.ro-doc{display:flex;gap:12px;align-items:center;border:1px solid ${C.line};border-radius:14px;padding:10px;background:#fbfdfb}
.ro-doc.done{border-color:#b9dfbb;background:${C.greenSoft}}
.ro-doc.missing{border-color:#f0c4c0;background:#fdf3f2}
.ro-doc-img{width:96px;height:72px;flex-shrink:0;border-radius:10px;border:1px dashed ${C.line};background:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden;cursor:pointer;font-size:12px;color:${C.muted};padding:0;text-align:center}
.ro-doc-img img{width:100%;height:100%;object-fit:cover}
.ro-cam-ico{font-size:26px}
.ro-doc-meta{display:grid;gap:2px;font-size:13.5px;color:${C.ink};min-width:0}
.ro-doc-meta small{color:${C.muted};font-size:11.5px}
.ro-opt{color:${C.muted};font-size:11.5px;font-weight:600}
.ro-docs{display:grid;gap:8px}
.ro-kv{display:flex;justify-content:space-between;gap:12px;font-size:13.5px;border-bottom:1px solid ${C.line};padding:6px 0}
.ro-kv span{color:${C.muted}}
.ro-kv b{text-align:right;color:${C.ink};font-weight:700;word-break:break-word}
.ro-err{background:#fdecea;color:#8a2a22;border-radius:12px;padding:10px 12px;font-size:13px;margin:8px 0;display:grid;gap:3px}
.ro-ok{background:${C.greenSoft};color:${C.greenDeep};border-radius:12px;padding:10px 12px;font-size:13px;font-weight:700;margin:8px 0}
.ro-consent{background:#f6f9f7;border:1px solid ${C.line};border-radius:12px;padding:12px;font-size:13.5px;line-height:1.55;color:${C.ink}}
.ro-consent p{margin:0 0 8px}
.ro-nav{position:sticky;bottom:0;display:flex;gap:10px;padding:12px 0 calc(12px + env(safe-area-inset-bottom));background:linear-gradient(to top, ${C.bg || '#f4f6f5'} 70%, transparent)}
.ro-nav .ro-btn{flex:1}
.ro-actions{display:grid;gap:10px;margin:14px 0 30px}
.ro-reject{display:flex;gap:8px}
.ro-reject input{flex:1}
@media (max-width:480px){.ro-2{grid-template-columns:1fr}}
`;
