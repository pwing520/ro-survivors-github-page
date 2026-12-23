-- Standalone, idempotent ro_player_profiles for api.mygo-mujica.com.
-- Frontend contract (official-account.js accountQuery):
--   profile: select * where owner_id = auth.uid() maybeSingle
--   handle:  insert { handle } select handle single   (owner_id defaults to auth.uid())
--   rename:  update { display_name } where owner_id = auth.uid() select display_name single
-- Superset of player-profiles.sql (no display_name) and the display_name
-- column in friend-presence.sql; safe to re-run on an existing table.
begin;
create table if not exists public.ro_player_profiles (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_]{3,20}$'),
  display_name text check (display_name is null or (char_length(btrim(display_name)) between 1 and 24 and display_name !~ '[[:cntrl:]]'))
);
alter table public.ro_player_profiles
  add column if not exists owner_id uuid default auth.uid(),
  add column if not exists handle text,
  add column if not exists display_name text;
alter table public.ro_player_profiles alter column owner_id set default auth.uid();
create unique index if not exists ro_player_profiles_handle_key on public.ro_player_profiles (handle);
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.ro_player_profiles'::regclass and contype = 'p') then
    alter table public.ro_player_profiles alter column owner_id set not null;
    alter table public.ro_player_profiles add primary key (owner_id);
  end if;
end $$;
alter table public.ro_player_profiles enable row level security;
revoke all on public.ro_player_profiles from public, anon, authenticated;
grant select on public.ro_player_profiles to authenticated;
grant insert (handle) on public.ro_player_profiles to authenticated;
grant update (display_name) on public.ro_player_profiles to authenticated;
drop policy if exists ro_read_own_profile on public.ro_player_profiles;
create policy ro_read_own_profile on public.ro_player_profiles for select to authenticated using (owner_id = (select auth.uid()) and (select auth.jwt()) ->> 'is_anonymous' is distinct from 'true');
drop policy if exists ro_insert_own_profile on public.ro_player_profiles;
create policy ro_insert_own_profile on public.ro_player_profiles for insert to authenticated with check (owner_id = (select auth.uid()) and (select auth.jwt()) ->> 'is_anonymous' is distinct from 'true');
drop policy if exists ro_update_own_profile on public.ro_player_profiles;
create policy ro_update_own_profile on public.ro_player_profiles for update to authenticated using (owner_id = (select auth.uid()) and (select auth.jwt()) ->> 'is_anonymous' is distinct from 'true') with check (owner_id = (select auth.uid()));
commit;
notify pgrst, 'reload schema';
