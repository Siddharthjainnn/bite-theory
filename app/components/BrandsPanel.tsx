'use client';

/**
 * Admin → Brands. One kitchen, several storefronts (Bites Theory, Pearl Platter…).
 *
 * What lives here: the brand's public name, tagline, support contacts, the
 * domains that open it, and its status:
 *   - coming_soon → storefront shows the countdown; only staff can place orders
 *   - live        → open to everyone
 *   - hidden      → not listed anywhere
 * Launch countdown / opening-day message are edited in Home Page (switch brand).
 * Only super_admin can save (the API enforces it).
 */
import { useCallback, useEffect, useState } from 'react';
import { API_BASE, C } from '../lib/bite';
import BrandBadge from './BrandBadge';

type Status = 'live' | 'coming_soon' | 'hidden';
interface AdminBrand {
  id: number; slug: string; name: string; shortCode: string; tagline: string | null; status: Status;
  supportPhone: string | null; supportEmail: string | null; whatsapp: string | null; instagram: string | null;
  domains: string[]; templatePrefix: string;
  storefrontConfig?: { launch?: { opensAt?: string | null } } | null;
}

const STATUS_LABEL: Record<Status, string> = {
  live: 'Live',
  coming_soon: 'Coming soon (staff-only orders)',
  hidden: 'Hidden',
};

export default function BrandsPanel({ adminHeaders }: { adminHeaders: () => Record<string, string> }) {
  const [list, setList] = useState<AdminBrand[]>([]);
  const [drafts, setDrafts] = useState<Record<number, AdminBrand>>({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${API_BASE}/brands/admin/all`, { headers: adminHeaders(), cache: 'no-store' });
      if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.message || `HTTP ${r.status}`);
      const rows: AdminBrand[] = await r.json();
      setList(rows);
      setDrafts(Object.fromEntries(rows.map((b) => [b.id, { ...b }])));
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Could not load brands'); }
    setLoading(false);
  }, [adminHeaders]);

  useEffect(() => {
    const t = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const edit = (id: number, patch: Partial<AdminBrand>) =>
    setDrafts((d) => ({ ...d, [id]: { ...d[id], ...patch } }));

  async function save(id: number) {
    const d = drafts[id];
    const orig = list.find((b) => b.id === id);
    if (!d || !orig) return;
    if (d.status === 'live' && orig.status !== 'live'
        && !window.confirm(`Open ${d.name} to everyone now? Customers can start ordering immediately.`)) return;
    setBusy(id);
    try {
      const r = await fetch(`${API_BASE}/brands/${id}`, {
        method: 'PATCH',
        headers: { ...adminHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: d.name, tagline: d.tagline ?? '', status: d.status,
          supportPhone: d.supportPhone ?? '', supportEmail: d.supportEmail ?? '',
          whatsapp: d.whatsapp ?? '', instagram: d.instagram ?? '',
          domains: d.domains,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.message || `HTTP ${r.status}`);
      setMsg(`${d.name} saved ✓`);
      await load();
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Could not save'); }
    setBusy(null);
  }

  const field: React.CSSProperties = {
    width: '100%', padding: '9px 11px', borderRadius: 10, border: `1px solid ${C.line}`,
    fontSize: 14, background: '#fff', color: C.ink,
  };
  const label: React.CSSProperties = { fontSize: 12, fontWeight: 800, color: C.muted, marginBottom: 4, display: 'block' };

  return (
    <div style={{ display: 'grid', gap: 16, maxWidth: 860 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 20 }}>Brands</h2>
        <p style={{ margin: '4px 0 0', color: C.muted, fontSize: 13.5 }}>
          Same kitchen, same riders, separate storefronts. The launch countdown and opening-day
          message are in <b>Home Page</b> — pick the brand in the top switch first.
        </p>
      </div>
      {msg && <div style={{ padding: '10px 12px', borderRadius: 10, background: C.greenSoft, fontWeight: 700, fontSize: 13.5 }}>{msg}</div>}
      {loading && <div style={{ color: C.muted }}>Loading…</div>}

      {list.map((b) => {
        const d = drafts[b.id] || b;
        const opensAt = b.storefrontConfig?.launch?.opensAt;
        const dirty = JSON.stringify(d) !== JSON.stringify(b);
        return (
          <section key={b.id} style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 16, padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
              <BrandBadge brandId={b.id} size="md" />
              <span style={{ fontSize: 12.5, color: C.muted }}>
                Order prefix <b>{b.shortCode}</b> · WhatsApp templates <b>{b.templatePrefix}_*</b>
                {b.status === 'coming_soon' && opensAt ? <> · opens <b>{new Date(opensAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</b></> : null}
              </span>
            </div>

            <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
              <div>
                <span style={label}>Name</span>
                <input style={field} value={d.name} maxLength={60} onChange={(e) => edit(b.id, { name: e.target.value })} />
              </div>
              <div>
                <span style={label}>Status</span>
                <select style={field} value={d.status} disabled={b.id === 1}
                  onChange={(e) => edit(b.id, { status: e.target.value as Status })}>
                  {(Object.keys(STATUS_LABEL) as Status[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </select>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <span style={label}>Tagline</span>
                <input style={field} value={d.tagline ?? ''} maxLength={140} onChange={(e) => edit(b.id, { tagline: e.target.value })} />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <span style={label}>Domains (comma separated)</span>
                <input style={field} value={d.domains.join(', ')}
                  onChange={(e) => edit(b.id, { domains: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} />
              </div>
              <div>
                <span style={label}>Support phone</span>
                <input style={field} value={d.supportPhone ?? ''} maxLength={15} inputMode="tel"
                  onChange={(e) => edit(b.id, { supportPhone: e.target.value })} />
              </div>
              <div>
                <span style={label}>Support email</span>
                <input style={field} value={d.supportEmail ?? ''} maxLength={120} type="email"
                  onChange={(e) => edit(b.id, { supportEmail: e.target.value })} />
              </div>
              <div>
                <span style={label}>WhatsApp number</span>
                <input style={field} value={d.whatsapp ?? ''} maxLength={15} inputMode="tel"
                  onChange={(e) => edit(b.id, { whatsapp: e.target.value })} />
              </div>
              <div>
                <span style={label}>Instagram</span>
                <input style={field} value={d.instagram ?? ''} maxLength={120} placeholder="@handle or link"
                  onChange={(e) => edit(b.id, { instagram: e.target.value })} />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button type="button" disabled={!dirty || busy === b.id} onClick={() => save(b.id)}
                style={{
                  padding: '10px 18px', borderRadius: 10, border: 'none', fontWeight: 800, cursor: dirty ? 'pointer' : 'default',
                  background: dirty ? C.green : C.line, color: dirty ? '#fff' : C.muted,
                }}>
                {busy === b.id ? 'Saving…' : 'Save'}
              </button>
              {dirty && (
                <button type="button" onClick={() => edit(b.id, { ...b })}
                  style={{ padding: '10px 14px', borderRadius: 10, border: `1px solid ${C.line}`, background: '#fff', fontWeight: 700, cursor: 'pointer' }}>
                  Undo
                </button>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
