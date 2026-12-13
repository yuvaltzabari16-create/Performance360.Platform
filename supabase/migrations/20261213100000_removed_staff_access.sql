-- Removing a staff member from a team must end their access to the team's athletes.
--
-- Before: remove_org_member only marked the membership as removed. Staff who had added an
-- athlete themselves also held a personal coach_athlete_relationships row (made when they created
-- the record), and can_access_athlete accepts that row on its own, so a removed coach kept reading
-- those athletes, including new injuries.
--
-- Now the same call also ends that person's personal relationships with every athlete on the
-- team's roster. Athletes they coach privately (not on this team's roster) are not touched.

create or replace function public.remove_org_member(p_user uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_org uuid := public.my_org_id();
  m public.organization_members;
  v_ended int;
begin
  if v_org is null or not (public.is_org_director(v_org) or p_user = auth.uid()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into m from public.organization_members where org_id = v_org and user_id = p_user and status = 'active';
  if m.id is null then raise exception 'member not found'; end if;
  if m.org_role = 'director'
     and (select count(*) from public.organization_members where org_id = v_org and status = 'active' and org_role = 'director') < 2 then
    raise exception 'a team needs at least one director';
  end if;
  update public.organization_members set status = 'removed', removed_at = now() where id = m.id;

  update public.coach_athlete_relationships r
     set status = 'ended', ended_at = now(), ended_reason = 'removed_from_team'
   where r.coach_id = p_user and r.status = 'active'
     and r.athlete_id in (select oa.athlete_id from public.organization_athletes oa where oa.org_id = v_org);
  get diagnostics v_ended = row_count;

  perform public.write_audit('organization.member_removed', 'organization', v_org::text,
    jsonb_build_object('user_id', p_user, 'athlete_links_ended', v_ended));
end $$;
