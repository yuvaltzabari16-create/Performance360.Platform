-- Minimal stand-in for Supabase's auth schema and roles so migrations and RLS
-- tests can run against a plain Postgres (used by scripts/test-db.sh only).
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;
create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb default '{}'::jsonb
);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
-- Supabase's auth.jwt() returns the request's JWT claims; tests set the assurance level with
-- `set request.jwt.claim.aal = 'aal2'` (unset means aal1, a password-only session).
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb,
    jsonb_strip_nulls(jsonb_build_object(
      'sub', nullif(current_setting('request.jwt.claim.sub', true), ''),
      'aal', coalesce(nullif(current_setting('request.jwt.claim.aal', true), ''), 'aal1'))))
$$;
-- Verified second factors (Supabase: auth.mfa_factors, status is an enum there).
create table if not exists auth.mfa_factors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  factor_type text not null default 'totp',
  status text not null default 'verified'
);
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.jwt() to anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated;
-- Supabase grants table privileges to API roles by default; RLS does the filtering.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
