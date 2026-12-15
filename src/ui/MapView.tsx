import { LngLatBounds, type GeoJSONSource, Map as MapLibre, Marker, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useEffect, useRef } from 'react';
import { app } from '../config/app.ts';
import { recolor } from '../config/mapStyle.ts';
import { badge } from '../domain/places.ts';
import type { LatLng, Place } from '../domain/types.ts';
import { paths, PIN } from './icons.tsx';

setWorkerUrl(workerUrl);

interface Props {
  /** En punkt centreras. Två punkter (jag och stället) ryms båda i bild. */
  focus: LatLng[];
  me: LatLng | null;
  places: Place[];
  selectedId: string | null;
  onSelect(id: string): void;
  onMove(center: LatLng): void;
  /** Långtryck (mobil) eller högerklick (dator). */
  onLongPress(at: LatLng): void;
  /** I läget "lägg till" ligger nålen mitt i kartan, annars lämnar vi plats för kortet. */
  placing: boolean;
  /** Vägen som ritas på kartan. */
  route: LatLng[] | null;
  /** Punkten kartan följer under vägvisning. */
  follow: LatLng | null;
  /** Användaren drar själv i kartan. */
  onDrag(): void;
}

const line = (points: LatLng[] | null) => ({
  type: 'Feature' as const, properties: {},
  geometry: { type: 'LineString' as const, coordinates: (points ?? []).map((p) => [p.lng, p.lat]) },
});

const SVG = 'http://www.w3.org/2000/svg';
function pinElement(p: Place, selected: boolean, onClick: () => void) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `pin ${p.kind}${selected ? ' selected' : ''}`;
  const label = badge(p);
  el.setAttribute('aria-label', label ? `${p.name}, ${label}` : p.name);
  el.setAttribute('aria-pressed', String(selected));
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 44 56');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(SVG, 'path');
  shape.setAttribute('d', PIN);
  shape.setAttribute('class', 'shape');
  const glyph = document.createElementNS(SVG, 'path');
  glyph.setAttribute('d', paths[p.kind]);
  glyph.setAttribute('class', 'glyph');
  glyph.setAttribute('transform', 'translate(11 9) scale(.92)');
  svg.append(shape, glyph);
  el.append(svg);
  if (label) {
    const b = document.createElement('span');
    b.textContent = label; // namn och priser kommer utifrån: alltid text, aldrig HTML
    el.append(b);
  }
  el.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
  return el;
}

export function MapView({ focus, me, places, selectedId, onSelect, onMove, onLongPress, placing, route, follow, onDrag }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre | null>(null);
  const latest = useRef({ onSelect, onMove, onLongPress, placing, route, onDrag });
  latest.current = { onSelect, onMove, onLongPress, placing, route, onDrag };
  const following = useRef(false);

  useEffect(() => {
    const m = new MapLibre({ container: box.current!, center: focus[0], zoom: 15, attributionControl: { compact: true } });
    m.setStyle(app.mapStyle, { transformStyle: (_, next) => recolor(next) });
    m.touchZoomRotate.disableRotation();
    m.dragRotate.disable();
    m.on('moveend', () => { const c = m.getCenter(); latest.current.onMove({ lat: c.lat, lng: c.lng }); });
    m.on('dragstart', () => latest.current.onDrag());
    m.on('style.load', () => {
      m.addSource('route', { type: 'geojson', data: line(latest.current.route) });
      const labels = m.getStyle().layers.find((l) => l.type === 'symbol')?.id; // gatunamnen ska synas ovanpå vägen
      const layout = { 'line-cap': 'round', 'line-join': 'round' } as const;
      m.addLayer({ id: 'route-edge', type: 'line', source: 'route', layout, paint: { 'line-color': '#fff', 'line-width': 11 } }, labels);
      m.addLayer({ id: 'route', type: 'line', source: 'route', layout, paint: { 'line-color': '#1463c9', 'line-width': 6 } }, labels);
    });
    const press = (p: LatLng) => { if (!latest.current.placing) latest.current.onLongPress({ lat: p.lat, lng: p.lng }); };
    m.on('contextmenu', (e) => press(e.lngLat));
    // iPhone skickar ingen contextmenu-händelse, så långtryck mäts här.
    let timer = 0;
    let from = { x: 0, y: 0 };
    const stop = () => clearTimeout(timer);
    m.on('touchstart', (e) => {
      stop();
      if (e.points.length !== 1) return;
      from = e.point;
      timer = window.setTimeout(() => press(e.lngLat), 550);
    });
    m.on('touchmove', (e) => { if (Math.hypot(e.point.x - from.x, e.point.y - from.y) > 10) stop(); });
    m.on('touchend', stop);
    m.on('touchcancel', stop);
    map.current = m;
    return () => { stop(); map.current = null; m.remove(); };
    // Kartan skapas en gång; senare flyttar vi den i stället.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !focus[0]) return;
    m.resize(); // kartans höjd ändras när formuläret öppnas och stängs
    if (latest.current.placing) {
      m.easeTo({ center: focus[0], zoom: Math.max(m.getZoom(), 16), duration: 400 });
      return;
    }
    // Lämna plats för sökfältet överst och kortet längst ner.
    if (focus.length === 1) { m.easeTo({ center: focus[0], offset: [0, -110], duration: 500 }); return; }
    const b = new LngLatBounds();
    focus.forEach((p) => b.extend(p));
    const h = m.getContainer().clientHeight;
    m.fitBounds(b, { padding: { top: Math.min(200, h * 0.25), bottom: Math.min(360, h * 0.48), left: 50, right: 50 }, maxZoom: 16.5, duration: 500 });
  }, [focus]);

  // Innan kartstilen laddats finns ingen källa; då ritas vägen i style.load i stället.
  useEffect(() => { map.current?.getSource<GeoJSONSource>('route')?.setData(line(route)); }, [route]);

  useEffect(() => {
    const m = map.current;
    if (!m || !follow) { following.current = false; return; }
    // Zooma in när vi börjar följa, men rör inte användarens egen zoom sedan.
    m.easeTo({ center: follow, offset: [0, -60], duration: 500, ...(following.current ? {} : { zoom: Math.max(m.getZoom(), 16.5) }) });
    following.current = true;
  }, [follow]);

  useEffect(() => {
    if (!map.current) return;
    const markers = places.map((p) => {
      const on = p.id === selectedId;
      const el = pinElement(p, on, () => latest.current.onSelect(p.id));
      if (on) el.style.zIndex = '2';
      return new Marker({ element: el, anchor: 'bottom' }).setLngLat(p).addTo(map.current!);
    });
    return () => markers.forEach((m) => m.remove());
  }, [places, selectedId]);

  useEffect(() => {
    if (!map.current || !me) return;
    const el = document.createElement('div');
    el.className = 'me';
    const m = new Marker({ element: el }).setLngLat(me).addTo(map.current);
    return () => { m.remove(); };
  }, [me]);

  return <div ref={box} className="map" role="region" aria-label="Karta" />;
}
