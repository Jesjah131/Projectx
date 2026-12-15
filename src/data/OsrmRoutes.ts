import { distanceM } from '../domain/geo.ts';
import type { Route, RouteStep } from '../domain/route.ts';
import type { LatLng } from '../domain/types.ts';
import type { RouteSource } from './PlaceSource.ts';

interface OsrmStep { name: string; geometry: { coordinates: [number, number][] }; maneuver: { type: string; modifier?: string } }
export interface OsrmAnswer { code: string; routes?: { duration: number; legs: { steps: OsrmStep[] }[] }[] }

const turns: Record<string, string> = {
  'uturn': 'Vänd om', 'sharp right': 'Sväng skarpt höger', 'right': 'Sväng höger', 'slight right': 'Håll höger',
  'straight': 'Fortsätt rakt fram', 'slight left': 'Håll vänster', 'left': 'Sväng vänster', 'sharp left': 'Sväng skarpt vänster',
};

/** null = inget att göra, till exempel när gatan bara byter namn. */
function instruction({ name, maneuver: { type, modifier = 'straight' } }: OsrmStep): string | null {
  if (type === 'depart' || type === 'arrive') return null;
  if (/round|rotary/.test(type)) return type.startsWith('exit') ? null : name ? `Gå via rondellen mot ${name}` : 'Gå via rondellen';
  if (modifier === 'straight' && (type === 'new name' || type === 'continue' || type === 'notification')) return null;
  const turn = turns[modifier] ?? 'Följ linjen';
  return name ? `${turn}, ${name}` : turn;
}

export function fromOsrm(answer: OsrmAnswer): Route {
  const found = answer.routes?.[0];
  if (answer.code !== 'Ok' || !found) throw new Error('Hittade ingen väg');
  const points: LatLng[] = [];
  const steps: RouteStep[] = [];
  let lengthM = 0;
  for (const step of found.legs.flatMap((l) => l.steps)) {
    const text = instruction(step);
    if (text) steps.push({ atM: lengthM, text });
    for (const [lng, lat] of step.geometry.coordinates) {
      const p = { lat, lng };
      const before = points.at(-1);
      if (before) lengthM += distanceM(before, p);
      points.push(p);
    }
  }
  return { points, lengthM, durationS: found.duration, steps };
}

/**
 * Gångvägar från FOSSGIS öppna OSRM-server. Deras regler: högst ett anrop per sekund, ingen tung trafik,
 * och länk till "fix the map" där vägen visas. Servern loggar anropen, alltså start och mål. Byt tjänst här om appen växer.
 */
export class OsrmRoutes implements RouteSource {
  private last = 0;

  async walk(from: LatLng, to: LatLng, signal: AbortSignal): Promise<Route> {
    const pause = this.last + 1100 - Date.now();
    this.last = Math.max(Date.now(), this.last + 1100);
    if (pause > 0) await new Promise((r) => setTimeout(r, pause));
    signal.throwIfAborted();
    const at = (p: LatLng) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`;
    const res = await fetch(
      `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${at(from)};${at(to)}?overview=false&steps=true&geometries=geojson`,
      { signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]) },
    );
    if (!res.ok) throw new Error(`Vägtjänsten svarade ${res.status}`);
    return fromOsrm((await res.json()) as OsrmAnswer);
  }
}
