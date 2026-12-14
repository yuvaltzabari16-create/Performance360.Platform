-- An anonymous session (academy app) cannot become a Performance360 coach, athlete or team director.

\set anonu '''49490000-0000-0000-0000-000000000001'''
\set realu '''49490000-0000-0000-0000-000000000002'''
insert into auth.users (id, email, raw_user_meta_data) values (:anonu, null, '{}'), (:realu, 'real@anon.test', '{}');

set role authenticated;
set request.jwt.claim.sub = :anonu;
set request.jwt.claims = '{"sub": "49490000-0000-0000-0000-000000000001", "is_anonymous": true, "aal": "aal1"}';
select tests.throws($$select public.complete_onboarding('personal_trainer', 'Anon Coach')$$) as onboard \gset
select tests.check(:'onboard'::boolean, 'an anonymous session cannot pick a role');
select tests.throws($$select public.create_organization('Anon FC', null, 'Anon Director')$$) as org \gset
select tests.check(:'org'::boolean, 'nor open a team');
reset request.jwt.claims;
reset role;
select tests.check((select role from public.profiles where id = :anonu) is null, 'the anonymous profile has no role');

set role authenticated;
set request.jwt.claim.sub = :realu;
set request.jwt.claims = '{"sub": "49490000-0000-0000-0000-000000000002", "is_anonymous": false, "aal": "aal1"}';
select public.complete_onboarding('personal_trainer', 'Real Coach');
reset request.jwt.claims;
reset role;
select tests.check((select role::text from public.profiles where id = :realu) = 'personal_trainer', 'a normal account still signs up');
