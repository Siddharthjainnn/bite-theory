'use client';

/**
 * Live Orders: one-tap rain bonus. While on, every order a rider takes pays
 * +₹X (Admin → Rider incentives sets the amount). Riders see a blue banner.
 */
import { useCallback, useEffect, useState } from 'react';
import { API_BASE } from '../lib/bite';

type Surge = { id: number; name: string; active: boolean; amount: number | null; kind: string };

export default function RainSwitch({
  adminHeaders, showToast,
}: { adminHeaders: () => Record<string, string>; showToast: (m: string) => void }) {
  const [rain, setRain] = useState<Surge | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${API_BASE}/incentives`, { headers: adminHeaders(), cache: 'no-store' });
      if (!r.ok) return; // older backend or no access: hide
      const list = (await r.json()) as Surge[];
      setRain(list.find((s) => s.kind === 'surge') || null);
      setReady(true);
    } catch { /* hide */ }
  }, [adminHeaders]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  if (!ready) return null;
  const on = !!rain?.active;
  const amount = rain?.amount || 15;

  const toggle = async () => {
    setBusy(true);
    try {
      const r = await fetch(`${API_BASE}/incentives/surge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...adminHeaders() },
        body: JSON.stringify({ on: !on, amount }),
      });
      if (!r.ok) throw new Error('Could not switch the rain bonus');
      showToast(!on ? `🌧️ Rain bonus ON: riders get +₹${amount} per order` : 'Rain bonus OFF');
      await load();
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not switch'); }
    finally { setBusy(false); }
  };

  return (
    <button onClick={toggle} disabled={busy} aria-pressed={on}
      title="Riders get extra pay on every order while it rains"
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 8, borderRadius: 99, padding: '7px 14px',
        border: `1px solid ${on ? '#1e5aa8' : '#d6dfe8'}`, cursor: 'pointer', fontWeight: 800, fontSize: 12.5,
        background: on ? '#1e5aa8' : '#fff', color: on ? '#fff' : '#33475b', marginBottom: 10,
      }}>
      🌧️ Rain bonus {on ? `ON · +₹${amount}/order · tap to stop` : `off · tap to start (+₹${amount}/order)`}
    </button>
  );
}
