import type { LatLng, Place, Vote } from '../domain/types.ts';

/** Läser ställen. Nya källor (kommunens öppna data, Supabase) implementerar samma gränssnitt. */
export interface PlaceSource {
  around(center: LatLng, radiusM: number): Promise<Place[]>;
}

/** Sparar det användarna bidrar med. Byts från telefonen till Supabase utan att gränssnittet ändras. */
export interface ContributionStore extends PlaceSource {
  addPlace(place: Omit<Place, 'id' | 'source'>): Promise<Place>;
  votes(placeIds: string[]): Promise<Vote[]>;
  vote(vote: Omit<Vote, 'voter' | 'at'>): Promise<void>;
}
