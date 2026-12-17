// Kontrollerar att Supabase-projektet är rätt inställt. Läser bara, skapar varken konton eller ställen.
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { app } from '../src/config/app.ts';
import { supabaseConfig, type SupabaseConfig } from '../src/data/supabaseConfig.ts';
import { SupabaseStore } from '../src/data/SupabaseStore.ts';

const message = (e: unknown) => (e as { message?: string } | null)?.message ?? String(e);

async function check(name: string, hint: string, run: () => Promise<unknown>): Promise<boolean> {
  try { await run(); console.log(`OK   ${name}`); return true; } catch (e) {
    console.error(`FEL  ${name}\n     ${message(e)}\n     ${hint}`);
    return false;
  }
}

async function main({ url, key }: SupabaseConfig): Promise<boolean> {
  const get = (path: string) => fetch(`${url}${path}`, { headers: { apikey: key }, signal: AbortSignal.timeout(15_000) });
  /** 42501 = Postgres nekade läsningen, vilket är det vi vill. Andra fel bevisar ingenting. */
  const denied = async (path: string) => {
    const res = await get(path);
    if (res.ok) throw new Error('Går att läsa utifrån.');
    const { code } = (await res.json()) as { code?: string };
    if (code !== '42501') throw new Error(`Oväntat svar (${res.status}, ${code ?? 'ingen kod'}).`);
  };

  let anonymous: unknown;
  if (!await check('Adress och nyckel', 'Kontrollera värdena i .env.local och att projektet inte är pausat.', async () => {
    const res = await get('/auth/v1/settings');
    if (!res.ok) throw new Error(`Svarade ${res.status}.`);
    anonymous = ((await res.json()) as { external?: { anonymous_users?: boolean } }).external?.anonymous_users;
  })) return false;

  const store = new SupabaseStore(url, key);
  const schema = 'Kör hela supabase/schema.sql i SQL Editor.';
  const results = [
    await check('Anonyma inloggningar', 'Slå på dem under Authentication > Sign In / Providers.', async () => {
      if (anonymous !== true) throw new Error('Är avstängda.');
    }),
    await check('Läsa ställen', schema, () => store.around(app.fallbackCenter, app.searchRadiusM)),
    await check('Läsa tummar', schema, () => store.votes(['osm-n1'])),
    await check('Läsa kommentarer', schema, () => store.comments('osm-n1')),
    await check('Vem som kommenterat är skyddat', schema, () => denied('/rest/v1/comments?select=author&limit=1')),
    await check('Tummar på kommentarer är skyddade', schema, () => denied('/rest/v1/comment_likes?select=value&limit=1')),
    await check('Röster är skyddade', schema, () => denied('/rest/v1/votes?select=voter&limit=1')),
    await check('Vem som lagt till är skyddat', schema, () => denied('/rest/v1/places?select=created_by&limit=1')),
  ];
  return results.every(Boolean);
}

try {
  const env = loadEnv('development', fileURLToPath(new URL('..', import.meta.url)));
  const config = supabaseConfig(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_KEY);
  if (!config) throw new Error('Inga uppgifter ifyllda. Fyll i .env.local enligt README.');
  const ok = await main(config);
  console.log(ok ? '\nAllt klart. Starta om npm run dev.' : '\nRätta felen ovan och kör igen.');
  if (!ok) process.exitCode = 1;
} catch (e) {
  console.error(message(e));
  process.exitCode = 1;
}
