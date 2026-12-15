// Allt som telefonen gör. Vid paketering med Capacitor byts bara den här filen.
import { app } from '../config/app.ts';
import type { LatLng, Place } from '../domain/types.ts';

export type LocationError = 'denied' | 'unavailable';

export function getLocation(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject('unavailable' satisfies LocationError);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => reject((e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable') satisfies LocationError),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  });
}

/** Följer platsen tills man anropar funktionen som kommer tillbaka. */
export function watchLocation(onMove: (p: LatLng & { accuracyM: number }) => void, onError: (e: LocationError) => void): () => void {
  if (!navigator.geolocation) { onError('unavailable'); return () => {}; }
  const id = navigator.geolocation.watchPosition(
    (p) => onMove({ lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: p.coords.accuracy }),
    (e) => onError(e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable'),
    { enableHighAccuracy: true, timeout: 15_000, maximumAge: 5_000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}

export const directionsUrl = (p: LatLng) =>
  `https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${p.lat},${p.lng}`;

// Det senaste stället man bad om vägen till, så att vi kan fråga en gång efteråt.
const KEY = `${app.storagePrefix}:visit`;
const MIN_WAIT = 5 * 60_000;
const MAX_WAIT = 2 * 86_400_000;
export interface Visit { id: string; name: string; at: number }

export function rememberVisit(p: Place) {
  try { localStorage.setItem(KEY, JSON.stringify({ id: p.id, name: p.name, at: Date.now() } satisfies Visit)); } catch { /* frågan är frivillig */ }
}
export function pendingVisit(now = Date.now()): Visit | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Visit | null;
    return v && now - v.at >= MIN_WAIT && now - v.at <= MAX_WAIT ? v : null;
  } catch { return null; }
}
export function clearVisit() { try { localStorage.removeItem(KEY); } catch { /* inget att rensa */ } }
