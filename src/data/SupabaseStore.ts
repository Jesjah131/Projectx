import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { sortComments, type Comment, type CommentVote } from '../domain/comments.ts';
import type { LatLng, Place, Vote } from '../domain/types.ts';
import type { ContributionStore } from './PlaceSource.ts';

const COLUMNS = 'id,name,kind,lat,lng,pee,poo,access,fee,price,wheelchair,changing_table,opening_hours';
const FRESH_MS = 60_000;
const SNAP = 0.02; // grader. Små rörelser på kartan ger samma fråga, som då tas från minnet.

interface Row {
  id: string; name: string; kind: Place['kind']; lat: number; lng: number; pee: boolean; poo: boolean;
  access: Place['access']; fee: boolean | null; price: string | null; wheelchair: boolean | null;
  changing_table: boolean | null; opening_hours: string | null;
}

const toPlace = (r: Row): Place => ({
  id: `user-${r.id}`, source: 'user', name: r.name, kind: r.kind, lat: r.lat, lng: r.lng, pee: r.pee, poo: r.poo,
  access: r.access, fee: r.fee, ...(r.price ? { price: r.price } : {}), wheelchair: r.wheelchair,
  changingTable: r.changing_table, ...(r.opening_hours ? { openingHours: r.opening_hours } : {}),
});

/** Delar ställen och tummar mellan alla användare. Reglerna bor i supabase/schema.sql. */
export class SupabaseStore implements ContributionStore {
  private db: SupabaseClient;
  private signingIn?: Promise<void>;
  private areas = new Map<string, { at: number; places: Promise<Place[]> }>();
  private commentCache = new Map<string, { at: number; comments: Promise<Comment[]> }>();
  private voteCache = new Map<string, { at: number; votes: Vote[] }>();

  constructor(url: string, key: string) { this.db = createClient(url, key); }

  /** Ett anonymt konto skapas först när någon bidrar, inte när man bara tittar. */
  private async signIn() {
    this.signingIn ??= (async () => {
      const { data } = await this.db.auth.getSession();
      if (data.session) return;
      const { error } = await this.db.auth.signInAnonymously();
      if (error) throw error;
    })().finally(() => { this.signingIn = undefined; });
    return this.signingIn;
  }

  around(center: LatLng, radiusM: number): Promise<Place[]> {
    const lat = Math.round(center.lat / SNAP) * SNAP;
    const lng = Math.round(center.lng / SNAP) * SNAP;
    const key = `${lat.toFixed(2)},${lng.toFixed(2)},${radiusM}`;
    const hit = this.areas.get(key);
    if (hit && Date.now() - hit.at < FRESH_MS) return hit.places;

    const dLat = radiusM / 111_000 + SNAP / 2;
    const dLng = radiusM / (111_000 * Math.cos((lat * Math.PI) / 180)) + SNAP / 2;
    const places = (async () => {
      const { data, error } = await this.db.from('places').select(COLUMNS)
        .gte('lat', lat - dLat).lte('lat', lat + dLat).gte('lng', lng - dLng).lte('lng', lng + dLng).limit(1000);
      if (error) throw error;
      return (data as Row[]).map(toPlace);
    })();
    this.areas.set(key, { at: Date.now(), places });
    places.catch(() => this.areas.delete(key));
    return places;
  }

  async addPlace(p: Omit<Place, 'id' | 'source'>): Promise<Place> {
    await this.signIn();
    const { data, error } = await this.db.from('places').insert({
      name: p.name, kind: p.kind, lat: p.lat, lng: p.lng, pee: p.pee, poo: p.poo, access: p.access, fee: p.fee,
      price: p.price ?? null, wheelchair: p.wheelchair, changing_table: p.changingTable, opening_hours: p.openingHours ?? null,
    }).select(COLUMNS).single();
    if (error) throw error;
    this.areas.clear();
    return toPlace(data as Row);
  }

  async votes(placeIds: string[]): Promise<Vote[]> {
    const now = Date.now();
    const missing = placeIds.filter((id) => now - (this.voteCache.get(id)?.at ?? 0) > FRESH_MS);
    for (let i = 0; i < missing.length; i += 500) {
      const ids = missing.slice(i, i + 500);
      const { data, error } = await this.db.rpc('get_votes', { p_places: ids });
      if (error) throw error;
      for (const id of ids) this.voteCache.set(id, { at: now, votes: [] });
      for (const v of data as Vote[]) this.voteCache.get(v.placeId)?.votes.push(v);
    }
    return placeIds.flatMap((id) => this.voteCache.get(id)?.votes ?? []);
  }

  async vote(v: Omit<Vote, 'voter' | 'at'>) {
    await this.signIn();
    const { error } = await this.db.rpc('cast_vote', { p_place: v.placeId, p_value: v.value, p_reason: v.reason ?? null });
    if (error) throw error;
    this.voteCache.delete(v.placeId);
  }

  comments(placeId: string): Promise<Comment[]> {
    const hit = this.commentCache.get(placeId);
    if (hit && Date.now() - hit.at < FRESH_MS) return hit.comments;
    const comments = (async () => {
      const { data, error } = await this.db.rpc('get_comments', { p_place: placeId });
      if (error) throw error;
      return sortComments(data as Comment[]);
    })();
    this.commentCache.set(placeId, { at: Date.now(), comments });
    comments.catch(() => this.commentCache.delete(placeId));
    return comments;
  }

  private async changeComment(placeId: string, fn: string, args: Record<string, unknown>) {
    await this.signIn();
    const { error } = await this.db.rpc(fn, args);
    if (error) throw error;
    this.commentCache.delete(placeId);
  }
  addComment(placeId: string, text: string) { return this.changeComment(placeId, 'add_comment', { p_place: placeId, p_text: text }); }
  voteComment(placeId: string, id: string, value: CommentVote) { return this.changeComment(placeId, 'vote_comment', { p_comment: id, p_value: value }); }
  deleteComment(placeId: string, id: string) { return this.changeComment(placeId, 'delete_comment', { p_comment: id }); }
}
