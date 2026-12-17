# projectx: till Claude

Svensk toalettkarta, mobil först. Skriv gränssnitt, kommentarer och svar på svenska. Läs README.md för kommandon och lager.

## Beslut som gäller
- Kartan är startskärmen. "Gotta go!" visar närmaste ställe med ett tryck och kräver inget konto.
- Utan konto: söka, titta, tumme upp/ner. Lägga till ställe: plus-knappen, långtryck på kartan eller adressökning. Man behöver inte vara på plats. Med konto (senare): stjärnbetyg, rapportera, lägga till. I alfan får alla lägga till.
- Efter "Visa vägen" ställs EN fråga nästa gång appen öppnas. Tumme ner ger en frivillig följdfråga. Inga pushnotiser, ingen plats i bakgrunden.
- Filtret "Sitta" döljer pissoarer och utomhus. Fråga aldrig om kön.
- Krav (kostar, gäst, kod) syns på nålen och i kortet. Gästtoaletter föreslås sist.
- Kommentarer: högst 200 tecken, inga länkar, utan namn. Tumme upp och ner. Den med flest tummar upp syns direkt på kortet. Läs dem bara via `get_comments`.
- Ställen utomhus visas som andra, med texten om eget ansvar.
- Ett ställe döljs när tre olika personer rapporterat att det inte går att använda, efter senaste tumme upp. Regler: `src/domain/status.ts`.
- Gissa aldrig: okänt pris är inte gratis, okänd åtkomst är inte öppen.
- Ton: kort och rak när det är bråttom, lekfull efteråt. Inga skämt om kroppar, sjukdom eller kön.

## Arbetssätt
- Håll lagren isär. Nya datakällor implementerar `PlaceSource` eller `ContributionStore` och kopplas in i `src/data/index.ts`.
- Nya regler hamnar i `src/domain` med test i `tests/`.
- Kör `npm test` och `npm run build` innan något är klart.
- Text utifrån (namn, priser) är alltid text, aldrig HTML.
- Ställena kommer från `npm run data` (BBBikes Stockholmsfil). Använd inte publika Overpass-servrar som backend.
- Lägg aldrig hemliga nycklar i koden: allt i en webbapp är publikt.
- Säkerheten bor i `supabase/schema.sql`, inte i appen. Ändra den bara tillsammans med `tests/schema.test.ts`.
- Röster avslöjar var en person varit: läs dem bara via `get_votes`, lägg aldrig ut tabellen eller användar-id.
- `searchAddress` får bara anropas när användaren trycker på Sök, aldrig medan man skriver (Nominatims regler).

## Nästa steg
1. Koppla in Supabase enligt README och publicera på GitHub Pages. Testa på riktiga telefoner.
2. Knapp för att anmäla olämpliga ställen. Integritetstext före bredare test. Turnstile för anonyma inloggningar.
3. Konto, stjärnbetyg och tips. Offlineläge.
4. Capacitor för iPhone och Android.
