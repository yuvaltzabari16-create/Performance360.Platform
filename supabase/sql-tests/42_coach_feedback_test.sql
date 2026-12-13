-- Only staff who work with the athlete can write the coach's feedback on a logged workout.

\set fcoach '''42420000-0000-0000-0000-000000000001'''
\set fuser  '''42420000-0000-0000-0000-000000000002'''
\set fath   '''42420000-0000-0000-0000-0000000000a1'''

insert into auth.users (id, email, raw_user_meta_data) values
  (:fcoach, 'fb-coach@fb.test', '{}'), (:fuser, 'fb-athlete@fb.test', '{}');

set role authenticated;
set request.jwt.claim.sub = :fcoach;
select public.complete_onboarding('personal_trainer', 'Feedback Coach');
insert into public.athletes (id, owner_coach_id, full_name) values (:fath, :fcoach, 'Feedback Athlete');
insert into public.training_programs (title) values ('Feedback Program');
select id as fprog from public.training_programs where title = 'Feedback Program' \gset
insert into public.training_sessions (program_id, title, week_number, day_number) values (:'fprog', 'Day 1', 1, 1), (:'fprog', 'Day 2', 1, 2);
select id as fs1 from public.training_sessions where program_id = :'fprog' and title = 'Day 1' \gset
select id as fs2 from public.training_sessions where program_id = :'fprog' and title = 'Day 2' \gset
insert into public.program_assignments (program_id, athlete_id, start_date) values (:'fprog', :fath, current_date);
reset role;
set p360.allow_link = 'on';
update public.athletes set user_id = :fuser where id = :fath;
reset p360.allow_link;

set role authenticated;
set request.jwt.claim.sub = :fuser;
select public.complete_onboarding('athlete', 'Feedback Athlete');
insert into public.workout_completions (session_id, athlete_id, session_rpe, athlete_feedback) values (:'fs1', :fath, 6, 'felt good');
select id as fcomp from public.workout_completions where session_id = :'fs1' \gset
select tests.check(tests.affected(format($$update public.workout_completions set athlete_feedback = 'legs heavy' where id = %L$$, :'fcomp')) = 1, 'the athlete edits their own feedback');
select tests.throws(format($$update public.workout_completions set coach_feedback = 'great job (not really the coach)' where id = %L$$, :'fcomp')) as fb_edit \gset
select tests.check(:'fb_edit'::boolean, 'the athlete cannot write the coach''s feedback');
select tests.throws(format($$insert into public.workout_completions (session_id, athlete_id, coach_feedback) values (%L, %L, 'self praise')$$, :'fs2', :fath)) as fb_insert \gset
select tests.check(:'fb_insert'::boolean, 'nor log a workout with coach feedback already filled in');

set request.jwt.claim.sub = :fcoach;
select tests.check(tests.affected(format($$update public.workout_completions set coach_feedback = 'Nice work' where id = %L$$, :'fcomp')) = 1, 'the coach writes feedback');

set request.jwt.claim.sub = :fuser;
select tests.check(tests.affected(format($$update public.workout_completions set session_rpe = 7 where id = %L$$, :'fcomp')) = 1, 'the athlete can still change their own fields after the coach replied');
select tests.check((select coach_feedback from public.workout_completions where id = :'fcomp') = 'Nice work', 'and the coach''s words stay as written');
reset role;
