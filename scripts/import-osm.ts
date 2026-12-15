// Laddar ner BBBikes färdiga OpenStreetMap-utdrag för Stockholm, plockar ut
// toaletterna och skriver dem som små filer i public/data. Körs med: npm run data
// Nedladdningen (drygt 100 MB) sparas i datorns temp-mapp och återanvänds i sex dagar.
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import { fromOsm, type OsmElement } from '../src/data/osm.ts';
import { tileKey } from '../src/data/tiles.ts';
import type { Place } from '../src/domain/types.ts';

// Byt stad genom att sätta CITY till ett annat namn på https://download.bbbike.org/osm/bbbike/
const CITY = process.env.CITY ?? 'Stockholm';
const SOURCE = process.env.OSM_URL ?? `https://download.bbbike.org/osm/bbbike/${CITY}/${CITY}.osm.gz`;
const OUT = process.env.OUT_DIR ?? 'public/data';
const FILE = join(process.env.CACHE_DIR ?? tmpdir(), `projectx-${CITY}.osm.gz`);
const MAX_AGE = 6 * 86_400_000;

async function download() {
  const old = await stat(FILE).catch(() => null);
  if (old && Date.now() - old.mtimeMs < MAX_AGE) return console.log('Använder filen som redan är nedladdad.');

  console.log(`Laddar ner ${SOURCE}`);
  // identity: vi vill ha filen som den är, inte uppackad av fetch.
  const res = await fetch(SOURCE, { headers: { 'User-Agent': 'projectx-import/0.1', 'Accept-Encoding': 'identity' } });
  if (!res.ok || !res.body) throw new Error(`Nedladdningen misslyckades: HTTP ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  let got = 0;
  let shown = 0;
  const progress = new Transform({
    transform(chunk: Buffer, _enc, done) {
      got += chunk.length;
      if (got - shown > 10_000_000) {
        shown = got;
        console.log(`  ${Math.round(got / 1e6)}${total ? ` av ${Math.round(total / 1e6)}` : ''} MB`);
      }
      done(null, chunk);
    },
  });
  await pipeline(Readable.fromWeb(res.body as import('node:stream/web').ReadableStream), progress, createWriteStream(`${FILE}.part`));
  if (total && got !== total) throw new Error('Nedladdningen avbröts i förtid. Försök igen.');
  await rename(`${FILE}.part`, FILE);
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s: string) =>
  s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(+dec) : entities[name] ?? all);
const attr = (line: string, name: string) => {
  const m = new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`).exec(line);
  return m ? decode(m[1] ?? m[2]) : undefined;
};

/** Läser filen rad för rad. Returnera false från onLine för att sluta i förtid. */
async function eachLine(onLine: (line: string) => boolean | void) {
  const raw = createReadStream(FILE);
  const unzip = createGunzip();
  const failed = new Promise<never>((_, reject) => { raw.once('error', reject); unzip.once('error', reject); });
  raw.pipe(unzip);
  const lines = createInterface({ input: unzip, crlfDelay: Infinity });
  const read = (async () => { for await (const line of lines) if (onLine(line.trimStart()) === false) break; })();
  try { await Promise.race([read, failed]); } finally { lines.close(); raw.destroy(); unzip.destroy(); }
}

async function extract(): Promise<OsmElement[]> {
  const found: OsmElement[] = [];
  const areas: { el: OsmElement; refs: string[] }[] = []; // byggnader: läget räknas ut från hörnen
  let el: OsmElement | null = null;
  let refs: string[] = [];
  let elements = 0;

  const finish = () => {
    if (el?.tags && (el.tags.amenity === 'toilets' || el.tags.toilets === 'yes')) {
      if (el.type === 'node') found.push(el);
      else if (el.type === 'way') areas.push({ el, refs });
      // Relationer (enstaka stora komplex) hoppas över, de saknar ett eget läge.
    }
    el = null;
  };

  console.log('Letar toaletter i filen, det kan ta någon minut ...');
  await eachLine((line) => {
    const start = /^<(node|way|relation)\s/.exec(line);
    if (start) {
      elements++;
      if (line.endsWith('/>')) return; // saknar taggar
      const type = start[1] as OsmElement['type'];
      el = { type, id: Number(attr(line, 'id')) };
      if (type === 'node') { el.lat = Number(attr(line, 'lat')); el.lon = Number(attr(line, 'lon')); }
      refs = [];
    } else if (el && line.startsWith('<tag')) {
      (el.tags ??= {})[attr(line, 'k') ?? ''] = attr(line, 'v') ?? '';
    } else if (el?.type === 'way' && line.startsWith('<nd')) refs.push(attr(line, 'ref') ?? '');
    else if (/^<\/(node|way|relation)>/.test(line)) finish();
  });
  if (!elements) throw new Error('Filen gick inte att tolka.');

  const wanted = new Set(areas.flatMap((a) => a.refs));
  const points = new Map<string, [number, number]>();
  if (wanted.size) await eachLine((line) => {
    if (line.startsWith('<way')) return false; // alla punkter ligger före byggnaderna
    if (!line.startsWith('<node')) return;
    const id = /\sid=["'](\d+)/.exec(line)?.[1];
    if (id && wanted.has(id)) points.set(id, [Number(attr(line, 'lat')), Number(attr(line, 'lon'))]);
    return points.size < wanted.size;
  });
  for (const a of areas) {
    const corners = [...new Set(a.refs)].map((id) => points.get(id)).filter((p) => p !== undefined);
    if (!corners.length) continue;
    const mean = (i: 0 | 1) => corners.reduce((sum, c) => sum + c[i], 0) / corners.length;
    found.push({ ...a.el, center: { lat: mean(0), lon: mean(1) } });
  }
  return found;
}

async function main() {
  await download();
  const elements = await extract().catch(async (e) => { await rm(FILE, { force: true }); throw e; });
  const places = elements.map(fromOsm).filter((p): p is Place => p !== null);
  if (!places.length) throw new Error('Inga toaletter hittades i filen. Den gamla datan är orörd.');

  const tiles = new Map<string, Place[]>();
  for (const p of places) {
    const key = tileKey(p);
    tiles.set(key, [...(tiles.get(key) ?? []), p]);
  }
  const tmp = `${OUT}.tmp`;
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });
  for (const [key, list] of tiles) await writeFile(`${tmp}/${key}.json`, JSON.stringify(list));
  await writeFile(`${tmp}/index.json`, JSON.stringify({ updated: new Date().toISOString(), count: places.length, tiles: [...tiles.keys()] }));
  await rm(OUT, { recursive: true, force: true });
  await rename(tmp, OUT);
  console.log(`Klart: ${places.length} ställen i ${tiles.size} rutor.`);
}

main().catch((e: Error) => {
  console.error(`\n${e.message}${e.cause ? ` (${e.cause})` : ''}`);
  process.exitCode = 1;
});
