// Kör supabase/schema.sql mot en riktig Postgres (PGlite) och försöker bryta mot reglerna.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const schema = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
let db: PGlite;

/** Kör som Supabase gör: en roll och ett användar-id per anrop. */
async function as(role: 'anon' | 'authenticated', uid: string | null, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [uid ?? '']);
    await tx.exec(`set local role ${role}`);
    return (await tx.query<Record<string, unknown>>(sql, params)).rows;
  });
}
const insert = (name: string) =>
  `insert into public.places (name, kind, lat, lng, pee, poo, access) values ('${name}', 'toilet', 59.3, 18, true, true, 'open') returning id, name`;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    insert into auth.users values ('${A}'), ('${B}');`);
  await db.exec(schema);
  await db.exec(schema); // ska gå att köra igen
}, 60_000);

describe('ställen', () => {
  it('inloggad kan lägga till och alla kan läsa', async () => {
    expect(await as('authenticated', A, insert('Testet'))).toHaveLength(1);
    expect(await as('anon', null, 'select name from public.places')).toEqual([{ name: 'Testet' }]);
  });
  it('utan inloggning går det inte att lägga till', () => expect(as('anon', null, insert('X'))).rejects.toThrow());
  it('ingen kan läsa vem, låtsas vara någon annan, ändra eller ta bort', async () => {
    await expect(as('authenticated', B, 'select created_by from public.places')).rejects.toThrow(/permission/);
    await expect(as('authenticated', B, `insert into public.places (name, kind, lat, lng, pee, poo, access, created_by) values ('X','toilet',1,1,true,true,'open','${A}')`)).rejects.toThrow(/permission/);
    await expect(as('authenticated', A, `update public.places set name = 'hackad'`)).rejects.toThrow(/permission/);
    await expect(as('authenticated', A, 'delete from public.places')).rejects.toThrow(/permission/);
  });
  it('dolda ställen syns inte', async () => {
    await db.exec(`update public.places set hidden = true where name = 'Testet'`);
    expect(await as('anon', null, 'select name from public.places')).toEqual([]);
  });
  it('högst 20 per dygn', async () => {
    for (let i = 0; i < 20; i++) await as('authenticated', B, insert(`P${i}`));
    await expect(as('authenticated', B, insert('För mycket'))).rejects.toThrow(/För många/);
  });
});

describe('tummar', () => {
  const vote = (uid: string | null, place: string, value: number, reason: string | null = null) =>
    as('authenticated', uid, 'select public.cast_vote($1, $2, $3)', [place, value, reason]);
  const read = async () => (await as('anon', null, `select public.get_votes(array['osm-n1']) as v`))[0].v as Record<string, unknown>[];

  it('en röst per person, ställe och dag, och ny röst ersätter', async () => {
    await vote(A, 'osm-n1', 1);
    await vote(A, 'osm-n1', -1, 'locked');
    await vote(B, 'osm-n1', 1);
    const votes = await read();
    expect(votes).toHaveLength(2);
    expect(new Set(votes.map((v) => v.voter))).toEqual(new Set(['1', '2']));
    expect(votes.find((v) => v.value === -1)).toMatchObject({ placeId: 'osm-n1', reason: 'locked' });
    expect(JSON.stringify(votes)).not.toContain(A);
  });
  it('tabellen går inte att nå direkt', async () => {
    await expect(as('anon', null, 'select * from public.votes')).rejects.toThrow(/permission/);
    await expect(as('authenticated', A, 'select * from public.votes')).rejects.toThrow(/permission/);
  });
  it('ogiltiga röster stoppas', async () => {
    await expect(vote(null, 'osm-n1', 1)).rejects.toThrow();
    await expect(as('anon', null, `select public.cast_vote('osm-n1', 1)`)).rejects.toThrow(/permission/);
    await expect(vote(A, 'osm-n1', 5)).rejects.toThrow();
    await expect(vote(A, '<script>', 1)).rejects.toThrow();
  });
});

describe('kommentarer', () => {
  const add = (uid: string | null, text: string, place = 'osm-n9') => as('authenticated', uid, 'select public.add_comment($1, $2)', [place, text]);
  const like = (uid: string | null, id: unknown, value = 1) => as('authenticated', uid, 'select public.vote_comment($1, $2)', [id, value]);
  const read = async (uid: string | null = null) =>
    (await as(uid ? 'authenticated' : 'anon', uid, `select public.get_comments('osm-n9') as c`))[0].c as Record<string, unknown>[];

  it('mest gillade först, och ingen ser vem som skrev', async () => {
    await add(A, 'Koden står på kvittot');
    await add(A, 'Nyare');
    const first = (await read()).find((c) => c.text === 'Koden står på kvittot')!;
    await like(B, first.id);
    await like(B, first.id); // två gånger räknas som en
    const seen = await read(B);
    expect(seen.map((c) => c.text)).toEqual(['Koden står på kvittot', 'Nyare']);
    expect(seen[0]).toMatchObject({ likes: 1, dislikes: 0, myVote: 1, mine: false });
    expect((await read(A))[0]).toMatchObject({ myVote: 0, mine: true });
    expect((await read())[0]).toMatchObject({ myVote: 0, mine: false });
    expect(JSON.stringify(seen)).not.toContain(A);
    await like(B, first.id, 0);
    expect((await read()).every((c) => c.likes === 0)).toBe(true);
  });
  it('tumme ner ersätter tumme upp, och flest tummar upp ligger först', async () => {
    const [first, second] = await read();
    await like(B, first.id);
    await like(B, first.id, -1);
    expect((await read(B)).find((c) => c.id === first.id)).toMatchObject({ likes: 0, dislikes: 1, myVote: -1 });
    expect((await read())[0].id).toBe(second.id);
    await like(B, first.id, 0);
    await expect(like(B, first.id, 5)).rejects.toThrow();
  });
  it('databasen från första versionen går att uppgradera', async () => {
    const old = new PGlite();
    await old.exec(`create role anon; create role authenticated; create schema auth; create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$; insert into auth.users values ('${A}'), ('${B}');`);
    await old.exec(schema);
    await old.exec(`alter table public.comment_likes drop column value;
      create function public.like_comment(uuid, boolean) returns void language sql as $$ select $$;
      insert into public.comments (id, place_id, body, author) values ('${A}', 'osm-n1', 'Gammal', '${A}');
      insert into public.comment_likes (comment_id, liker) values ('${A}', '${B}');`);
    await old.exec(schema);
    const { rows } = await old.query<{ c: unknown[] }>(`select public.get_comments('osm-n1') as c`);
    expect(rows[0].c[0]).toMatchObject({ text: 'Gammal', likes: 1, dislikes: 0 });
  }, 60_000);
  it('egna går inte att rösta på, andras går inte att ta bort', async () => {
    const id = (await read())[0].id;
    await expect(like(A, id)).rejects.toThrow(/rösta/);
    await as('authenticated', B, 'select public.delete_comment($1)', [id]);
    expect(await read()).toHaveLength(2);
    await as('authenticated', A, 'select public.delete_comment($1)', [id]);
    expect(await read()).toHaveLength(1);
  });
  it('dolda syns inte och går inte att rösta på', async () => {
    const id = (await read())[0].id;
    await db.query('update public.comments set hidden = true where id = $1', [id]);
    expect(await read()).toEqual([]);
    await expect(like(B, id)).rejects.toThrow(/rösta/);
  });
  it('tabellerna går inte att nå direkt, och utan inloggning går det bara att läsa', async () => {
    for (const t of ['comments', 'comment_likes'])
      for (const role of ['anon', 'authenticated'] as const) await expect(as(role, A, `select * from public.${t}`)).rejects.toThrow(/permission/);
    await expect(as('anon', null, `select public.add_comment('osm-n9', 'x')`)).rejects.toThrow(/permission/);
    await expect(add(null, 'x')).rejects.toThrow(/inloggad/);
  });
  it('stoppar tomt, för långt, länkar och fel ställe', async () => {
    for (const bad of ['  ', 'x'.repeat(201), 'kolla https://spam.se', 'WWW.spam.se']) await expect(add(B, bad)).rejects.toThrow();
    await expect(add(B, 'x', '<script>')).rejects.toThrow();
  });
  it('högst 10 per dygn', async () => {
    for (let i = 0; i < 10; i++) await add(B, `Nr ${i}`, 'osm-n10');
    await expect(add(B, 'För mycket', 'osm-n10')).rejects.toThrow(/För många/);
  });
});
