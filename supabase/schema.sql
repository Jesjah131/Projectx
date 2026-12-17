-- projectx: klistra in hela filen i Supabase under SQL Editor och kör. Kan köras flera gånger.
-- Säkerhet: appens nyckel är publik, så allt skydd ligger här i databasen.

create table if not exists public.places (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  kind text not null check (kind in ('toilet', 'urinal', 'outdoor')),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  pee boolean not null,
  poo boolean not null,
  access text not null check (access in ('open', 'customers', 'code', 'unknown')),
  fee boolean,
  price text check (char_length(price) <= 20),
  wheelchair boolean,
  changing_table boolean,
  opening_hours text check (char_length(opening_hours) <= 200),
  -- Sätt till true i Table Editor för att ta bort ett olämpligt ställe från kartan.
  hidden boolean not null default false,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (pee or poo)
);
create index if not exists places_lat_lng on public.places (lat, lng);
create index if not exists places_created_by on public.places (created_by, created_at);

-- place_id är text eftersom ställen från OpenStreetMap (osm-n123) inte finns i den här databasen.
create table if not exists public.votes (
  place_id text not null check (place_id ~ '^(osm-[nwr][0-9]{1,15}|user-[0-9a-f-]{36})$'),
  voter uuid not null references auth.users (id) on delete cascade,
  day date not null,
  value smallint not null check (value in (1, -1)),
  reason text check (reason in ('locked', 'closed', 'dirty', 'gone')),
  at timestamptz not null default now(),
  primary key (place_id, voter, day),
  check (reason is null or value = -1)
);
create index if not exists votes_voter on public.votes (voter, day);

alter table public.places enable row level security;
alter table public.votes enable row level security;

-- Ställen: alla får läsa synliga, inloggade (även anonymt) får lägga till.
-- created_by går inte att läsa eller sätta utifrån, och ingen kan ändra eller ta bort.
revoke all on public.places, public.votes from public, anon, authenticated;
grant select (id, name, kind, lat, lng, pee, poo, access, fee, price, wheelchair, changing_table, opening_hours)
  on public.places to anon, authenticated;
grant insert (name, kind, lat, lng, pee, poo, access, fee, price, wheelchair, changing_table, opening_hours)
  on public.places to authenticated;

drop policy if exists "synliga ställen" on public.places;
create policy "synliga ställen" on public.places for select to anon, authenticated using (not hidden);
drop policy if exists "lägga till eget" on public.places;
create policy "lägga till eget" on public.places for insert to authenticated with check (created_by = (select auth.uid()));

create or replace function public.limit_places() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.created_by is not null and (
    select count(*) from public.places p
    where p.created_by = new.created_by and p.created_at > now() - interval '1 day') >= 20 then
    raise exception 'För många ställen på ett dygn';
  end if;
  return new;
end $$;
revoke all on function public.limit_places() from public, anon, authenticated;
drop trigger if exists limit_places on public.places;
create trigger limit_places before insert on public.places for each row execute function public.limit_places();

-- Tummar: tabellen går inte att nå direkt. Rader visar var en person varit, så bara funktionerna får röra den.
create or replace function public.cast_vote(p_place text, p_value int, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'Europe/Stockholm')::date;
begin
  if me is null then raise exception 'Inte inloggad'; end if;
  if (select count(*) from public.votes v where v.voter = me and v.day = today and v.place_id <> p_place) >= 30 then
    raise exception 'För många röster på en dag';
  end if;
  insert into public.votes (place_id, voter, day, value, reason) values (p_place, me, today, p_value, p_reason)
  on conflict (place_id, voter, day) do update set value = excluded.value, reason = excluded.reason, at = now();
end $$;

-- Röstaren byts mot ett löpnummer per ställe, så att ingen kan följa en person mellan ställen.
create or replace function public.get_votes(p_places text[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'placeId', t.place_id, 'value', t.value, 'reason', t.reason,
    'voter', t.n::text, 'at', floor(extract(epoch from t.at) * 1000)::bigint)), '[]'::jsonb)
  from (
    select v.*, dense_rank() over (partition by v.place_id order by v.voter) as n
    from public.votes v
    where v.place_id = any (p_places[1:1000]) and v.at > now() - interval '180 days'
  ) t
$$;

