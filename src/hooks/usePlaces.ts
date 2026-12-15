import { useCallback, useEffect, useMemo, useState } from 'react';
import { contributions, openData } from '../data/index.ts';
import { summarize, type Status } from '../domain/status.ts';
import { distanceM } from '../domain/geo.ts';
import type { LatLng, Place, Vote } from '../domain/types.ts';

/** "Inte bekräftat än" vore fel när vi bara inte fick svar. */
const unknown: Status = { level: 'unknown', text: 'Bekräftelser gick inte att hämta.', hidden: false, up: 0, down: 0 };

export interface PlaceWithStatus extends Place { status: Status }

/** Kopplar ihop öppna data, användarnas ställen och rösterna till en lista som gränssnittet visar. */
export function usePlaces(center: LatLng, radiusM: number) {
  const [raw, setRaw] = useState<Place[]>([]);
  const [votes, setVotes] = useState<Vote[] | null>([]);
  const [error, setError] = useState(false);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let current = true;
    setLoading(true);
    void (async () => {
      // Den ena källan ska synas även om den andra inte går att hämta.
      const [open, own] = await Promise.allSettled([openData.around(center, radiusM), contributions.around(center, radiusM)]);
      const found = [...(open.status === 'fulfilled' ? open.value : []), ...(own.status === 'fulfilled' ? own.value : [])]
        .filter((p) => distanceM(center, p) <= radiusM);
      const result = await contributions.votes(found.map((p) => p.id)).catch(() => null);
      if (!current) return;
      setError(open.status === 'rejected');
      setOffline(own.status === 'rejected' || result === null);
      setRaw(found);
      setVotes(result);
      setLoading(false);
    })();
    return () => { current = false; };
  }, [center, radiusM, version]);

  const places = useMemo<PlaceWithStatus[]>(() => {
    const now = Date.now();
    const by = new Map<string, Vote[]>();
    for (const v of votes ?? []) by.set(v.placeId, [...(by.get(v.placeId) ?? []), v]);
    return raw.map((p) => ({ ...p, status: votes ? summarize(by.get(p.id) ?? [], now) : unknown })).filter((p) => !p.status.hidden);
  }, [raw, votes]);

  return { places, error, offline, loading, reload };
}
