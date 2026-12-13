-- An athlete could write or change the coach's feedback on their own logged workout, because the update
-- rule covers the whole row. Only staff who work with the athlete may set coach_feedback.

create or replace function public.completions_guard_coach_feedback()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then return new; end if;  -- service / maintenance jobs
  if (tg_op = 'INSERT' and new.coach_feedback is not null)
     or (tg_op = 'UPDATE' and new.coach_feedback is distinct from old.coach_feedback) then
    if not (public.is_athlete_professional(new.athlete_id) or public.is_platform_admin()) then
      raise exception 'only the athlete''s staff can write coach feedback' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

revoke execute on function public.completions_guard_coach_feedback() from public, anon, authenticated;

drop trigger if exists completions_guard_coach_feedback on public.workout_completions;
create trigger completions_guard_coach_feedback before insert or update on public.workout_completions
  for each row execute function public.completions_guard_coach_feedback();
