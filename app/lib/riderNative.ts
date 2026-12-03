'use client';

/**
 * Bites Theory Rider (Android app) helpers.
 *
 * The rider APK (rider-app/) is a Capacitor shell that opens /rider on the
 * live site. Inside it, window.Capacitor is injected with native plugins. In a
 * normal browser none of this exists and every helper here is a no-op, so the
 * /rider web page keeps working exactly as before.
 *
 * Why native GPS: in a browser tab, navigator.geolocation stops the moment
 * the rider locks the phone or opens Google Maps, so the customer's map
 * freezes. The app runs a foreground service (the "Bites Theory Rider · sharing
 * location" notification) that keeps fixes coming with the screen off, and
 * sends the ping through native HTTP because Android throttles WebView
 * requests after ~5 minutes in the background.
 */

/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- untyped native bridge */
type Plugin = Record<string, (...a: any[]) => Promise<any>>;
type BgLocation = { latitude: number; longitude: number; accuracy?: number };
type BgError = { code?: string; message?: string };
type Cap = {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: Record<string, Plugin | undefined>;
};

function cap(): Cap | null {
  if (typeof window === 'undefined') return null;
  const c = (window as unknown as { Capacitor?: Cap }).Capacitor;
  return c?.isNativePlatform?.() ? c : null;
}

function plugin(name: string): Plugin | null {
  return cap()?.Plugins?.[name] ?? null;
}

/** True only inside the Bites Theory Rider Android app. */
export function inRiderApp(): boolean {
  return !!plugin('BackgroundGeolocation');
}

/** Android 13+: without this the "sharing location" notification is hidden. */
export async function askNotificationPermission(): Promise<void> {
  const ln = plugin('LocalNotifications');
  if (!ln) return;
  try {
    const s = await ln.checkPermissions();
    if (s?.display !== 'granted') await ln.requestPermissions();
  } catch { /* older Android: nothing to ask */ }
}

export function openAppSettings(): void {
  plugin('BackgroundGeolocation')?.openSettings().catch(() => { /* ignore */ });
}

export type NativeFix = { lat: number; lng: number; accuracy?: number };

/**
 * Start background GPS. Returns a stop function. onDenied fires when the
 * rider has refused location (show an "Open settings" button).
 */
export async function startNativeGps(
  onFix: (f: NativeFix) => void,
  onDenied: () => void,
): Promise<() => void> {
  const bg = plugin('BackgroundGeolocation');
  if (!bg) return () => {};
  let id: string | null = null;
  let stopped = false;
  try {
    id = await (bg.addWatcher as unknown as (
      o: object, cb: (loc?: BgLocation, err?: BgError) => void,
    ) => Promise<string>)(
      {
        backgroundTitle: 'Bites Theory Rider · sharing location',
        backgroundMessage: 'The customer sees you on the map until the order is delivered.',
        requestPermissions: true,
        stale: false,
        distanceFilter: 15,
      },
      (loc, err) => {
        if (stopped) return;
        if (err) {
          if (err.code === 'NOT_AUTHORIZED') onDenied();
          return;
        }
        if (loc) onFix({ lat: loc.latitude, lng: loc.longitude, accuracy: loc.accuracy });
      },
    );
  } catch {
    onDenied();
  }
  return () => {
    stopped = true;
    if (id) bg.removeWatcher({ id }).catch(() => { /* already gone */ });
    id = null;
  };
}

/**
 * PATCH/POST JSON through native HTTP (not throttled in the background).
 * Falls back to fetch outside the app.
 */
export async function nativeSend(
  url: string, method: 'PATCH' | 'POST', headers: Record<string, string>, body: unknown,
): Promise<void> {
  const http = plugin('CapacitorHttp');
  if (http) {
    const r = await http.request({
      url, method, headers: { 'Content-Type': 'application/json', ...headers }, data: body,
    });
    if (r?.status >= 400) throw new Error(`HTTP ${r.status}`);
    return;
  }
  const r = await fetch(url, {
    method, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
}
