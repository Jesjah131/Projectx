import { distanceM } from './geo.ts';
import type { Filter, LatLng, Place } from './types.ts';

const tests: Record<Filter, (p: Place) => boolean> = {
  pee: (p) => p.pee,
  poo: (p) => p.poo,
  seated: (p) => p.kind === 'toilet',
  free: (p) => p.fee === false && p.access !== 'customers',
  wheelchair: (p) => p.wheelchair === true,
};

export const matches = (p: Place, filters: Filter[]) => filters.every((f) => tests[f](p));

/** Kort märkning på kartnålen. */
export function badge(p: Place): string | null {
  if (p.access === 'customers') return 'Gäst';
  if (p.fee) return p.price ?? 'Kostar';
  if (p.access === 'code') return 'Kod';
  return null;
}

/** Krav som måste synas innan man går dit. */
export function restriction(p: Place): string | null {
  const parts: string[] = [];
  if (p.access === 'customers') parts.push('Bara för gäster. Du kan behöva handla något.');
  if (p.access === 'code') parts.push('Kod krävs.');
  if (p.fee) parts.push(p.price ? `Kostar ${p.price}.` : 'Kostar pengar.');
  return parts.length ? parts.join(' ') : null;
}

/** Samma krav i ett par ord, till den lilla panelen. */
export function shortRestriction(p: Place): string | null {
  const parts: string[] = [];
  if (p.access === 'customers') parts.push('Bara för gäster');
  if (p.access === 'code') parts.push('Kod krävs');
  if (p.fee) parts.push(p.price ? `Kostar ${p.price}` : 'Kostar pengar');
  return parts.length ? parts.join(', ') : null;
}

/** Närmast först, men ställen med krav på att handla kommer efter alla andra. */
export function nearest<T extends Place>(places: T[], from: LatLng, radiusM = Infinity): T | null {
  let best: T | null = null;
  let bestScore: [number, number] = [2, Infinity];
  for (const p of places) {
    const d = distanceM(from, p);
    if (d > radiusM) continue;
    const score: [number, number] = [p.access === 'customers' ? 1 : 0, d];
    if (score[0] < bestScore[0] || (score[0] === bestScore[0] && score[1] < bestScore[1])) {
      best = p;
      bestScore = score;
    }
  }
  return best;
}
