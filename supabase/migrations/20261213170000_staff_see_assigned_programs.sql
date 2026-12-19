-- A physiotherapist (or any staff member or collaborator) who works with an athlete saw that the athlete
-- has a program but could not open it: only the program's author and the athlete could read it.
-- Anyone who may access the athlete can now read (not change) programs assigned to that athlete.

create or replace function public.can_view_program(p_program uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.owns_program(p_program)
      or public.is_platform_admin()
      or exists (
        select 1 from public.program_assignments pa
        join public.athletes a on a.id = pa.athlete_id
        where pa.program_id = p_program and pa.status = 'active' and a.user_id = auth.uid()
      )
      or exists (
        select 1 from public.program_assignments pa
        where pa.program_id = p_program and pa.status = 'active' and public.is_athlete_professional(pa.athlete_id)
      )
$$;

notify pgrst, 'reload schema';
