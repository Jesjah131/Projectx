import { distanceM, formatDistance, walkMinutes } from '../domain/geo.ts';
import { restriction } from '../domain/places.ts';
import type { LatLng } from '../domain/types.ts';
import type { PlaceWithStatus } from '../hooks/usePlaces.ts';
import { directionsUrl, rememberVisit } from '../platform/index.ts';

const kindText = { toilet: 'Toalett', urinal: 'Pissoar, bara stående', outdoor: 'Utomhus' };

export function PlaceCard({ place: p, from, onRate }: { place: PlaceWithStatus; from: LatLng | null; onRate(): void }) {
  const d = from && distanceM(from, p);
  const limit = restriction(p);
  const facts = [
    p.pee && p.poo ? 'Kiss och bajs' : p.poo ? 'Bara bajs' : 'Bara kiss',
    p.access === 'customers' || p.fee ? null : p.fee === false ? 'Gratis' : 'Pris okänt',
    p.wheelchair ? 'Rullstol' : null,
    p.changingTable ? 'Skötbord' : null,
  ].filter(Boolean);

  return (
    <section className="card" aria-label={p.name}>
      <div className="row top">
        <div><h1>{p.name}</h1><p className="muted">{kindText[p.kind]}</p></div>
        {d != null && <div className="far"><strong>ca {walkMinutes(d)} min</strong><p className="muted">{formatDistance(d)}</p></div>}
      </div>
      <p className="facts">{facts.map((f) => <span key={f as string}>{f}</span>)}</p>
      {limit && <p className="notice"><b>{limit}</b></p>}
      {!limit && p.kind !== 'outdoor' && p.access === 'unknown' && <p className="muted">Vi vet inte om den är öppen för alla.</p>}
      {p.kind === 'outdoor' && <p className="notice"><b>Du går på eget ansvar.</b> Tips från en användare. Att kissa ute kan vara förbjudet och ge böter. Följ lagen, lokala regler och markägarens önskemål.</p>}
      {p.openingHours && <p className="muted">Öppettider: {p.openingHours}</p>}
      <p className={`status ${p.status.level}`}>{p.status.text}</p>
      <div className="row">
        <a className="primary" href={directionsUrl(p)} target="_blank" rel="noopener" onClick={() => rememberVisit(p)}>
          {p.kind === 'outdoor' ? 'Jag förstår, visa vägen' : 'Visa vägen'}
        </a>
        <button className="soft" onClick={onRate}>Var det bra?</button>
      </div>
    </section>
  );
}
