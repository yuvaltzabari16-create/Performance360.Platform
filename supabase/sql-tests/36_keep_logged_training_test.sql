-- What an athlete logged stays when the coach deletes the exercise, the session, the program or
-- their whole account. The records keep the names they referred to.

\set kcoach '''36360000-0000-0000-0000-000000000001'''
\set kuser  '''36360000-0000-0000-0000-000000000002'''
\set kath   '''36360000-0000-0000-0000-0000000000a1'''

insert into auth.users (id, email, raw_user_meta_data) values
  (:kcoach, 'keep-coach@keep.test', '{}'), (:kuser, 'keep-athlete@keep.test', '{}');

set role authenticated;
set request.jwt.claim.sub = :kcoach;
select public.complete_onboarding('personal_trainer', 'Keep Coach');
insert into public.athletes (id, owner_coach_id, full_name) values (:kath, :kcoach, 'Keep Athlete');
insert into public.training_programs (title) values ('Keep Program');
select id as kprog from public.training_programs where title = 'Keep Program' \gset
insert into public.training_sessions (program_id, title, week_number, day_number) values
  (:'kprog', 'Monday Strength', 1, 1), (:'kprog', 'Thursday Speed', 1, 4);
select id as kmon from public.training_sessions where program_id = :'kprog' and title = 'Monday Strength' \gset
select id as kthu from public.training_sessions where program_id = :'kprog' and title = 'Thursday Speed' \gset
insert into public.session_exercises (session_id, exercise_name, position) values (:'kmon', 'Back Squat', 0), (:'kmon', 'Nordic Curl', 1);
select id as ksquat from public.session_exercises where session_id = :'kmon' and exercise_name = 'Back Squat' \gset
reset role;

-- The athlete has an account and has logged both sessions.
set p360.allow_link = 'on';
update public.athletes set user_id = :kuser where id = :kath;
reset p360.allow_link;
insert into public.workout_completions (session_id, athlete_id, completed_on, session_rpe, duration_min) values
  (:'kmon', :kath, current_date - 2, 7, 60), (:'kthu', :kath, current_date - 1, 6, 45);
select id as kcomp from public.workout_completions where session_id = :'kmon' \gset
insert into public.exercise_logs (completion_id, session_exercise_id, actual_sets, actual_reps, actual_load_kg)
values (:'kcomp', :'ksquat', 4, '5', 100);
select tests.check((select session_title from public.workout_completions where id = :'kcomp') = 'Monday Strength', 'a completion keeps the session title');
select tests.check((select exercise_name from public.exercise_logs where completion_id = :'kcomp') = 'Back Squat', 'an exercise log keeps the exercise name');

set role authenticated;
set request.jwt.claim.sub = :kcoach;
delete from public.session_exercises where id = :'ksquat';
select tests.check((select count(*) from public.exercise_logs where completion_id = :'kcomp' and actual_load_kg = 100) = 1, 'deleting an exercise keeps its log');
delete from public.training_sessions where id = :'kmon';
select tests.check((select count(*) from public.workout_completions where id = :'kcomp') = 1, 'deleting a session keeps its completion');
delete from public.training_programs where id = :'kprog';
select tests.check((select count(*) from public.workout_completions where athlete_id = :kath) = 2, 'deleting the program keeps every completion');
reset role;

-- The coach deletes their account: the athlete's history is still there, readable by the athlete.
set role authenticated;
set request.jwt.claim.sub = :kcoach;
insert into public.training_programs (title) values ('Second Program');
select id as kprog2 from public.training_programs where title = 'Second Program' \gset
insert into public.training_sessions (program_id, title, week_number, day_number) values (:'kprog2', 'Saturday Run', 1, 6);
reset role;
insert into public.workout_completions (session_id, athlete_id, completed_on)
  select id, :kath, current_date from public.training_sessions where title = 'Saturday Run';
set role authenticated;
set request.jwt.claim.sub = :kcoach;
select public.delete_my_account();
set request.jwt.claim.sub = :kuser;
select tests.check((select count(*) from public.workout_completions where athlete_id = :kath) = 3, 'the coach deleting their account keeps the athlete''s history');
select tests.check((select string_agg(session_title, ',' order by completed_on) from public.workout_completions where athlete_id = :kath)
  = 'Monday Strength,Thursday Speed,Saturday Run', 'the athlete still sees what each workout was');
select tests.check((select exercise_name from public.exercise_logs where completion_id = :'kcomp') = 'Back Squat', 'and what each exercise was');
reset role;
