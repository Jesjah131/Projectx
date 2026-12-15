import { distanceM } from './geo.ts';
import type { LatLng } from './types.ts';

/** En sväng. atM = hur långt in på vägen den kommer. */
export interface RouteStep { atM: number; text: string }
export interface Route { points: LatLng[]; lengthM: number; durationS: number; steps: RouteStep[] }

export interface Progress {
  remainingM: number;
  minutes: number;
  /** Hur långt från den ritade vägen man är. */
  offM: number;
  next: RouteStep | null;
  nextInM: number;
  arrived: boolean;
  /** Fågelvägen till själva stället. Vägen kan ta slut en bit ifrån. */
  toPlaceM: number;
}

/** Reglerna för vägvisningen. Ändra här, inte i gränssnittet. */
export const routeRules = { arrivedM: 25, endM: 10, offRouteM: 40, movedM: 30, minPauseMs: 15_000 };

/** Var på vägen man är, räknat från närmaste punkt på linjen. */
export function progress(route: Route, at: LatLng, place: LatLng): Progress {
  const kx = 111_195 * Math.cos((at.lat * Math.PI) / 180);
  const ky = 111_195;
  let along = 0;
  let offM = Infinity;
  let walked = 0;
  for (let i = 1; i < route.points.length; i++) {
    const a = route.points[i - 1];
    const b = route.points[i];
    const ax = (a.lng - at.lng) * kx, ay = (a.lat - at.lat) * ky;
    const dx = (b.lng - a.lng) * kx, dy = (b.lat - a.lat) * ky;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2)) : 0;
    const d = Math.hypot(ax + t * dx, ay + t * dy);
    const part = distanceM(a, b);
    if (d < offM) { offM = d; along = walked + t * part; }
    walked += part;
  }
  const remainingM = Math.max(0, route.lengthM - along);
  const next = route.steps.find((s) => s.atM > along + 5) ?? null;
  const toPlaceM = distanceM(at, place);
  return {
    remainingM, offM, next, toPlaceM,
    minutes: Math.max(1, Math.round((route.durationS * (route.lengthM ? remainingM / route.lengthM : 0)) / 60)),
    nextInM: next ? next.atM - along : 0,
    arrived: toPlaceM <= routeRules.arrivedM || (remainingM <= routeRules.endM && offM <= routeRules.arrivedM),
  };
}

/** Ny väg bara när man verkligen gått fel: GPS hoppar, och vägtjänsten ska inte överösas. */
export const shouldReroute = (offM: number, accuracyM: number, movedM: number, sinceMs: number) =>
  offM > routeRules.offRouteM + accuracyM && movedM > routeRules.movedM && sinceMs > routeRules.minPauseMs;
