-- Schoonmaakschema: tabel en toegangsregels voor Supabase.
-- Plak dit in Supabase → SQL Editor → New query en klik op Run.
-- Vervang eerst de twee e-mailadressen in stap 2. Het script kan veilig
-- opnieuw worden uitgevoerd.

-- 1. Tabellen ---------------------------------------------------------------
create table if not exists public.toegang (
  email text primary key
);

create table if not exists public.schoonmaak_data (
  id text primary key default 'gedeeld',
  data jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by text
);

-- 2. Wie heeft toegang (alleen deze e-mailadressen) ----------------------------
insert into public.toegang (email) values
  ('persoon1@example.com'),
  ('persoon2@example.com')
on conflict do nothing;

-- 3. Hulpfunctie: heeft de ingelogde gebruiker toegang? ------------------------
create or replace function public.heeft_toegang()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.toegang
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.heeft_toegang() from public, anon;
grant execute on function public.heeft_toegang() to authenticated;

-- 4. Bijhouden wie wanneer iets wijzigde --------------------------------------
create or replace function public.schoonmaak_data_stempel()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.jwt() ->> 'email';
  return new;
end;
$$;
drop trigger if exists schoonmaak_data_stempel on public.schoonmaak_data;
create trigger schoonmaak_data_stempel
  before insert or update on public.schoonmaak_data
  for each row execute function public.schoonmaak_data_stempel();

-- 5. Toegangsregels (Row Level Security) --------------------------------------
alter table public.toegang enable row level security;          -- geen regels: niet via de API te lezen
alter table public.schoonmaak_data enable row level security;

revoke all on public.toegang from anon, authenticated;
revoke all on public.schoonmaak_data from anon;
grant select, insert, update on public.schoonmaak_data to authenticated;

drop policy if exists "lezen" on public.schoonmaak_data;
drop policy if exists "aanmaken" on public.schoonmaak_data;
drop policy if exists "wijzigen" on public.schoonmaak_data;
create policy "lezen" on public.schoonmaak_data
  for select to authenticated using (public.heeft_toegang());
create policy "aanmaken" on public.schoonmaak_data
  for insert to authenticated with check (public.heeft_toegang());
create policy "wijzigen" on public.schoonmaak_data
  for update to authenticated using (public.heeft_toegang()) with check (public.heeft_toegang());
-- Bewust geen delete-regel: verwijderen kan niet via de app.

-- 6. Live-updates (Realtime) ----------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'schoonmaak_data'
  ) then
    alter publication supabase_realtime add table public.schoonmaak_data;
  end if;
end;
$$;
