-- An athlete the team's staff added before they signed up, who then joins with the team code, is linked to
-- the existing roster record instead of being created a second time.

\set ldir '''39390000-0000-0000-0000-000000000001'''
\set lath '''39390000-0000-0000-0000-000000000002'''
\set lother '''39390000-0000-0000-0000-000000000003'''
\set lhead '''39390000-0000-0000-0000-000000000004'''

insert into auth.users (id, email, raw_user_meta_data) values
  (:ldir, 'link-director@link.test', '{}'), (:lath, 'Pre.Added@link.test', '{}'), (:lother, 'someone@link.test', '{}'), (:lhead, 'link-head@link.test', '{}');

set role authenticated;
set request.jwt.claim.sub = :ldir;
select public.create_organization('Link FC', 'football', 'Lee Director') as lorg \gset
select code as lcode from public.organization_codes where org_id = :'lorg' and kind = 'athlete' and status = 'active' \gset
select public.create_staff_invite('head_coach') as linv \gset
set request.jwt.claim.sub = :lhead;
select tests.check(public.join_organization(:'linv', 'Lou Head') = 'joined', 'a head coach joins');
insert into public.athletes (owner_coach_id, full_name, email) values (auth.uid(), 'Pre Added', 'pre.added@link.test');
select id as pre from public.athletes where full_name = 'Pre Added' \gset
select tests.check(public.add_athlete_to_roster(:'pre') = 'added', 'staff add the athlete before they have an account');

set request.jwt.claim.sub = :lath;
select public.complete_onboarding('athlete', 'Pre Added');
select tests.check(public.connect_with_org_code(:'lcode') = 'connected', 'the athlete joins with the team code');
select tests.check((select id from public.athletes where user_id = auth.uid()) = :'pre', 'their account is linked to the record staff created');
select tests.check((select consent_source from public.organization_athletes where athlete_id = :'pre') = 'athlete', 'their own consent replaces the staff assertion');
select tests.check(public.connect_with_org_code(:'lcode') = 'already_connected', 'joining again changes nothing');

set request.jwt.claim.sub = :ldir;
select tests.check((select count(*) from public.athletes a join public.organization_athletes oa on oa.athlete_id = a.id
                     where oa.org_id = :'lorg' and lower(a.email) = 'pre.added@link.test') = 1, 'the roster lists them once');

-- Someone with a different email still gets a new record.
set request.jwt.claim.sub = :lother;
select public.complete_onboarding('athlete', 'Someone Else');
select tests.check(public.connect_with_org_code(:'lcode') = 'connected', 'another athlete joins');
select tests.check((select id from public.athletes where user_id = auth.uid()) <> :'pre', 'and gets their own record');
reset role;
