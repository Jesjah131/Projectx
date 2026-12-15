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
