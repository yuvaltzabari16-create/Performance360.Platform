-- "Deactivate account" only marked the profile and revoked the coach code: the person kept reading their
-- athletes' data and could keep changing it. A deactivated account is now paused:
--   * staff access to athletes (as coach, team staff or director) stops;
--   * nothing can be added, changed or deleted, except the profile itself and marking notifications read;
--   * the person can still read what is their own (their programs, exercises, their own athlete record),
--     download their data and delete the account.
-- Data is kept; support can reactivate the account by clearing profiles.deactivated_at.

create or replace function public.account_active()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select not exists (select 1 from public.profiles where id = auth.uid() and deactivated_at is not null)
$$;
revoke execute on function public.account_active() from public, anon;
grant execute on function public.account_active() to authenticated;

create or replace function public.can_access_athlete(p_athlete uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.athletes a where a.id = p_athlete and a.user_id = auth.uid())
      or (public.account_active() and (
            exists (
              select 1 from public.coach_athlete_relationships r
              where r.athlete_id = p_athlete and r.coach_id = auth.uid() and r.status = 'active')
            or public.is_org_staff_for_athlete(p_athlete)))
      or public.is_platform_admin()
$$;

create or replace function public.is_athlete_professional(p_athlete uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.account_active() and (
    exists (
      select 1 from public.coach_athlete_relationships r
      where r.athlete_id = p_athlete and r.coach_id = auth.uid() and r.status = 'active')
    or public.is_org_staff_for_athlete(p_athlete))
$$;

create or replace function public.director_sees_athlete(p_athlete uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.account_active() and coalesce(public.my_org_role(), '') = 'director' and exists (
    select 1 from public.organization_athletes oa
    where oa.athlete_id = p_athlete and oa.org_id = public.my_org_id() and oa.status = 'active')
$$;

-- No writes while deactivated. Same explicit table list as the two-step verification rule
-- (20261213120000_mfa_in_database), minus notifications (marking them read stays possible).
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
    'attachments', 'wearable_connections', 'wearable_tokens', 'wearable_daily', 'squads', 'squad_coaches', 'org_subscriptions',
    'organization_members', 'exercises', 'test_definitions']
  loop
    if to_regclass(format('public.%I', t)) is null then continue; end if;
    foreach cmd in array array['insert', 'update', 'delete'] loop
      execute format('drop policy if exists account_active_%s on public.%I', cmd, t);
      if cmd = 'insert' then
        execute format('create policy account_active_insert on public.%I as restrictive for insert to authenticated with check (public.account_active())', t);
      else
        execute format('create policy account_active_%s on public.%I as restrictive for %s to authenticated using (public.account_active())', cmd, t, cmd);
      end if;
    end loop;
  end loop;
end $$;

notify pgrst, 'reload schema';
