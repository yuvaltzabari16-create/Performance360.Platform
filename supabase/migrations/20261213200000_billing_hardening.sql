-- Billing, before charging money (external audit, December 2026).
--
-- 1. Stripe can deliver events out of order and retries them. billing_apply stored whatever came last, so an
--    old "subscription deleted" could cancel a renewed subscription, or an old "active" revive a canceled one.
--    The event's creation time is now stored and an older event is ignored.
-- 2. When a team's trial or subscription ended, only the app's pages were locked; the database still accepted
--    changes. When billing is switched on (app_settings 'billing_required' = 'on', set together with the
--    BILLING_REQUIRED=1 environment variable), members of such a team can no longer add, change or delete data.
--    Reading stays possible, as the app already keeps the data export open for a locked team.

alter table public.org_subscriptions add column last_event_at timestamptz;

drop function if exists public.billing_apply(uuid, text, text, text, text, timestamptz);
create or replace function public.billing_apply(
  p_org uuid, p_customer text, p_subscription text, p_plan text, p_status text, p_period_end timestamptz,
  p_event_at timestamptz default null)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_org uuid := p_org;
  v_last timestamptz;
begin
  if p_status not in ('trialing', 'active', 'past_due', 'canceled', 'unpaid', 'incomplete', 'paused') then
    raise exception 'unknown status' using errcode = '22023';
  end if;
  if v_org is null and p_subscription is not null then
    select org_id into v_org from public.org_subscriptions where subscription_id = p_subscription;
  end if;
  if v_org is null and p_customer is not null then
    select org_id into v_org from public.org_subscriptions where customer_id = p_customer;
  end if;
  if v_org is null or not exists (select 1 from public.organizations where id = v_org) then return 'unknown_org'; end if;

  select last_event_at into v_last from public.org_subscriptions where org_id = v_org for update;
  if p_event_at is not null and v_last is not null and p_event_at < v_last then return 'stale'; end if;

  insert into public.org_subscriptions (org_id, customer_id, subscription_id, plan_id, status, current_period_end, last_event_at, updated_at)
  values (v_org, p_customer, p_subscription, p_plan, p_status, p_period_end, p_event_at, now())
  on conflict (org_id) do update set
    customer_id = coalesce(excluded.customer_id, org_subscriptions.customer_id),
    subscription_id = coalesce(excluded.subscription_id, org_subscriptions.subscription_id),
    plan_id = coalesce(excluded.plan_id, org_subscriptions.plan_id),
    status = excluded.status,
    current_period_end = coalesce(excluded.current_period_end, org_subscriptions.current_period_end),
    last_event_at = greatest(excluded.last_event_at, org_subscriptions.last_event_at),
    updated_at = now();
  return 'applied';
end $$;
revoke execute on function public.billing_apply(uuid, text, text, text, text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.billing_apply(uuid, text, text, text, text, timestamptz, timestamptz) to service_role;

-- Deployment switches, readable only by the database's own functions.
create table if not exists public.app_settings (
  key text primary key check (char_length(key) <= 60),
  value text not null check (char_length(value) <= 200)
);
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;

create or replace function public.billing_write_ok()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select value from public.app_settings where key = 'billing_required'), 'off') <> 'on'
      or public.my_org_id() is null
      or coalesce(public.org_has_access(public.my_org_id()), false)
$$;
revoke execute on function public.billing_write_ok() from public, anon;
grant execute on function public.billing_write_ok() to authenticated;

do $$
declare
  t text;
  cmd text;
begin
  foreach t in array array[
    'athletes', 'coach_athlete_relationships', 'coach_codes', 'teams', 'team_members',
    'athlete_notes', 'exercise_favorites', 'training_programs', 'program_phases', 'training_sessions', 'session_exercises',
    'program_assignments', 'program_versions', 'workout_completions', 'exercise_logs', 'test_results', 'test_batteries',
    'readiness_entries', 'messages', 'rtp_plans', 'rtp_phases', 'rtp_phase_exercises', 'organizations', 'organization_codes',
    'organization_athletes', 'injuries', 'injury_events', 'gps_sessions', 'gps_session_metrics', 'direct_messages',
    'attachments', 'wearable_connections', 'wearable_tokens', 'wearable_daily', 'squads', 'squad_coaches',
    'organization_members', 'exercises', 'test_definitions']
  loop
    if to_regclass(format('public.%I', t)) is null then continue; end if;
    foreach cmd in array array['insert', 'update', 'delete'] loop
      execute format('drop policy if exists billing_lock_%s on public.%I', cmd, t);
      if cmd = 'insert' then
        execute format('create policy billing_lock_insert on public.%I as restrictive for insert to authenticated with check ((select public.billing_write_ok()))', t);
      else
        execute format('create policy billing_lock_%s on public.%I as restrictive for %s to authenticated using ((select public.billing_write_ok()))', cmd, t, cmd);
      end if;
    end loop;
  end loop;
end $$;

notify pgrst, 'reload schema';
