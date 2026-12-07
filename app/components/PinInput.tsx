'use client';

/**
 * A map pin for an address: pick it on the map (Google key set), use this
 * phone's location, or paste a Google Maps link / "lat, lng". Partner
 * kitchens' staff usually have the customer's WhatsApp location link handy.
 */
import { useState } from 'react';
import dynamic from 'next/dynamic';
import { C } from '../lib/bite';
import { MAPS_KEY } from '../lib/maps';
import type { PickedLocation } from './MapPicker';

const MapPicker = dynamic(() => import('./MapPicker'), { ssr: false });

export type Pin = { lat: number; lng: number };

/** Coordinates out of a pasted Google Maps link or "22.72, 75.86". */
export function parsePin(text: string): Pin | null {
  const s = decodeURIComponent(String(text || '').trim());
  const pats = [
    /@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,              // .../@22.72,75.86,17z
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,              // ...!3d22.72!4d75.86
    /[?&](?:q|query|destination|ll|center)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /^(-?\d{1,2}\.\d{3,}),\s*(-?\d{1,3}\.\d{3,})$/,        // 22.7196, 75.8577
  ];
  for (const p of pats) {
    const m = p.exec(s);
    if (m) {
      const lat = Number(m[1]), lng = Number(m[2]);
      if (lat >= 6 && lat <= 37.5 && lng >= 68 && lng <= 97.5) return { lat, lng };
    }
  }
  return null;
}

export default function PinInput({
  value, onChange, onAddress, label = 'Map pin',
}: {
  value: Pin | null;
  onChange: (p: Pin | null) => void;
  /** the map's address for the pin, to prefill an empty address box */
  onAddress?: (address: string) => void;
  label?: string;
}) {
  const [paste, setPaste] = useState('');
  const [err, setErr] = useState('');
  const [map, setMap] = useState(false);

  const fromPaste = (t: string) => {
    setPaste(t);
    if (!t.trim()) { setErr(''); return; }
    const p = parsePin(t);
    if (p) { onChange(p); setErr(''); }
    else if (/goo\.gl|maps\.app/.test(t)) setErr('Short links can\'t be read here. Open the link, then copy the numbers shown (like 22.7196, 75.8577).');
    else setErr('Paste a Google Maps link or "latitude, longitude".');
  };

  const here = () => {
    if (!navigator.geolocation) { setErr('This device has no location.'); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => { onChange({ lat: Number(p.coords.latitude.toFixed(6)), lng: Number(p.coords.longitude.toFixed(6)) }); setErr(''); },
      () => setErr('Location permission denied.'), { enableHighAccuracy: true, timeout: 10000 });
  };

  return (
    <div className="pin-in">
      <style>{CSS}</style>
      <div className="pin-head">
        <span>{label}</span>
        {value
          ? <a href={`https://www.google.com/maps/search/?api=1&query=${value.lat},${value.lng}`} target="_blank" rel="noopener noreferrer">
              📍 {value.lat.toFixed(5)}, {value.lng.toFixed(5)} ↗</a>
          : <em>not set</em>}
      </div>
      <input
        className="pin-paste" value={paste} onChange={(e) => fromPaste(e.target.value)}
        placeholder="Paste Google Maps link or 22.7196, 75.8577" aria-label={`${label}: paste a link or coordinates`}
      />
      <div className="pin-acts">
        <button type="button" onClick={here}>Use this phone&apos;s location</button>
        {MAPS_KEY && <button type="button" onClick={() => setMap((v) => !v)}>{map ? 'Hide map' : 'Pick on map'}</button>}
        {value && <button type="button" onClick={() => { onChange(null); setPaste(''); }}>Clear</button>}
      </div>
      {map && (
        <div style={{ marginTop: 8 }}>
          <MapPicker height={220} onPick={(l: PickedLocation) => { onChange({ lat: l.lat, lng: l.lng }); onAddress?.(l.address); }} />
        </div>
      )}
      {err && <div className="pin-err" role="alert">{err}</div>}
    </div>
  );
}

const CSS = `
.pin-in{border:1.5px solid ${C.line};border-radius:12px;padding:10px;background:#fbfcfb}
.pin-head{display:flex;justify-content:space-between;gap:8px;font-size:12.5px;font-weight:800;color:${C.ink};margin-bottom:6px;flex-wrap:wrap}
.pin-head a{color:${C.greenDeep};text-decoration:none}
.pin-head em{color:${C.muted};font-style:normal;font-weight:600}
.pin-paste{width:100%;box-sizing:border-box;padding:9px 10px;border:1.5px solid ${C.line};border-radius:10px;font:inherit;font-size:13px}
.pin-acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.pin-acts button{padding:6px 10px;border-radius:99px;border:1.5px solid ${C.line};background:#fff;font:inherit;font-size:12px;font-weight:700;cursor:pointer;color:${C.ink}}
.pin-err{margin-top:6px;color:#a32d2d;font-size:12px;font-weight:700}
`;
