import { describe, expect, it } from 'vitest';
import { supabaseConfig } from '../src/data/supabaseConfig.ts';

const url = 'https://abc.supabase.co';
const key = 'sb_publishable_test';
const jwt = (role: string) => `x.${btoa(JSON.stringify({ role }))}.x`;

describe('Supabase-uppgifter', () => {
  it('tomt betyder testläge', () => {
    expect(supabaseConfig()).toBeNull();
    expect(supabaseConfig('', ' ')).toBeNull();
  });
  it('godkänner publika nycklar och städar adressen', () => {
    expect(supabaseConfig(` ${url}/ `, key)).toEqual({ url, key });
    expect(supabaseConfig(url, jwt('anon'))?.key).toBe(jwt('anon'));
  });
  it('stoppar hemliga och okända nycklar, utan att skriva ut dem', () => {
    for (const bad of ['sb_secret_hemlig', jwt('service_role'), 'hemlig']) {
      expect(() => supabaseConfig(url, bad)).toThrow(/inte en publik nyckel/);
      expect(() => supabaseConfig('', bad)).toThrow(/inte en publik nyckel/);
      expect(() => supabaseConfig(url, bad)).not.toThrow(bad);
    }
  });
  it('stoppar halvifyllt och fel adress', () => {
    expect(() => supabaseConfig(url, '')).toThrow(/KEY saknas/);
    expect(() => supabaseConfig('', key)).toThrow(/URL saknas/);
    for (const bad of ['abc', 'http://abc.supabase.co', `${url}/rest/v1`, 'https://supabase.com/dashboard/project/abc'])
      expect(() => supabaseConfig(bad, key)).toThrow(/VITE_SUPABASE_URL/);
  });
});
