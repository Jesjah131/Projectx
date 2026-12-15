import type { LatLng } from '../domain/types.ts';

export interface Address extends LatLng { label: string }

/**
 * Söker adresser hos OpenStreetMaps Nominatim. Deras regler: bara när användaren själv trycker på sök
 * (aldrig medan man skriver) och högst ett anrop per sekund. Byt tjänst här om appen växer.
 */
let last = 0;
const cache = new Map<string, Address[]>();
export async function searchAddress(text: string, near: LatLng): Promise<Address[]> {
  const q = text.trim();
  if (!q) return [];
  const key = q.toLowerCase();
  const hit = cache.get(key);
  if (hit) return hit;
  const pause = last + 1100 - Date.now();
  last = Math.max(Date.now(), last + 1100);
  if (pause > 0) await new Promise((r) => setTimeout(r, pause));

  const params = new URLSearchParams({
    q, format: 'jsonv2', limit: '5', countrycodes: 'se', 'accept-language': 'sv',
    viewbox: [near.lng - 0.3, near.lat + 0.15, near.lng + 0.3, near.lat - 0.15].join(','), // föredrar träffar i närheten
  });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Adressökningen svarade ${res.status}`);
  const hits = ((await res.json()) as { lat: string; lon: string; display_name: string }[])
    .map((h) => ({ lat: Number(h.lat), lng: Number(h.lon), label: h.display_name.split(', ').slice(0, 4).join(', ') }));
  cache.set(key, hits);
  return hits;
}