revoke all on function public.cast_vote(text, int, text), public.get_votes(text[]) from public, anon, authenticated;
grant execute on function public.cast_vote(text, int, text) to authenticated;
grant execute on function public.get_votes(text[]) to anon, authenticated;

-- Kommentarer: fri text från vem som helst. Tabellerna nås bara via funktionerna, som aldrig visar vem som skrev eller röstade.
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  place_id text not null check (place_id ~ '^(osm-[nwr][0-9]{1,15}|user-[0-9a-f-]{36})$'),
  body text not null check (char_length(btrim(body)) between 1 and 200 and body !~* '(https?://|www\.)'),
  author uuid not null references auth.users (id) on delete cascade,
  -- Sätt till true i Table Editor för att dölja en olämplig kommentar.
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists comments_place on public.comments (place_id);
create index if not exists comments_author on public.comments (author, created_at);

create table if not exists public.comment_likes (
  comment_id uuid not null references public.comments (id) on delete cascade,
  liker uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, liker)
);
create index if not exists comment_likes_liker on public.comment_likes (liker, created_at);
-- 1 = tumme upp, -1 = tumme ner.
alter table public.comment_likes add column if not exists value smallint not null default 1 check (value in (1, -1));

alter table public.comments enable row level security;
alter table public.comment_likes enable row level security;
revoke all on public.comments, public.comment_likes from public, anon, authenticated;

create or replace function public.get_comments(p_place text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'text', t.body, 'likes', t.likes, 'dislikes', t.dislikes, 'myVote', t.my_vote, 'mine', t.mine,
    'at', floor(extract(epoch from t.created_at) * 1000)::bigint) order by t.likes desc, t.dislikes, t.created_at desc), '[]'::jsonb)
  from (
    select c.id, c.body, c.created_at, coalesce(c.author = auth.uid(), false) as mine,
      (select count(*) from public.comment_likes l where l.comment_id = c.id and l.value = 1) as likes,
      (select count(*) from public.comment_likes l where l.comment_id = c.id and l.value = -1) as dislikes,
      coalesce((select l.value from public.comment_likes l where l.comment_id = c.id and l.liker = auth.uid()), 0) as my_vote
    from public.comments c
    where c.place_id = p_place and not c.hidden
    order by likes desc, dislikes, c.created_at desc limit 50
  ) t
$$;

create or replace function public.add_comment(p_place text, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Inte inloggad'; end if;
  if (select count(*) from public.comments c where c.author = me and c.created_at > now() - interval '1 day') >= 10 then
    raise exception 'För många kommentarer på ett dygn';
  end if;
  insert into public.comments (place_id, body, author) values (p_place, btrim(p_text), me);
end $$;

drop function if exists public.like_comment(uuid, boolean); -- ersatt av vote_comment
-- p_value: 1 = tumme upp, -1 = tumme ner, 0 = ta bort min tumme.
create or replace function public.vote_comment(p_comment uuid, p_value int) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Inte inloggad'; end if;
  if p_value = 0 then
    delete from public.comment_likes l where l.comment_id = p_comment and l.liker = me;
    return;
  end if;
  if not exists (select 1 from public.comments c where c.id = p_comment and not c.hidden and c.author <> me) then
    raise exception 'Kommentaren går inte att rösta på';
  end if;
  if (select count(*) from public.comment_likes l where l.liker = me and l.comment_id <> p_comment and l.created_at > now() - interval '1 day') >= 100 then
    raise exception 'För många på ett dygn';
  end if;
  insert into public.comment_likes (comment_id, liker, value) values (p_comment, me, p_value)
  on conflict (comment_id, liker) do update set value = excluded.value;
end $$;

-- En dold kommentar får ligga kvar, så att gränsen per dygn och underlaget inte går att radera bort.
create or replace function public.delete_comment(p_comment uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.comments c where c.id = p_comment and c.author = auth.uid() and not c.hidden
$$;

revoke all on function public.get_comments(text), public.add_comment(text, text), public.vote_comment(uuid, int), public.delete_comment(uuid)
  from public, anon, authenticated;
grant execute on function public.get_comments(text) to anon, authenticated;
grant execute on function public.add_comment(text, text), public.vote_comment(uuid, int), public.delete_comment(uuid) to authenticated;
