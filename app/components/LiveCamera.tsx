'use client';

/**
 * Full-screen LIVE camera for rider KYC. There is deliberately no "choose from
 * gallery": the picture comes straight from the camera stream, is resized
 * (max 1600 px) and gets a burned-in stamp — what it is, date and time, GPS and
 * the admin's name — so a photo can't be reused for another document or rider.
 * onDone receives the JPEG and its capture details for upload.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export type Captured = {
  blob: Blob; url: string; capturedAt: string; width: number; height: number;
  lat: number | null; lng: number | null; accuracy: number | null;
};

const MAX = 1600;

export default function LiveCamera({
  label, facing = 'environment', guide = 'none', adminName, coords, onDone, onClose,
}: {
  label: string;
  facing?: 'user' | 'environment';
  guide?: 'card' | 'face' | 'none';
  adminName: string;
  coords: { lat: number; lng: number; accuracy: number } | null;
  onDone: (c: Captured) => void;
  onClose: () => void;
}) {
  const video = useRef<HTMLVideoElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const [mode, setMode] = useState(facing);
  const [err, setErr] = useState('');
  const [ready, setReady] = useState(false);
  const [shot, setShot] = useState<Captured | null>(null);

  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };

  const start = useCallback(async (m: 'user' | 'environment') => {
    stop();
    setReady(false);
    setErr('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setErr('This browser cannot open the camera. Use Chrome on the phone, on the https site.');
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: m }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      stream.current = s;
      if (video.current) {
        video.current.srcObject = s;
        await video.current.play().catch(() => { /* autoplay handled by muted+playsInline */ });
      }
      setReady(true);
    } catch (e) {
      const n = (e as DOMException)?.name;
      setErr(n === 'NotAllowedError'
        ? 'Camera permission is blocked. Allow the camera for this site in the browser settings, then try again.'
        : n === 'NotFoundError' ? 'No camera found on this device.' : 'Could not open the camera. Close other apps using it and try again.');
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => start(mode));
    return stop;
  }, [mode, start]);

  const capture = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const scale = Math.min(1, MAX / Math.max(v.videoWidth, v.videoHeight));
    const w = Math.round(v.videoWidth * scale);
    const h = Math.round(v.videoHeight * scale);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    if (!g) return;
    if (mode === 'user') { g.translate(w, 0); g.scale(-1, 1); } // selfie as seen in the mirror
    g.drawImage(v, 0, 0, w, h);
    g.setTransform(1, 0, 0, 1, 0, 0);
    /* burned-in stamp */
    const now = new Date();
    const when = now.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const where = coords ? `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}` : 'location off';
    const fs = Math.max(14, Math.round(w / 55));
    const band = fs * 2.9;
    g.fillStyle = 'rgba(13,59,46,0.78)';
    g.fillRect(0, h - band, w, band);
    g.fillStyle = '#ffffff';
    g.font = `700 ${fs}px system-ui, sans-serif`;
    g.fillText(`BITES THEORY KYC · ${label}`, fs * 0.7, h - band + fs * 1.2);
    g.font = `500 ${Math.round(fs * 0.85)}px system-ui, sans-serif`;
    g.fillText(`${when} · ${where} · by ${adminName}`, fs * 0.7, h - band + fs * 2.35);
    c.toBlob((blob) => {
      if (!blob) return;
      setShot({
        blob, url: URL.createObjectURL(blob), capturedAt: now.toISOString(), width: w, height: h,
        lat: coords?.lat ?? null, lng: coords?.lng ?? null, accuracy: coords?.accuracy ?? null,
      });
    }, 'image/jpeg', 0.82);
  };

  const retake = () => { if (shot) URL.revokeObjectURL(shot.url); setShot(null); };
  const use = () => { if (shot) { stop(); onDone(shot); } };

  return (
    <div role="dialog" aria-label={`Take photo: ${label}`} style={{
      position: 'fixed', inset: 0, zIndex: 200, background: '#000', display: 'flex', flexDirection: 'column', color: '#fff',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', background: 'rgba(0,0,0,.6)' }}>
        <button onClick={() => { stop(); onClose(); }} aria-label="Close camera" style={iconBtn}>✕</button>
        <div style={{ flex: 1, fontWeight: 800, fontSize: 15 }}>{label}</div>
        {!shot && <button onClick={() => setMode(mode === 'user' ? 'environment' : 'user')} aria-label="Switch camera" style={iconBtn}>⟲</button>}
      </div>

      <div style={{ flex: 1, position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
        {shot ? <img src={shot.url} alt={`${label} preview`} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          : (
            <>
              <video ref={video} playsInline muted autoPlay
                style={{ width: '100%', height: '100%', objectFit: 'contain', transform: mode === 'user' ? 'scaleX(-1)' : 'none' }} />
              {guide !== 'none' && ready && (
                <div aria-hidden style={{
                  position: 'absolute', border: '3px dashed rgba(255,255,255,.85)', borderRadius: guide === 'face' ? '50%' : 14,
                  width: guide === 'face' ? '58%' : '86%', aspectRatio: guide === 'face' ? '3 / 4' : '1.586', maxHeight: '80%',
                  boxShadow: '0 0 0 9999px rgba(0,0,0,.35)',
                }} />
              )}
            </>
          )}
        {err && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center', background: '#111' }}>
            <div>
              <div style={{ fontSize: 15, lineHeight: 1.5 }}>{err}</div>
              <button onClick={() => start(mode)} style={{ ...bigBtn, marginTop: 16 }}>Try again</button>
            </div>
          </div>
        )}
      </div>

      <div style={{ padding: '14px 16px calc(14px + env(safe-area-inset-bottom))', background: 'rgba(0,0,0,.7)', display: 'flex', gap: 12, justifyContent: 'center', alignItems: 'center' }}>
        {shot ? (
          <>
            <button onClick={retake} style={{ ...bigBtn, background: '#333' }}>Retake</button>
            <button onClick={use} style={{ ...bigBtn, background: '#4CAF50' }}>Use photo</button>
          </>
        ) : (
          <>
            <div style={{ flex: 1, fontSize: 12, color: '#bbb' }}>
              {guide === 'card' ? 'Fit the card inside the box. All text must be readable.' : guide === 'face' ? 'Face in the oval, good light, no cap or glasses.' : 'Hold steady.'}
            </div>
            <button onClick={capture} disabled={!ready} aria-label="Take photo" style={{
              width: 72, height: 72, borderRadius: '50%', border: '5px solid #fff', background: ready ? '#F59E0B' : '#555', cursor: 'pointer',
            }} />
            <div style={{ flex: 1 }} />
          </>
        )}
      </div>
    </div>
  );
}

const iconBtn: React.CSSProperties = { width: 44, height: 44, borderRadius: 12, border: 'none', background: 'rgba(255,255,255,.15)', color: '#fff', fontSize: 20, cursor: 'pointer' };
const bigBtn: React.CSSProperties = { minWidth: 130, height: 50, borderRadius: 14, border: 'none', color: '#fff', fontWeight: 800, fontSize: 16, cursor: 'pointer', background: '#4CAF50' };
