import { useCallback, useEffect, useMemo, useState } from 'react';
import { routes } from '../data/index.ts';
import { distanceM } from '../domain/geo.ts';
import { progress, shouldReroute, type Route } from '../domain/route.ts';
import type { LatLng } from '../domain/types.ts';
import { watchLocation, type LocationError } from '../platform/index.ts';

/** Följer användaren till målet. Platsen läses bara medan vägen visas och appen är framme. */
export function useRoute(to: LatLng | null) {
  const [position, setPosition] = useState<LatLng | null>(null);
  const [route, setRoute] = useState<Route | null>(null);
  const [locationError, setLocationError] = useState<LocationError | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    setPosition(null); setRoute(null); setLocationError(null); setFailed(false);
    if (!to) return;
    const abort = new AbortController();
    let current: Route | null = null;
    let asked: { from: LatLng; at: number } | null = null;
    let busy = false;

    const fetchRoute = async (from: LatLng) => {
      busy = true;
      asked = { from, at: Date.now() };
      try {
        const found = await routes.walk(from, to, abort.signal);
        if (abort.signal.aborted) return;
        current = found;
        setRoute(found);
      } catch {
        // Har vi redan en väg får den ligga kvar.
        if (!abort.signal.aborted && !current) setFailed(true);
      } finally { busy = false; }
    };

    const start = () => watchLocation((p) => {
      setPosition(p);
      setLocationError(null);
      if (busy) return;
      if (!asked) { void fetchRoute(p); return; }
      if (current && shouldReroute(progress(current, p, to).offM, p.accuracyM, distanceM(asked.from, p), Date.now() - asked.at))
        void fetchRoute(p);
    }, setLocationError);

    let stop: (() => void) | null = document.visibilityState === 'visible' ? start() : null;
    const onVisibility = () => {
      stop?.();
      stop = document.visibilityState === 'visible' ? start() : null;
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { abort.abort(); stop?.(); document.removeEventListener('visibilitychange', onVisibility); };
  }, [to, attempt]);

  const at = useMemo(() => (route && position && to ? progress(route, position, to) : null), [route, position, to]);
  return { position, route, progress: at, locationError, failed, retry };
}
