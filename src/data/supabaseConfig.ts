export interface SupabaseConfig { url: string; key: string }

/** Äldre nycklar är JWT. Rollen inuti avgör om nyckeln är publik. */
function jwtRole(key: string): string | null {
  try {
    const body = key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return (JSON.parse(atob(body)) as { role?: string }).role ?? null;
  } catch { return null; }
}

/**
 * null = inget ifyllt, då stannar bidragen i webbläsaren. Fel uppgifter ger ett fel i stället för tyst testläge.
 * Körs även av vite.config.ts, så att en hemlig nyckel aldrig hinner byggas in i appen.
 */
export function supabaseConfig(rawUrl?: string, rawKey?: string): SupabaseConfig | null {
  const url = rawUrl?.trim() ?? '';
  const key = rawKey?.trim() ?? '';
  // Nyckeln kontrolleras först: en hemlig nyckel ska stoppas även om adressen saknas.
  if (key && !key.startsWith('sb_publishable_') && jwtRole(key) !== 'anon')
    throw new Error('VITE_SUPABASE_KEY är inte en publik nyckel. Använd den som börjar med sb_publishable_, aldrig secret eller service_role.');
  if (!url && !key) return null;
  if (!url) throw new Error('VITE_SUPABASE_URL saknas. Fyll i båda värdena eller inget.');
  if (!key) throw new Error('VITE_SUPABASE_KEY saknas. Fyll i båda värdena eller inget.');
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new Error('VITE_SUPABASE_URL är ingen adress. Den ska se ut som https://abc.supabase.co.'); }
  const local = ['localhost', '127.0.0.1'].includes(parsed.hostname);
  if ((parsed.protocol !== 'https:' && !local) || parsed.pathname !== '/' || parsed.hostname === 'supabase.com')
    throw new Error('VITE_SUPABASE_URL ska vara projektets adress utan något efter, till exempel https://abc.supabase.co.');
  return { url: parsed.origin, key };
}
