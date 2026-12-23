-- Frontend contract (official-account.js / cloud-save.js):
--   select revision, updated_at[, save] from ro_cloud_saves where owner_id = auth.uid()
--   insert { owner_id, save } / update { save } where owner_id + revision match
--   history: ro_cloud_history(owner_id, revision, updated_at, archived_at, save)
-- cloud-save.sql uses CREATE TABLE IF NOT EXISTS, so a pre-existing table with
-- an older shape (e.g. user_id/data) never gains these columns and PostgREST
-- fails with 42703. This migration is idempotent: run it on the
-- api.mygo-mujica.com database (Studio SQL editor or psql), then
-- cloud-save-protection.sql if ro_cloud_history / ro_cloud_commit are missing.
begin;
create extension if not exists pgcrypto;
create table if not exists public.ro_cloud_saves (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision uuid not null default gen_random_uuid(),
  updated_at timestamptz not null default clock_timestamp(),
  save jsonb not null
);
alter table public.ro_cloud_saves
  add column if not exists owner_id uuid,
  add column if not exists revision uuid default gen_random_uuid(),
  add column if not exists updated_at timestamptz default clock_timestamp(),
  add column if not exists save jsonb;
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'ro_cloud_saves' and column_name = 'user_id') then
    execute 'update public.ro_cloud_saves set owner_id = user_id where owner_id is null';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'ro_cloud_saves' and column_name = 'data') then
    execute 'update public.ro_cloud_saves set save = data::jsonb where save is null';
  end if;
end $$;
update public.ro_cloud_saves set revision = coalesce(revision, gen_random_uuid()), updated_at = coalesce(updated_at, clock_timestamp());
alter table public.ro_cloud_saves
  alter column revision set default gen_random_uuid(),
  alter column revision set not null,
  alter column updated_at set default clock_timestamp(),
  alter column updated_at set not null;
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.ro_cloud_saves'::regclass and contype = 'p') then
    alter table public.ro_cloud_saves alter column owner_id set not null;
    alter table public.ro_cloud_saves add primary key (owner_id);
  end if;
end $$;
alter table public.ro_cloud_saves enable row level security;
revoke all on public.ro_cloud_saves from public, anon, authenticated;
grant select on public.ro_cloud_saves to authenticated;
grant insert (owner_id, save) on public.ro_cloud_saves to authenticated;
grant update (save) on public.ro_cloud_saves to authenticated;
drop policy if exists ro_read_own_save on public.ro_cloud_saves;
create policy ro_read_own_save on public.ro_cloud_saves for select to authenticated using (owner_id = (select auth.uid()) and (select auth.jwt()) ->> 'is_anonymous' is distinct from 'true');
drop policy if exists ro_insert_own_save on public.ro_cloud_saves;
create policy ro_insert_own_save on public.ro_cloud_saves for insert to authenticated with check (owner_id = (select auth.uid()) and (select auth.jwt()) ->> 'is_anonymous' is distinct from 'true');
drop policy if exists ro_update_own_save on public.ro_cloud_saves;
create policy ro_update_own_save on public.ro_cloud_saves for update to authenticated using (owner_id = (select auth.uid()) and (select auth.jwt()) ->> 'is_anonymous' is distinct from 'true') with check (owner_id = (select auth.uid()));
commit;
notify pgrst, 'reload schema';
