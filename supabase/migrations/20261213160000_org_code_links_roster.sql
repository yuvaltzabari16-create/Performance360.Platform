-- An athlete the team's staff added before they signed up, who then joins with the team code, was created
-- a second time. Link the existing roster record with the same email instead (as the coach code already does).

create or replace function public.connect_with_org_code(p_code text)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_org uuid;
  v_athlete uuid;
  v_existing public.organization_athletes;
  m record;
  v_linked boolean := false;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.role is distinct from 'athlete' then return 'not_athlete'; end if;

  select c.org_id into v_org from public.organization_codes c join public.organizations o on o.id = c.org_id
   where c.code = upper(trim(p_code)) and c.kind = 'athlete' and c.status = 'active' and o.status = 'active';
  if v_org is null then
    perform public.write_audit('organization.invalid_athlete_code', 'organization_code', null, jsonb_build_object('code', left(p_code, 16)));
    return 'invalid_code';
  end if;

  select id into v_athlete from public.athletes where user_id = v_uid;

  -- Otherwise link the unlinked record the team's staff already created for this email, instead of a duplicate.
  if v_athlete is null then
    select a.id into v_athlete from public.athletes a
      join public.organization_athletes oa on oa.athlete_id = a.id and oa.org_id = v_org and oa.status = 'active'
     where a.user_id is null and a.email is not null and lower(a.email) = lower(v_profile.email)
     order by a.created_at limit 1;
    if v_athlete is not null then
      perform set_config('p360.allow_link', 'on', true);
      update public.athletes set user_id = v_uid where id = v_athlete;
      v_linked := true;
      perform set_config('p360.allow_link', 'off', true);
      perform public.write_audit('athlete.account_linked', 'athlete', v_athlete::text, jsonb_build_object('org_id', v_org));
    end if;
  end if;

  if v_athlete is null then
    insert into public.athletes (user_id, full_name, email, preferred_language)
    values (v_uid, coalesce(nullif(v_profile.full_name, ''), v_profile.email), v_profile.email, v_profile.locale)
    returning id into v_athlete;
  end if;

  select * into v_existing from public.organization_athletes where org_id = v_org and athlete_id = v_athlete;
  -- A record just linked is on the roster as added by staff: continue, so the athlete's own consent is recorded.
  if v_existing.athlete_id is not null and v_existing.status = 'active' and not v_linked then return 'already_connected'; end if;
  insert into public.organization_athletes (org_id, athlete_id, consent_source, added_by)
  values (v_org, v_athlete, 'athlete', v_uid)
  on conflict (org_id, athlete_id) do update
    set status = 'active', consent_source = 'athlete', consented_at = now(), left_at = null, added_by = v_uid;

  for m in select user_id from public.organization_members where org_id = v_org and status = 'active' loop
    perform public.notify(m.user_id, 'team.athlete_joined', 'New athlete joined the team',
      coalesce(nullif(v_profile.full_name, ''), v_profile.email),
      case when m.user_id in (select user_id from public.organization_members where org_id = v_org and org_role = 'director')
           then '/team' else '/athletes/' || v_athlete end);
  end loop;
  perform public.write_audit('organization.athlete_joined', 'athlete', v_athlete::text, jsonb_build_object('org_id', v_org));
  return 'connected';
end $$;
