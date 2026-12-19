-- Sign-in attempt limit shared by every server (external audit follow-up).
--
-- The request limiter in the app counts in memory, per server instance. This adds a second limit kept in the
-- database, so it holds however many instances run:
--   * 5 wrong passwords for one email from one address (IP) in 15 minutes  -> that address waits
--   * 30 wrong passwords for one email from anywhere in 15 minutes          -> that email waits
-- The second number is high on purpose: a low one would let a stranger lock someone out by typing their email.
-- Emails and addresses are stored only as SHA-256 hashes. One row per key; rows are reset, never deleted.
-- Only the server calls these functions (service role); browsers cannot.

create table if not exists public.login_throttle (
  key text primary key check (char_length(key) <= 80),
  window_start timestamptz not null default now(),
  failures integer not null default 0 check (failures >= 0)
);
alter table public.login_throttle enable row level security;
revoke all on public.login_throttle from anon, authenticated;

create or replace function public.login_throttle_keys(p_email text, p_ip text)
returns text[] language sql immutable set search_path = public, pg_temp as $$
  select array[
    'e:'  || encode(sha256(convert_to(lower(trim(coalesce(p_email, ''))), 'UTF8')), 'hex'),
    'ei:' || encode(sha256(convert_to(lower(trim(coalesce(p_email, ''))) || '|' || coalesce(p_ip, ''), 'UTF8')), 'hex')
  ]
$$;

create or replace function public.login_allowed(p_email text, p_ip text)
returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  k text[] := public.login_throttle_keys(p_email, p_ip);
begin
  return not exists (
    select 1 from public.login_throttle t
    where t.window_start > now() - interval '15 minutes'
      and ((t.key = k[1] and t.failures >= 30) or (t.key = k[2] and t.failures >= 5)));
end $$;

create or replace function public.login_failed(p_email text, p_ip text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_key text;
begin
  foreach v_key in array public.login_throttle_keys(p_email, p_ip) loop
    insert into public.login_throttle as t (key, window_start, failures) values (v_key, now(), 1)
    on conflict (key) do update set
      failures     = case when t.window_start > now() - interval '15 minutes' then t.failures + 1 else 1 end,
      window_start = case when t.window_start > now() - interval '15 minutes' then t.window_start else now() end;
  end loop;
end $$;

-- A correct password clears the count for that email from that address.
create or replace function public.login_succeeded(p_email text, p_ip text)
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.login_throttle set failures = 0 where key = (public.login_throttle_keys(p_email, p_ip))[2];
$$;

revoke execute on function public.login_throttle_keys(text, text), public.login_allowed(text, text),
  public.login_failed(text, text), public.login_succeeded(text, text) from public, anon, authenticated;
grant execute on function public.login_allowed(text, text), public.login_failed(text, text),
  public.login_succeeded(text, text) to service_role;
