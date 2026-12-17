# projectx

Karta som svarar på "var kan jag gå på toaletten, nu?". Arbetsnamn, riktigt namn bestäms senare.

## Kom igång

Kräver Node 22.18 eller senare.

```bash
npm install
npm run data   # laddar ner Stockholm från OpenStreetMap (drygt 100 MB), behövs en gång
npm run dev
```

| Kommando | Gör |
|---|---|
| `npm test` | Testar reglerna för filter, närmaste ställe, status och import |
| `npm run check:supabase` | Kontrollerar att Supabase är rätt inställt, utan att ändra något |
| `npm run build` | Typkontroll och färdigt bygge i `dist/` |

## Dela ställen och tummar med Supabase

Utan de här stegen fungerar appen, men bidrag stannar i den egna webbläsaren.

1. Skapa ett projekt på supabase.com, helst i en EU-region.
2. **SQL Editor:** klistra in hela `supabase/schema.sql` och kör.
3. **Authentication > Sign In / Providers:** slå på anonyma inloggningar (Anonymous sign-ins).
4. **Settings > API Keys:** kopiera den publika nyckeln (`sb_publishable_...`). Projektets URL finns under **Connect**.
5. Kopiera `.env.example` till `.env.local`, fyll i båda värdena och kör `npm run check:supabase`. Starta sedan om `npm run dev`.
6. För den publicerade sidan: lägg in samma två namn på GitHub under **Settings > Secrets and variables > Actions > Variables**.

Nyckeln `sb_secret_...` (eller `service_role`) ska aldrig in i projektet. Bygget stoppas om den hamnar i `VITE_SUPABASE_KEY`.
Ta bort ett olämpligt ställe: öppna tabellen `places` i Supabase och sätt `hidden` till `true`. Samma sak för en kommentar i tabellen `comments`.
När `supabase/schema.sql` har ändrats: kör hela filen igen i SQL Editor **innan** du publicerar. Inget som redan sparats försvinner.

## Publicera på GitHub Pages

1. Skapa ett tomt repo på GitHub som heter `projectx`. Med ett gratiskonto måste det vara publikt för att Pages ska fungera.
2. I repot: **Settings > Pages > Source: GitHub Actions**.
3. I projektmappen:
   ```bash
   git init -b main
   git add .
   git commit -m "Första versionen"
   git remote add origin https://github.com/DITT-NAMN/projectx.git
   git push -u origin main
   ```
4. Följ bygget under **Actions**. Sidan hamnar på `https://DITT-NAMN.github.io/projectx/`.

Ställena hämtas vid första publiceringen och sedan varje måndag.

## Lager

```
src/config     Namn, färgnycklar, kartstil. Det som skiljer en systerapp.
src/domain     Regler och typer. Ren TypeScript utan React, karta eller nätverk.
src/data       Källor bakom gemensamma gränssnitt (PlaceSource, ContributionStore).
src/platform   Plats, vägbeskrivning, besök. Byts vid paketering med Capacitor.
src/hooks      Kopplar ihop data och regler åt gränssnittet.
src/ui         Komponenter och karta.
supabase       Databasens tabeller, behörigheter och regler.
scripts        Import från OpenStreetMap till små filer i public/data.
```

Beroenden går nedåt: `ui > hooks > data > domain`. `domain` importerar aldrig något utanför sig själv.

## Begränsningar i den här versionen

- Utan Supabase sparas tummar och egna ställen bara i den egna webbläsaren. De flyttas inte över när Supabase kopplas in.
- Nya ställen och kommentarer syns direkt för alla, utan granskning.
- Adressökningen använder OpenStreetMaps Nominatim, som är till för måttlig trafik.
- Gångtiden är uppskattad från fågelvägen. Vägvisaren i appen räknar på riktiga gångvägar.
- Vägvisaren använder FOSSGIS öppna vägtjänst (högst ett anrop per sekund, ingen tung trafik). Start och mål skickas dit och loggas. Byt tjänst i `src/data/OsrmRoutes.ts` om appen växer.
- Vägvisaren saknar röst och läser bara platsen när appen är framme på skärmen.
- Uppgifterna från OpenStreetMap kan vara ofullständiga eller gamla. Okänt visas som okänt.

Kartdata © OpenStreetMaps bidragsgivare (ODbL). Kartbilder från OpenFreeMap.
