import { useCallback, useEffect, useMemo, useState } from 'react';
import { app } from '../config/app.ts';
import { contributions } from '../data/index.ts';
import { distanceM } from '../domain/geo.ts';
import { matches, nearest } from '../domain/places.ts';
import type { Filter, LatLng } from '../domain/types.ts';
import { usePlaces, type PlaceWithStatus } from '../hooks/usePlaces.ts';
import { useRoute } from '../hooks/useRoute.ts';
import { clearVisit, getLocation, pendingVisit, rememberVisit, type LocationError } from '../platform/index.ts';
import { AddPin, AddPlace, AddressSearch } from './AddPlace.tsx';
import { AskBar } from './AskBar.tsx';
import { Icon } from './icons.tsx';
import { MapView } from './MapView.tsx';
import { PlaceCard } from './PlaceCard.tsx';
import { RouteCard } from './RouteCard.tsx';

const filterLabels: [Filter, string][] = [['pee', 'Kiss'], ['poo', 'Bajs'], ['seated', 'Sitta'], ['free', 'Gratis'], ['wheelchair', 'Rullstol']];
const MAX_PINS = 150;

export function App() {
  const [me, setMe] = useState<LatLng | null>(null);
  const [locationError, setLocationError] = useState<LocationError | null>(null);
  const [focus, setFocus] = useState<LatLng[]>([app.fallbackCenter]);
  const [view, setView] = useState<LatLng>(app.fallbackCenter);
  const [filters, setFilters] = useState<Filter[]>([]);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [adding, setAdding] = useState(false);
  const [ask, setAsk] = useState<{ id: string; name: string } | null>(() => pendingVisit());
  const [target, setTarget] = useState<PlaceWithStatus | null>(null);
  const [follow, setFollow] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);
  const nav = useRoute(target);
  const { places, error, offline, loading, reload } = usePlaces(view, app.searchRadiusM);

  const locate = useCallback(() => getLocation().then(
    (p) => { setMe(p); setFocus([p]); setView(p); setLocationError(null); return p; },
    (e: LocationError) => { setLocationError(e); return null; },
  ), []);
  useEffect(() => { void locate(); }, [locate]);

  // Fråga när man kommer tillbaka till appen, inte med en notis.
  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible') setAsk((a) => a ?? pendingVisit()); };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return places
      .filter((p) => matches(p, filters) && (!q || p.name.toLowerCase().includes(q)))
      .map((p) => ({ p, d: distanceM(view, p) }))
      .filter((x) => x.d <= app.searchRadiusM)
      .sort((a, b) => a.d - b.d).slice(0, MAX_PINS).map((x) => x.p);
  }, [places, filters, query, view]);

  // Under vägvisning visas bara målet, och kartflyttar hämtar inga nya ställen.
  const pins = useMemo(() => (target ? [target] : shown), [target, shown]);

  const near = useMemo(() => nearest(shown, me ?? view, app.searchRadiusM), [shown, me, view]);
  const selected = shown.find((p) => p.id === selectedId) ?? near;

  const go = async () => {
    const from = await locate();
    const best = nearest(places.filter((p) => matches(p, filters)), from ?? view, app.searchRadiusM);
    if (best) setFocus([from ?? view, best]);
    setQuery('');
    setSelectedId(from ? null : best?.id ?? null); // null = följ närmaste, även när ny data laddas
  };
  const select = (id: string) => {
    const p = shown.find((x) => x.id === id);
    setSelectedId(id);
    if (p) setFocus([p]); // ett högt kort ska inte täcka nålen man just valt
  };
  const startRoute = (p: PlaceWithStatus) => { rememberVisit(p); setFollow(true); setTarget(p); };
  const endRoute = () => {
    if (!target) return;
    const at = nav.position ?? me;
    if (at) setMe(at);
    setSelectedId(target.id); setTarget(null);
    setView(at ?? target); setFocus([at ?? target]);
  };
  const addAt = (p: LatLng) => { setView(p); setFocus([p]); setAdding(true); };
  const toggle = (f: Filter) => { setSelectedId(null); setFilters((fs) => (fs.includes(f) ? fs.filter((x) => x !== f) : [...fs, f])); };
  const closeAsk = useCallback(() => { clearVisit(); setAsk(null); }, []);

  return (
    <main className={adding ? 'adding' : ''}>
      <MapView focus={focus} me={nav.position ?? me} places={pins} selectedId={adding ? null : (target ?? selected)?.id ?? null}
        onSelect={(id) => { if (!adding && !target) select(id); }} onMove={(c) => { if (!target) setView(c); }} onLongPress={(p) => { if (!target) addAt(p); }} placing={adding}
        route={nav.route?.points ?? null} follow={target && follow ? nav.position : null} onDrag={() => { setFollow(false); setExpanded(false); }} />

      {adding ? <>
        <AddPin />
        <AddressSearch near={view} onPick={(p) => { setView(p); setFocus([p]); }} />
        <div className="bottom">
          <AddPlace at={view} onCancel={() => setAdding(false)} onSave={async (draft, comment) => {
            const p = await contributions.addPlace(draft);
            // Stället är redan sparat: ett nytt försök skulle ge en dubblett.
            if (comment) await contributions.addComment(p.id, comment).catch(() => setToast('Stället är sparat, men inte kommentaren. Skriv den igen på kortet.'));
            setFilters([]); setQuery(''); setSelectedId(p.id); setFocus([p]); setAdding(false); reload();
          }} />
        </div>
      </> : target ? <div className="bottom">
        {!follow && <div className="row actions"><span /><button className="round" aria-label="Följ min plats" onClick={() => setFollow(true)}><Icon name="locate" /></button></div>}
        <RouteCard place={target} progress={nav.progress} locationError={nav.locationError} failed={nav.failed} onRetry={nav.retry} onClose={endRoute} />
      </div> : <>
        <header>
          <div className="search"><Icon name="search" />
            <input type="search" aria-label="Sök ställe i närheten" placeholder="Sök ställe i närheten" value={query} onChange={(e) => { setQuery(e.target.value); setSelectedId(null); }} />
          </div>
          <div className="filters" role="group" aria-label="Filter">
            {filterLabels.map(([f, label]) => <button key={f} aria-pressed={filters.includes(f)} onClick={() => toggle(f)}>{label}</button>)}
          </div>
          {locationError && !me && <p className="notice" role="status">
            {locationError === 'denied' ? 'Appen får inte se din plats.' : 'Vi hittar inte din plats just nu.'} Dra i kartan, så letar vi där i stället.
          </p>}
          {offline && <p className="notice" role="status">Andras ställen och tummar gick inte att hämta just nu.</p>}
        </header>

        <div className="bottom">
          {toast && <p className="toast" role="status">{toast}</p>}
          {ask && <AskBar key={ask.id} name={ask.name} onClose={closeAsk}
            onVote={async (value, reason) => { await contributions.vote({ placeId: ask.id, value, reason }); clearVisit(); reload(); }} />}
          <div className="row actions">
            <button className="go" onClick={() => void go()}><Icon name="drop" size={24} flip />{app.goLabel}</button>
            <span className="side">
              <button className="round" aria-label="Visa min plats" onClick={() => void locate()}><Icon name="locate" /></button>
              <button className="addbtn" onClick={() => addAt(view)}><Icon name="plus" />Lägg till toalett</button>
            </span>
          </div>
          {selected ? <PlaceCard key={selected.id} place={selected} expanded={expanded} onExpand={setExpanded} onOpen={() => setSelectedId(selected.id)} from={me} onRoute={() => startRoute(selected)} onRate={() => setAsk({ id: selected.id, name: selected.name })} />
            : loading ? <section className="card"><p role="status">Letar ställen …</p></section>
            : error ? <section className="card"><h1>Kartans ställen gick inte att hämta</h1><p className="muted">Kontrollera uppkopplingen och försök igen.</p><button className="primary" onClick={reload}>Försök igen</button></section>
            : <section className="card"><h1>Inget ställe här</h1>
                <p className="muted">{filters.length || query ? 'Ta bort ett filter eller sök på något annat. Saknas stället kan du lägga till det.' : 'Vi känner inte till något inom 3 km. Vet du ett? Lägg till det, så hjälper du nästa person.'}</p>
                {(filters.length > 0 || query) && <button className="primary" onClick={() => { setFilters([]); setQuery(''); }}>Visa alla ställen</button>}
                <button className={filters.length || query ? 'soft' : 'primary'} onClick={() => addAt(view)}>Lägg till ett ställe här</button>
              </section>}
        </div>
      </>}
    </main>
  );
}
