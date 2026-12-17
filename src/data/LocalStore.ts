import { sortComments, type Comment } from '../domain/comments.ts';
import { addVote } from '../domain/status.ts';
import type { Place, Vote } from '../domain/types.ts';
import type { ContributionStore } from './PlaceSource.ts';

/** Sparar i den här webbläsaren. Det här delas INTE med andra användare. */
export class LocalStore implements ContributionStore {
  private prefix: string;
  constructor(prefix: string) { this.prefix = prefix; }

  private read<T>(key: string, empty: T): T {
    try {
      const raw = localStorage.getItem(`${this.prefix}:${key}`);
      return raw ? (JSON.parse(raw) as T) : empty;
    } catch { return empty; }
  }
  private write(key: string, value: unknown) {
    localStorage.setItem(`${this.prefix}:${key}`, JSON.stringify(value));
  }
  private voter() {
    let id = this.read('voter', '');
    if (!id) { id = crypto.randomUUID(); this.write('voter', id); }
    return id;
  }

  async around() { return this.read<Place[]>('places', []); }
  async addPlace(p: Omit<Place, 'id' | 'source'>) {
    const place: Place = { ...p, id: `user-${crypto.randomUUID()}`, source: 'user' };
    this.write('places', [...this.read<Place[]>('places', []), place]);
    return place;
  }
  private allVotes() { return this.read<Vote[]>('votes', []); }
  async votes(placeIds: string[]) {
    const ids = new Set(placeIds);
    return this.allVotes().filter((v) => ids.has(v.placeId));
  }
  async vote(v: Omit<Vote, 'voter' | 'at'>) {
    this.write('votes', addVote(this.allVotes(), { ...v, voter: this.voter(), at: Date.now() }));
  }

  // Här finns bara ens egna kommentarer, och egna går inte att rösta på.
  private allComments() { return this.read<Record<string, Comment[]>>('comments', {}); }
  async comments(placeId: string) { return sortComments(this.allComments()[placeId] ?? []); }
  async addComment(placeId: string, text: string) {
    const all = this.allComments();
    const comment: Comment = { id: crypto.randomUUID(), text, likes: 0, dislikes: 0, myVote: 0, mine: true, at: Date.now() };
    this.write('comments', { ...all, [placeId]: [...(all[placeId] ?? []), comment] });
  }
  async voteComment() { /* inget att rösta på */ }
  async deleteComment(placeId: string, id: string) {
    const all = this.allComments();
    this.write('comments', { ...all, [placeId]: (all[placeId] ?? []).filter((c) => c.id !== id) });
  }
}
