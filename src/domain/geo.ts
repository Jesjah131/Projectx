import type { LatLng } from './types.ts';

const rad = (d: number) => (d * Math.PI) / 180;

/** Fågelvägen i meter. */
export function distanceM(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/** Ungefärlig gångtid: gator är längre än fågelvägen (x1,3) och man går ca 80 m/min. */
export const walkMinutes = (m: number) => Math.max(1, Math.round((m * 1.3) / 80));

export const formatDistance = (m: number) =>
  m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
