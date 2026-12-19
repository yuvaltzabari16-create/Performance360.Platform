-- Logged training survives when the plan behind it is deleted.
--
-- Before: workout_completions.session_id and exercise_logs.session_exercise_id were ON DELETE
-- CASCADE. Deleting an exercise from a session, a session, a program, or a coach deleting their
-- account (which deletes their programs) also deleted what athletes had already logged, with no
-- way back short of a backup.
--
-- Now a completion and its exercise logs keep a copy of the names they refer to (session title,
-- exercise name), and the links become ON DELETE SET NULL. The records already belong to the
-- athlete (read access goes through athlete_id), so they stay visible in the athlete's history
-- and data export after the plan is gone.

alter table public.workout_completions
  add column session_title text check (session_title is null or char_length(session_title) <= 200),
  alter column session_id drop not null,
  drop constraint workout_completions_session_id_fkey,
  add constraint workout_completions_session_id_fkey
    foreign key (session_id) references public.training_sessions (id) on delete set null;

alter table public.exercise_logs
  add column exercise_name text check (exercise_name is null or char_length(exercise_name) <= 200),
  alter column session_exercise_id drop not null,
  drop constraint exercise_logs_session_exercise_id_fkey,
  add constraint exercise_logs_session_exercise_id_fkey
    foreign key (session_exercise_id) references public.session_exercises (id) on delete set null;

-- Existing rows get their copy now.
update public.workout_completions c set session_title = left(s.title, 200)
  from public.training_sessions s where s.id = c.session_id and c.session_title is null;
update public.exercise_logs l set exercise_name = left(se.exercise_name, 200)
  from public.session_exercises se where se.id = l.session_exercise_id and l.exercise_name is null;

-- New rows copy the names when they are written.
create or replace function public.completion_copy_names()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.session_id is not null and (tg_op = 'INSERT' or new.session_id is distinct from old.session_id) then
    select left(title, 200) into new.session_title from public.training_sessions where id = new.session_id;
  end if;
  return new;
end $$;
revoke execute on function public.completion_copy_names() from public, anon, authenticated;
create trigger workout_completions_copy_names before insert or update of session_id on public.workout_completions
  for each row execute function public.completion_copy_names();

create or replace function public.exercise_log_copy_names()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.session_exercise_id is not null and (tg_op = 'INSERT' or new.session_exercise_id is distinct from old.session_exercise_id) then
    select left(exercise_name, 200) into new.exercise_name from public.session_exercises where id = new.session_exercise_id;
  end if;
  return new;
end $$;
revoke execute on function public.exercise_log_copy_names() from public, anon, authenticated;
create trigger exercise_logs_copy_names before insert or update of session_exercise_id on public.exercise_logs
  for each row execute function public.exercise_log_copy_names();

notify pgrst, 'reload schema';
