-- A staff member removed from a team loses access to the team's athletes, including athletes
-- they added themselves. Their private clients (not on the team roster) stay theirs.

\set rdir   '''31310000-0000-0000-0000-000000000001'''
\set rcoach '''31310000-0000-0000-0000-000000000002'''

insert into auth.users (id, email, raw_user_meta_data) values
  (:rdir, 'removal-director@team.test', '{}'), (:rcoach, 'removal-coach@team.test', '{}');

set role authenticated;

set request.jwt.claim.sub = :rdir;
select public.create_organization('Removal FC', 'football', 'Rina Director') as rorg \gset
select public.create_staff_invite('head_coach') as rinv \gset

set request.jwt.claim.sub = :rcoach;
select tests.check(public.join_organization(:'rinv', 'Ron Coach') = 'joined', 'coach joins the team');
insert into public.athletes (id, owner_coach_id, full_name, sport) values
  ('31310000-0000-0000-0000-0000000000a1', auth.uid(), 'Team Athlete', 'football'),
  ('31310000-0000-0000-0000-0000000000a2', auth.uid(), 'Private Client', 'tennis');
select tests.check(public.add_athlete_to_roster('31310000-0000-0000-0000-0000000000a1') = 'added', 'coach adds their athlete to the team');
select tests.check((select count(*) from public.athletes where full_name in ('Team Athlete', 'Private Client')) = 2, 'coach sees both athletes before removal');

set request.jwt.claim.sub = :rdir;
select public.remove_org_member(:rcoach);

-- A new diagnosis recorded after the removal.
reset role;
insert into public.injuries (athlete_id, reported_by, body_area, kind, diagnosis)
values ('31310000-0000-0000-0000-0000000000a1', :rdir, 'knee', 'ligament', 'New diagnosis after removal');
set role authenticated;

set request.jwt.claim.sub = :rcoach;
select tests.check((select count(*) from public.athletes where full_name = 'Team Athlete') = 0, 'a removed coach no longer sees the team athlete they added');
select tests.check((select count(*) from public.injuries where diagnosis = 'New diagnosis after removal') = 0, 'a removed coach cannot read new injuries');
select tests.check((select count(*) from public.athletes where full_name = 'Private Client') = 1, 'their private client is not affected');
select tests.throws($$insert into public.athlete_notes (athlete_id, body) values ('31310000-0000-0000-0000-0000000000a1', 'still here?')$$) as note_after \gset
select tests.check(:'note_after'::boolean, 'a removed coach cannot write notes on the team athlete');
reset role;

select tests.check((select count(*) from public.coach_athlete_relationships
  where coach_id = :rcoach and status = 'ended' and ended_reason = 'removed_from_team') = 1, 'the personal link is ended, not deleted');
select tests.check((select (metadata->>'athlete_links_ended')::int from public.audit_log
  where action = 'organization.member_removed' and metadata->>'user_id' = :rcoach) = 1, 'the removal is audit-logged with the links it ended');
