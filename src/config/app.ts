// Allt som skiljer en app från en systerapp ska bo här, inte i komponenterna.
export const app = {
  name: 'projectx',
  goLabel: 'Gotta go!',
  storagePrefix: 'projectx',
  /** Visas när vi inte får användarens position. */
  fallbackCenter: { lat: 59.3326, lng: 18.0649 },
  fallbackName: 'Stockholm',
  mapStyle: 'https://tiles.openfreemap.org/styles/positron',
  /** Hur långt ut vi laddar och letar ställen. */
  searchRadiusM: 3000,
} as const;
