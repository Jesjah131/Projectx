import type { Access, Place } from '../domain/types.ts';

export interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const yesNo = (v?: string) => (v === 'yes' ? true : v === 'no' ? false : null);

/** Översätter OpenStreetMaps taggar till vår modell. Returnerar null för det som inte ska visas. */
export function fromOsm(el: OsmElement): Place | null {
  const t = el.tags ?? {};
  const lat = el.lat ?? el.center?.lat;
  const lng = el.lon ?? el.center?.lon;
  if (lat == null || lng == null) return null;

  const standalone = t.amenity === 'toilets';
  if (!standalone && t.toilets !== 'yes') return null;

  const rawAccess = (standalone ? t.access : undefined) ?? t['toilets:access'];
  if (rawAccess === 'private' || rawAccess === 'no') return null;
  if (t.operational_status === 'closed' || t.disused === 'yes') return null;

  let access: Access = 'unknown';
  if (rawAccess === 'customers') access = 'customers';
  else if (rawAccess && ['yes', 'public', 'permissive'].includes(rawAccess)) access = 'open';

  const position = t['toilets:position'] ?? '';
  const urinalOnly = position === 'urinal';
  // Själva ställets avgift (t.ex. entré till ett museum) säger inget om toaletten.
  const fee = yesNo(standalone ? t.fee : t['toilets:fee']);
  const price = standalone ? t.charge : t['toilets:charge'];
  const own = t.name ?? t.operator;

  return {
    id: `osm-${el.type[0]}${el.id}`,
    source: 'osm',
    name: own ?? (urinalOnly ? 'Pissoar' : 'Offentlig toalett'),
    kind: urinalOnly ? 'urinal' : 'toilet',
    lat: +lat.toFixed(6),
    lng: +lng.toFixed(6),
    pee: true,
    poo: !urinalOnly,
    access,
    fee,
    ...(fee && price ? { price: price.replace(/\s*SEK$/i, ' kr') } : {}),
    wheelchair: yesNo((standalone ? t.wheelchair : undefined) ?? t['toilets:wheelchair']),
    changingTable: yesNo(t.changing_table),
    ...(t.opening_hours ? { openingHours: t.opening_hours } : {}),
  };
}
