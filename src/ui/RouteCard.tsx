import { formatDistance } from '../domain/geo.ts';
import type { Progress } from '../domain/route.ts';
import type { Place } from '../domain/types.ts';
import { directionsUrl, type LocationError } from '../platform/index.ts';

interface Props { place: Place; progress: Progress | null; locationError: LocationError | null; failed: boolean; onRetry(): void; onClose(): void }

export function RouteCard({ place, progress: p, locationError, failed, onRetry, onClose }: Props) {
  const maps = <a className="link" href={directionsUrl(place)} target="_blank" rel="noopener">Öppna i Google Maps</a>;
  const problem = p ? null
    : locationError === 'denied' ? 'Appen får inte se din plats, så vi kan inte visa vägen.'
    : failed ? 'Vägen gick inte att hämta.'
    : locationError ? 'Vi hittar inte din plats just nu.' : null;

  return (
    <section className="card" aria-label={`Vägen till ${place.name}`}>
      {problem ? <>
        <h1>{problem}</h1>
        <div className="row"><button className="primary" onClick={onRetry}>Försök igen</button><button className="soft" onClick={onClose}>Avsluta</button></div>
        {maps}
      </> : !p ? <>
        <p role="status">Letar väg till {place.name} …</p>
        <button className="soft" onClick={onClose}>Avbryt</button>
      </> : p.arrived ? <>
        <h1 role="status">Du är framme!</h1>
        <p className="muted">{place.name}{p.toPlaceM > 25 ? ` ska ligga ungefär ${formatDistance(p.toPlaceM)} härifrån. Titta efter nålen på kartan.` : ''}</p>
        <button className="primary" onClick={onClose}>Klar</button>
      </> : <>
        <div className="row top">
          <div>
            <p className="muted">{p.next ? `Om ${formatDistance(Math.max(10, p.nextInM))}` : place.name}</p>
            <h1 aria-live="polite">{p.next?.text ?? 'Följ linjen fram till målet'}</h1>
          </div>
          <div className="far"><strong>{p.minutes} min</strong><p className="muted">{formatDistance(p.remainingM)}</p></div>
        </div>
        {locationError && <p className="notice" role="status">Vi tappade din plats. Linjen på kartan gäller fortfarande.</p>}
        <div className="row"><button className="soft" onClick={onClose}>Avsluta</button>{maps}</div>
      </>}
      <p className="credit">Väg från <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener">FOSSGIS</a>, © OpenStreetMaps bidragsgivare. <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Rätta kartan</a></p>
    </section>
  );
}
