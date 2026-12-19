-- Two-step verification enforced by the database, not only by the app's pages.
--
-- Before: only the Next.js middleware sent a password-only session (aal1) of an account with a
-- verified second factor to /login/mfa. The database accepted that session's token like any other,
-- so anyone holding a stolen password could call the API directly and read or change athlete data
-- without the code from the phone.
--
-- Now every table holding athlete, training, health or team data has a RESTRICTIVE policy: for an
-- account with a verified factor, the request must carry an aal2 token. Restrictive policies are
-- ANDed with the existing ones, so nothing becomes more open; accounts without a second factor are
-- unaffected.
--
-- Left open at aal1 (needed by the sign-in flow before the code is entered, and holding no athlete
-- data): profiles, organization_members, and the shared reference tables test_definitions and
-- exercises.

create or replace function public.mfa_ok()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = auth.uid() and f.status::text = 'verified')
$$;
revoke execute on function public.mfa_ok() from public, anon;
grant execute on function public.mfa_ok() to authenticated;

-- An explicit list of this app's tables: the live project also holds tables from another prototype,
-- which must not be touched. sql-tests/35_mfa_test.sql fails when a new table is missing here.
do $$
declare
  t text;
begin
  foreach t in array array[
    'athletes', 'coach_athlete_relationships', 'audit_log', 'notifications', 'coach_codes', 'teams', 'team_members',
    'athlete_notes', 'exercise_favorites', 'training_programs', 'program_phases', 'training_sessions', 'session_exercises',
    'program_assignments', 'program_versions', 'workout_completions', 'exercise_logs', 'test_results', 'test_batteries',
    'readiness_entries', 'messages', 'rtp_plans', 'rtp_phases', 'rtp_phase_exercises', 'organizations', 'organization_codes',
    'organization_athletes', 'injuries', 'injury_events', 'gps_sessions', 'gps_session_metrics', 'direct_messages',
    'attachments', 'wearable_connections', 'wearable_tokens', 'wearable_daily', 'squads', 'squad_coaches', 'org_subscriptions']
  loop
    if to_regclass(format('public.%I', t)) is null then continue; end if;
    execute format('drop policy if exists mfa_required on public.%I', t);
    execute format(
      'create policy mfa_required on public.%I as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok())', t);
  end loop;
end $$;
