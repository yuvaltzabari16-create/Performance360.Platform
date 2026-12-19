-- "Today" in the app's time zone, not UTC (external audit, December 2026).
-- The server and the database ran on UTC, so between midnight and 02:00 (03:00 in summer) Israel time a
-- readiness check-in, a logged workout, an injury report or a GPS session was dated yesterday.
-- public.app_today() is the one place that decides today's date. The zone is app_settings 'time_zone'
-- (default Asia/Jerusalem); the app uses the same default, or APP_TIME_ZONE when set.

create or replace function public.app_time_zone()
returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v text := (select value from public.app_settings where key = 'time_zone');
begin
  if v is null then return 'Asia/Jerusalem'; end if;
  perform now() at time zone v;  -- an unknown zone name raises here
  return v;
exception when others then
  return 'Asia/Jerusalem';
end $$;

create or replace function public.app_today()
returns date language sql stable security definer set search_path = public, pg_temp as $$
  select (now() at time zone public.app_time_zone())::date
$$;
grant execute on function public.app_time_zone(), public.app_today() to anon, authenticated, service_role;

alter table public.workout_completions alter column completed_on set default public.app_today();
alter table public.test_results alter column tested_on set default public.app_today();
alter table public.readiness_entries alter column entry_date set default public.app_today();
alter table public.injuries alter column injury_date set default public.app_today();
alter table public.gps_sessions alter column session_date set default public.app_today();

-- The functions below are the current definitions, unchanged except current_date -> public.app_today().

-- public.org_summary (from 20261022133029_teams.sql)
create or replace function public.org_summary()
returns table (staff_count int, roster_count int, roster_with_account int, tests_30d int, sessions_7d int, readiness_today int)
language sql stable security definer set search_path = public, pg_temp as $$
  with roster as (
    select oa.athlete_id from public.organization_athletes oa
    join public.athletes a on a.id = oa.athlete_id
    where oa.org_id = public.my_org_id() and oa.status = 'active' and a.status = 'active')
  select
    (select count(*) from public.organization_members m where m.org_id = public.my_org_id() and m.status = 'active')::int,
    (select count(*) from roster)::int,
    (select count(*) from roster r join public.athletes a on a.id = r.athlete_id where a.user_id is not null)::int,
    (select count(*) from public.test_results t where t.athlete_id in (select athlete_id from roster) and t.tested_on >= public.app_today() - 30)::int,
    (select count(*) from public.workout_completions w where w.athlete_id in (select athlete_id from roster)
        and w.completed_on >= public.app_today() - 7 and w.status <> 'skipped')::int,
    (select count(*) from public.readiness_entries e where e.athlete_id in (select athlete_id from roster) and e.entry_date = public.app_today())::int
$$;

