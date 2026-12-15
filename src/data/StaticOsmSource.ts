import type { LatLng, Place } from '../domain/types.ts';
import type { PlaceSource } from './PlaceSource.ts';
import { tilesAround } from './tiles.ts';

/** Läser rutorna som scripts/import-osm.ts har skapat. */
export class StaticOsmSource implements PlaceSource {
  private base: string;
  private index?: Promise<Set<string>>;
  private tiles = new Map<string, Promise<Place[]>>();

  constructor(base: string) { this.base = base; }

  private async json<T>(path: string): Promise<T> {
    const res = await fetch(`${this.base}data/${path}`);
    if (!res.ok) throw new Error(`Kunde inte läsa ${path} (${res.status})`);
    return res.json() as Promise<T>;
  }

  /** Misslyckade hämtningar sparas inte, så att man kan försöka igen. */
  private loadIndex() {
    this.index ??= this.json<{ tiles: string[] }>('index.json')
      .then((i) => new Set(i.tiles))
      .catch((e) => { this.index = undefined; throw e; });
    return this.index;
  }

  private loadTile(key: string) {
    let tile = this.tiles.get(key);
    if (!tile) {
      tile = this.json<Place[]>(`${key}.json`).catch((e) => { this.tiles.delete(key); throw e; });
      this.tiles.set(key, tile);
    }
    return tile;
  }

  async around(center: LatLng, radiusM: number) {
    const index = await this.loadIndex();
    return (await Promise.all(tilesAround(center, radiusM).filter((k) => index.has(k)).map((k) => this.loadTile(k)))).flat();
  }
}
