import { describe, expect, it } from 'vitest';
import { fromOsm } from '../src/data/osm.ts';
import { tileKey, tilesAround } from '../src/data/tiles.ts';
import { distanceM } from '../src/domain/geo.ts';
import { badge, matches, nearest, shortRestriction } from '../src/domain/places.ts';
import { cleanComment, commentProblem, sortComments, type Comment } from '../src/domain/comments.ts';
import { addVote, summarize } from '../src/domain/status.ts';
import type { Place, Vote } from '../src/domain/types.ts';

const here = { lat: 59.33, lng: 18.06 };
const place = (o: Partial<Place> = {}): Place => ({
  id: 'a', source: 'osm', name: 'A', kind: 'toilet', ...here, pee: true, poo: true,
  access: 'open', fee: false, wheelchair: null, changingTable: null, ...o,
});
const now = new Date('2026-06-15T12:00:00').getTime();
const DAY = 86_400_000;
const vote = (o: Partial<Vote> = {}): Vote => ({ placeId: 'a', value: 1, voter: 'v1', at: now, ...o });

describe('filter', () => {
  it('Sitta döljer pissoarer och utomhus', () => {
    expect(matches(place({ kind: 'urinal' }), ['seated'])).toBe(false);
    expect(matches(place({ kind: 'outdoor' }), ['seated'])).toBe(false);
    expect(matches(place(), ['seated', 'poo'])).toBe(true);
  });
  it('okänt pris räknas inte som gratis, och inte gästtoaletter heller', () => {
    expect(matches(place({ fee: null }), ['free'])).toBe(false);
    expect(matches(place({ access: 'customers' }), ['free'])).toBe(false);
  });
});

it('kort krav till den lilla panelen', () => {
  expect(shortRestriction(place())).toBeNull();
  expect(shortRestriction(place({ access: 'code', fee: true, price: '10 kr' }))).toBe('Kod krävs, Kostar 10 kr');
});

describe('närmast', () => {
  it('väljer öppet före närmare gästtoalett, men gäst om inget annat finns', () => {
    const guest = place({ id: 'g', access: 'customers' });
    const open = place({ id: 'o', lat: 59.335 });
    expect(nearest([guest, open], here)?.id).toBe('o');
    expect(nearest([guest], here)?.id).toBe('g');
    expect(nearest([open], here, 100)).toBeNull();
  });
  it('räknar avstånd rätt', () => expect(distanceM(here, { lat: 59.34, lng: 18.06 })).toBeCloseTo(1112, -1));
});

describe('status', () => {
  it('visar senaste bekräftelsen', () => {
    expect(summarize([], now).level).toBe('unknown');
    expect(summarize([vote({ at: now - 3 * DAY })], now).text).toBe('Funkar. Bekräftat för 3 dagar sedan.');
    expect(summarize([vote({ at: now - 90 * DAY })], now).level).toBe('unknown');
  });
  it('en person kan inte dölja ett ställe, men tre olika kan', () => {
    const bad = (voter: string, d: number) => vote({ value: -1, reason: 'locked', voter, at: now - d * DAY });
    expect(summarize([bad('x', 1), bad('x', 2), bad('x', 3)], now).hidden).toBe(false);
    expect(summarize([bad('x', 1), bad('y', 2), bad('z', 3)], now).hidden).toBe(true);
    expect(summarize([bad('x', 1), bad('y', 2), bad('z', 3), vote()], now).hidden).toBe(false);
  });
  it('en röst per telefon och dag', () => {
    const v = addVote([vote()], vote({ value: -1, at: now + 1000 }));
    expect(v).toHaveLength(1);
    expect(addVote(v, vote({ at: now + DAY }))).toHaveLength(2);
  });
});

describe('kommentarer', () => {
  it('mest gillade först, sedan nyast', () => {
    const c = (id: string, likes: number, at: number, dislikes = 0): Comment => ({ id, likes, dislikes, at, text: id, myVote: 0, mine: false });
    expect(sortComments([c('ogillad', 0, 9, 2), c('gammal', 0, 1), c('ny', 0, 2), c('gillad', 3, 0)]).map((x) => x.id)).toEqual(['gillad', 'ny', 'gammal', 'ogillad']);
  });
  it('städar och stoppar länkar och för lång text', () => {
    expect(cleanComment('  en\n\n rad ')).toBe('en rad');
    expect(commentProblem('Koden är 1234')).toBeNull();
    expect(commentProblem('se www.spam.se')).toMatch(/Länkar/);
    expect(commentProblem('x'.repeat(201))).toMatch(/200/);
  });
});

describe('OpenStreetMap', () => {
  const el = (tags: Record<string, string>) => ({ type: 'node' as const, id: 1, lat: 59.3, lon: 18, tags });
  it('översätter taggar', () => {
    const p = fromOsm(el({ amenity: 'toilets', access: 'yes', fee: 'yes', charge: '10 SEK', wheelchair: 'yes' }))!;
    expect(p).toMatchObject({ access: 'open', fee: true, price: '10 kr', wheelchair: true });
    expect(badge(p)).toBe('10 kr');
  });
  it('hoppar över privata och gissar inte', () => {
    expect(fromOsm(el({ amenity: 'toilets', access: 'private' }))).toBeNull();
    expect(fromOsm(el({ amenity: 'cafe' }))).toBeNull();
    expect(fromOsm(el({ amenity: 'museum', toilets: 'yes', fee: 'yes', access: 'yes' }))).toMatchObject({ fee: null, access: 'unknown' });
  });
  it('känner igen pissoar', () =>
    expect(fromOsm(el({ amenity: 'toilets', 'toilets:position': 'urinal' }))).toMatchObject({ kind: 'urinal', poo: false }));
  it('hittar rutor på båda sidor om en gräns', () => {
    expect(tilesAround({ lat: 59.25, lng: 18.1 }, 1000)).toHaveLength(2);
    expect(tilesAround(here, 100)).toEqual([tileKey(here)]);
  });
});
