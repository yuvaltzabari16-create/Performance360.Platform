-- Faster access rules at scale (Supabase performance advisor, 14 December 2026).
--
-- 1. Access rules called auth.uid() / auth.jwt() directly, so Postgres re-evaluated them for every row read.
--    Wrapped as (select auth.uid()) they run once per query. Same meaning, same results: this rewrites the
--    text of each affected policy in place and changes nothing else (roles, command, permissive/restrictive).
-- 2. Indexes for foreign keys the app filters or joins on, flagged as unindexed by the advisor.
--    Tables of the separate academy app that share this database (acad_*, meal_logs, athlete_payments) are
--    left alone.

-- Wraps bare auth.uid() / auth.jwt() calls in a policy expression as (select ...); leaves wrapped ones alone.
create or replace function public.rls_wrap_auth_calls(p_expr text)
returns text language plpgsql immutable set search_path = public, pg_temp as $f$
declare
  v text := p_expr;
begin
  if v is null then return null; end if;
  -- Protect calls that are already wrapped (Postgres prints them as "SELECT auth.uid() AS uid").
  v := regexp_replace(v, 'SELECT auth\.(uid|jwt)\(\)', 'SELECT auth.@@\1@@()', 'gi');
  v := regexp_replace(v, 'auth\.(uid|jwt)\(\)', '(select auth.\1())', 'g');
  v := regexp_replace(v, 'auth\.@@(uid|jwt)@@\(\)', 'auth.\1()', 'g');
  return v;
end $f$;
revoke execute on function public.rls_wrap_auth_calls(text) from public, anon, authenticated;

do $$
declare
  p record;
  v_using text;
  v_check text;
  v_sql text;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and tablename !~ '^acad_' and tablename not in ('meal_logs', 'athlete_payments')
      and (coalesce(qual, '') ~ 'auth\.(uid|jwt)\(\)' or coalesce(with_check, '') ~ 'auth\.(uid|jwt)\(\)')
  loop
    v_using := public.rls_wrap_auth_calls(p.qual);
    v_check := public.rls_wrap_auth_calls(p.with_check);
    if v_using is not distinct from p.qual and v_check is not distinct from p.with_check then continue; end if;
    v_sql := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
    if v_using is not null then v_sql := v_sql || format(' using (%s)', v_using); end if;
    if v_check is not null then v_sql := v_sql || format(' with check (%s)', v_check); end if;
    execute v_sql;
  end loop;
end $$;

create index if not exists attachments_uploaded_by_idx on public.attachments (uploaded_by, created_at);
create index if not exists exercise_logs_session_exercise_idx on public.exercise_logs (session_exercise_id);
create index if not exists session_exercises_exercise_idx on public.session_exercises (exercise_id);
create index if not exists test_results_test_idx on public.test_results (test_id);
create index if not exists program_phases_program_idx on public.program_phases (program_id);
create index if not exists rtp_phase_exercises_phase_idx on public.rtp_phase_exercises (phase_id);
create index if not exists injury_events_athlete_idx on public.injury_events (athlete_id);
create index if not exists gps_sessions_org_idx on public.gps_sessions (org_id);
create index if not exists messages_sender_idx on public.messages (sender_id);
create index if not exists athlete_notes_author_idx on public.athlete_notes (author_id);
create index if not exists squad_coaches_user_idx on public.squad_coaches (user_id);
create index if not exists team_members_athlete_idx on public.team_members (athlete_id);
create index if not exists exercise_favorites_exercise_idx on public.exercise_favorites (exercise_id);