-- public.report_injury (from 20261024095051_injuries.sql)
create or replace function public.report_injury(
  p_athlete uuid, p_area text, p_side text, p_kind text, p_mechanism text, p_severity text,
  p_date date, p_diagnosis text, p_expected date, p_note text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_pro boolean := public.is_athlete_professional(p_athlete);
  v_id uuid;
  v_name text;
  v_role text;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if not (v_pro or public.is_own_athlete_record(p_athlete)) then raise exception 'not allowed' using errcode = '42501'; end if;
  select a.name, a.role into v_name, v_role from public.injury_actor() a;

  insert into public.injuries (athlete_id, body_area, side, kind, mechanism, severity, injury_date, diagnosis, expected_return)
  values (
    p_athlete, p_area, nullif(p_side, ''), coalesce(nullif(p_kind, ''), 'other'), nullif(p_mechanism, ''), nullif(p_severity, ''),
    coalesce(p_date, public.app_today()),
    case when v_pro then nullif(trim(p_diagnosis), '') end,   -- diagnosis and expected return belong to professionals
    case when v_pro then p_expected end)
  returning id into v_id;

  insert into public.injury_events (injury_id, athlete_id, kind, stage, note, author_name, author_role)
  values (v_id, p_athlete, 'reported', 'rest', nullif(trim(p_note), ''), v_name, v_role);

  perform public.write_audit('injury.reported', 'injury', v_id::text, jsonb_build_object('athlete_id', p_athlete, 'area', p_area));
  perform public.notify_injury_change(p_athlete, v_id, 'Injury reported', coalesce(v_name, '') || ': ' || p_area);
  return v_id;
end $$;

-- public.set_injury_stage (from 20261024095051_injuries.sql)
create or replace function public.set_injury_stage(p_injury uuid, p_stage text, p_note text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  i public.injuries;
  v_name text;
  v_role text;
  v_kind text;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  select * into i from public.injuries where id = p_injury;
  if i.id is null or not public.is_athlete_professional(i.athlete_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_stage not in ('rest', 'rehab', 'running', 'modified', 'full', 'cleared') then raise exception 'invalid stage'; end if;
  if p_stage = i.stage then raise exception 'already at this stage'; end if;
  if p_stage = 'cleared' then
    if not public.can_record_clearance(i.athlete_id) then raise exception 'clearance_not_allowed' using errcode = '42501'; end if;
    if v_note is null or char_length(v_note) < 3 then raise exception 'clearance_note_required'; end if;
  end if;
  select a.name, a.role into v_name, v_role from public.injury_actor() a;

  v_kind := case when p_stage = 'cleared' then 'cleared' when i.status = 'resolved' then 'reopened' else 'stage_changed' end;
  update public.injuries
     set stage = p_stage,
         status = case when p_stage = 'cleared' then 'resolved' else 'open' end,
         resolved_on = case when p_stage = 'cleared' then public.app_today() end
   where id = i.id;
  insert into public.injury_events (injury_id, athlete_id, kind, stage, note, author_name, author_role)
  values (i.id, i.athlete_id, v_kind, p_stage, v_note, v_name, v_role);

  perform public.write_audit('injury.' || v_kind, 'injury', i.id::text, jsonb_build_object('stage', p_stage));
  perform public.notify_injury_change(i.athlete_id, i.id, 'Return-to-play update', i.body_area || ': ' || p_stage);
end $$;

-- public.import_gps_session (from 20261024121617_attachments_and_physio_gps.sql)
create or replace function public.import_gps_session(
  p_title text, p_kind text, p_date date, p_pitch_length numeric, p_pitch_width numeric,
  p_source text, p_is_sample boolean, p_rows jsonb)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
  v_row jsonb;
  v_athlete uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if not public.is_professional() or coalesce(public.my_org_role(), '') = 'director' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 60 then raise exception 'invalid rows'; end if;

  insert into public.gps_sessions (org_id, title, kind, session_date, duration_min, pitch_length_m, pitch_width_m, source, is_sample)
  select public.my_org_id(), trim(p_title), p_kind, coalesce(p_date, public.app_today()),
         (select max((r ->> 'minutes')::numeric) from jsonb_array_elements(p_rows) r),
         coalesce(p_pitch_length, 105), coalesce(p_pitch_width, 68), p_source, coalesce(p_is_sample, false)
  returning id into v_id;

  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_athlete := (v_row ->> 'athlete_id')::uuid;
    if not public.is_athlete_professional(v_athlete) then raise exception 'not allowed for this athlete' using errcode = '42501'; end if;
    insert into public.gps_session_metrics (session_id, athlete_id, minutes, total_distance_m, hsr_distance_m, sprint_distance_m,
      sprint_count, max_speed_kmh, accel_count, decel_count, player_load, avg_hr, max_hr, zones, heat)
    values (v_id, v_athlete,
      coalesce((v_row ->> 'minutes')::numeric, 0), coalesce((v_row ->> 'total_distance_m')::int, 0),
      coalesce((v_row ->> 'hsr_distance_m')::int, 0), coalesce((v_row ->> 'sprint_distance_m')::int, 0),
      coalesce((v_row ->> 'sprint_count')::int, 0), coalesce((v_row ->> 'max_speed_kmh')::numeric, 0),
      coalesce((v_row ->> 'accel_count')::int, 0), coalesce((v_row ->> 'decel_count')::int, 0),
      coalesce((v_row ->> 'player_load')::numeric, 0), (v_row ->> 'avg_hr')::int, (v_row ->> 'max_hr')::int,
      coalesce(v_row -> 'zones', '[]'::jsonb), nullif(v_row -> 'heat', 'null'::jsonb));
  end loop;

  perform public.write_audit('gps.imported', 'gps_session', v_id::text, jsonb_build_object('athletes', jsonb_array_length(p_rows), 'source', p_source));
  return v_id;
end $$;

notify pgrst, 'reload schema';
