import type { StyleSpecification } from 'maplibre-gl';

// Kartans färger. Utgår från OpenFreeMaps stil "liberty", men ljusare och lugnare så att nålarna syns.
const land = '#f5f3ee', road = '#ffffff', edge = '#d8dce2', main = '#fde293', mainEdge = '#ecc256';
const park = '#c5e8c9', water = '#9fd6f0', building = '#e6e7ea';

/** 3D-hus, pilar och vägskyltar hjälper bilister, inte den som letar toalett till fots. */
const hidden = /^(building-3d|natural_earth|road_one_way|highway-shield|road_shield)/;
const bigRoad = /motorway|trunk|primary|secondary|_link/;

function color(id: string): string | null {
  if (id === 'background') return land;
  if (id === 'building') return building;
  if (id === 'landuse_residential') return land;
  if (id === 'landuse_hospital') return '#fce4e4';
  if (id === 'landuse_school') return '#f1eee0';
  if (/^(park$|landcover_(wood|grass)|landuse_(pitch|track|cemetery))/.test(id)) return park;
  if (/^(water$|waterway_(tunnel|river|other))/.test(id)) return water;
  if (/^(road|bridge|tunnel)_/.test(id) && !/rail|pattern/.test(id)) {
    if (id.includes('casing')) return bigRoad.test(id) ? mainEdge : edge;
    return bigRoad.test(id) ? main : road;
  }
  return null;
}

/** Färgar om stilen innan den ritas. Okända lager lämnas som de är, så att en ändrad stil inte ger en tom karta. */
export function recolor(style: StyleSpecification): StyleSpecification {
  const layers = style.layers.filter((l) => !hidden.test(l.id)).map((l) => {
    const c = color(l.id);
    // Husen har annars en övre zoomgräns, eftersom 3D-husen tar över.
    if (l.type === 'fill' && l.id === 'building') return { ...l, maxzoom: 24, paint: { ...l.paint, 'fill-color': building, 'fill-outline-color': '#d5d7dc' } };
    if (c && l.type === 'background') return { ...l, paint: { ...l.paint, 'background-color': c } };
    if (c && l.type === 'fill') return { ...l, paint: { ...l.paint, 'fill-color': c } };
    if (c && l.type === 'line') return { ...l, paint: { ...l.paint, 'line-color': c, ...(l.id.startsWith('tunnel_') ? { 'line-opacity': 0.35 } : {}) } };
    // Svenska namn i stället för engelska.
    if (l.type === 'symbol' && l.layout) return { ...l, layout: JSON.parse(JSON.stringify(l.layout).replaceAll('"name_en"', '"name:sv"')) as typeof l.layout };
    return l;
  });
  return { ...style, layers };
}
