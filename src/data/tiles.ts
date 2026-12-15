import type { LatLng } from '../domain/types.ts';

/** Ställena delas upp i rutor så att telefonen bara laddar det som behövs. */
export const TILE = 0.25;

export const tileKey = ({ lat, lng }: LatLng) => `${Math.floor(lat / TILE)}_${Math.floor(lng / TILE)}`;

export function tilesAround(c: LatLng, radiusM: number): string[] {
  const dLat = radiusM / 111_000;
  const dLng = radiusM / (111_000 * Math.cos((c.lat * Math.PI) / 180));
  const keys: string[] = [];
  for (let y = Math.floor((c.lat - dLat) / TILE); y <= Math.floor((c.lat + dLat) / TILE); y++)
    for (let x = Math.floor((c.lng - dLng) / TILE); x <= Math.floor((c.lng + dLng) / TILE); x++) keys.push(`${y}_${x}`);
  return keys;
}
