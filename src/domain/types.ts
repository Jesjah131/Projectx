// Domänlagret känner inte till React, kartan, OSM eller lagring.
export interface LatLng { lat: number; lng: number }

export type Kind = 'toilet' | 'urinal' | 'outdoor';
/** 'unknown' är ett eget svar: vi gissar aldrig att något är gratis eller öppet. */
export type Access = 'open' | 'customers' | 'code' | 'unknown';

export interface Place extends LatLng {
  id: string;
  source: 'osm' | 'user';
  name: string;
  kind: Kind;
  pee: boolean;
  poo: boolean;
  access: Access;
  /** null = okänt */
  fee: boolean | null;
  price?: string;
  wheelchair: boolean | null;
  changingTable: boolean | null;
  openingHours?: string;
}

export type Reason = 'locked' | 'closed' | 'dirty' | 'gone';
export interface Vote {
  placeId: string;
  value: 1 | -1;
  reason?: Reason;
  /** Anonymt id per telefon, så att en person inte kan rösta ner ett ställe själv. */
  voter: string;
  /** Millisekunder sedan 1970. */
  at: number;
}

export type Filter = 'pee' | 'poo' | 'seated' | 'free' | 'wheelchair';
