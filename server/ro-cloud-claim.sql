-- Standalone, idempotent ro_cloud_claim for api.mygo-mujica.com.
-- Extracted from cloud-save-protection.sql (which is not re-runnable: its
-- CREATE TABLEs have no IF NOT EXISTS) with its dependencies, so the claim
-- RPC can be applied on its own. Frontend contract (official-account.js /
-- cloud-save.js): rpc ro_cloud_claim { p_device uuid, p_previous uuid }
-- returns jsonb { lease_id, head: { revision, updated_at } | null }
-- or { locked: true }. Also provides ro_cloud_release(p_lease uuid).
-- Prerequisite: ro_cloud_saves(owner_id, revision, updated_at, save)
-- (see ro-cloud-saves-frontend-columns.sql). ro_cloud_commit / history
-- remain in cloud-save-protection.sql.
begin;
create extension if not exists pgcrypto;
create table if not exists public.ro_cloud_leases (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  session_id uuid not null,
  device_id uuid not null,
  lease_id uuid not null default gen_random_uuid(),
  expires_at timestamptz not null
);
alter table public.ro_cloud_leases
  add column if not exists owner_id uuid,
  add column if not exists session_id uuid,
  add column if not exists device_id uuid,
  add column if not exists lease_id uuid default gen_random_uuid(),
  add column if not exists expires_at timestamptz;
alter table public.ro_cloud_leases enable row level security;
revoke all on public.ro_cloud_leases from public, anon, authenticated;
create or replace function public.ro_cloud_actor() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or (auth.jwt() ->> 'is_anonymous') = 'true' then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  return actor;
end; $$;
revoke all on function public.ro_cloud_actor() from public, anon, authenticated;
create or replace function public.ro_cloud_claim(p_device uuid, p_previous uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := public.ro_cloud_actor();
  session_key uuid := (auth.jwt() ->> 'session_id')::uuid;
  token uuid;
  head jsonb;
begin
  insert into public.ro_cloud_leases as l (owner_id, session_id, device_id, expires_at)
  values (actor, session_key, p_device, clock_timestamp() + interval '60 seconds')
  on conflict (owner_id) do update set
    session_id = excluded.session_id,
    device_id = excluded.device_id,
    lease_id = case when l.expires_at <= clock_timestamp() or l.session_id <> excluded.session_id then gen_random_uuid() else l.lease_id end,
    expires_at = clock_timestamp() + interval '60 seconds'
  where l.expires_at <= clock_timestamp()
     or (l.device_id = excluded.device_id and (l.session_id = excluded.session_id or l.lease_id = p_previous))
  returning lease_id into token;
  if not found then return '{"locked":true}'::jsonb; end if;
  select jsonb_build_object('revision', revision, 'updated_at', updated_at) into head
  from public.ro_cloud_saves where owner_id = actor;
  return jsonb_build_object('lease_id', token, 'head', head);
end; $$;
create or replace function public.ro_cloud_release(p_lease uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.ro_cloud_leases set expires_at = clock_timestamp()
  where owner_id = public.ro_cloud_actor() and lease_id = p_lease;
end; $$;
revoke all on function public.ro_cloud_claim(uuid, uuid) from public, anon;
revoke all on function public.ro_cloud_release(uuid) from public, anon;
grant execute on function public.ro_cloud_claim(uuid, uuid) to authenticated;
grant execute on function public.ro_cloud_release(uuid) to authenticated;
commit;
notify pgrst, 'reload schema';
