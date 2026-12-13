-- Terms acceptance on the account and guardian consent fields.

\set u1 '''cccc0000-0000-0000-0000-000000000001'''
\set u2 '''cccc0000-0000-0000-0000-000000000002'''

insert into auth.users (id, email, raw_user_meta_data) values
  (:u1, 'accepted@consent.test', '{"terms_version": "2026-10"}'),
  (:u2, 'plain@consent.test', '{}');

select tests.check((select terms_version from public.profiles where id = :u1) = '2026-10', 'the accepted terms version is stored on the profile');
select tests.check((select terms_accepted_at is not null from public.profiles where id = :u1), 'the acceptance time is stored');
select tests.check((select terms_accepted_at is null and terms_version is null from public.profiles where id = :u2), 'no acceptance is recorded when none was given');

set role authenticated;
set request.jwt.claim.sub = :u1;
select tests.throws($$update public.profiles set terms_version = 'x' where id = auth.uid()$$) as edit_terms \gset
select tests.check(:'edit_terms'::boolean, 'users cannot rewrite their own acceptance record');
select public.complete_onboarding('personal_trainer', 'Consent Trainer');
\set aid '''cccc0000-0000-0000-0000-0000000000a1'''
insert into public.athletes (id, owner_coach_id, full_name, date_of_birth) values (:aid, :u1, 'Minor Athlete', '2014-05-05');
select tests.throws(format($$update public.athletes set guardian_consent_at = now() where id = %L$$, :aid)) as half \gset
select tests.check(:'half'::boolean, 'consent time and source must be recorded together');
update public.athletes set guardian_name = 'Parent One', guardian_contact = '050-0000000', guardian_consent_at = now(), guardian_consent_source = 'staff_recorded' where id = :aid;
select tests.check((select guardian_consent_source from public.athletes where id = :aid) = 'staff_recorded', 'guardian consent is stored with its source');
select tests.throws(format($$update public.athletes set guardian_consent_source = 'robot' where id = %L$$, :aid)) as bad_src \gset
select tests.check(:'bad_src'::boolean, 'unknown consent sources are rejected');
reset role;

-- Only staff record guardian consent; the athlete cannot record it for themselves.
\set minor '''cccc0000-0000-0000-0000-000000000004'''
insert into auth.users (id, email, raw_user_meta_data) values (:minor, 'minor@consent.test', '{}');
set p360.allow_link = 'on';
update public.athletes set user_id = :minor, guardian_consent_at = null, guardian_consent_source = null where id = :aid;
reset p360.allow_link;
set role authenticated;
set request.jwt.claim.sub = :minor;
select tests.check((select count(*) from public.athletes where id = :aid) = 1, 'the minor can read their own record');
select tests.throws(format($$update public.athletes set guardian_consent_at = now(), guardian_consent_source = 'athlete_declared' where id = %L$$, :aid)) as self_declared \gset
select tests.check(:'self_declared'::boolean, 'a minor cannot declare their own guardian consent');
select tests.throws(format($$update public.athletes set guardian_consent_at = now(), guardian_consent_source = 'staff_recorded' where id = %L$$, :aid)) as self_staff \gset
select tests.check(:'self_staff'::boolean, 'a minor cannot pretend staff recorded it');
update public.athletes set guardian_name = 'Parent Two' where id = :aid;
select tests.check((select guardian_name from public.athletes where id = :aid) = 'Parent Two', 'the minor can still update the guardian''s details');
set request.jwt.claim.sub = :u1;
update public.athletes set guardian_consent_at = '2000-01-01', guardian_consent_source = 'staff_recorded' where id = :aid;
select tests.check((select guardian_consent_source = 'staff_recorded' and guardian_consent_at > now() - interval '1 minute' from public.athletes where id = :aid), 'the coach records consent and the database sets the time');
select tests.throws(format($$update public.athletes set guardian_consent_source = 'athlete_declared' where id = %L$$, :aid)) as coach_declared \gset
select tests.check(:'coach_declared'::boolean, 'staff must record consent as staff_recorded');
set request.jwt.claim.sub = :minor;
update public.athletes set guardian_consent_at = null, guardian_consent_source = null where id = :aid;
select tests.check((select guardian_consent_at is null from public.athletes where id = :aid), 'consent can be withdrawn from the athlete''s side');
reset role;

-- Accepting the terms after a sign-in without a sign-up form (Google).
\set u3 '''cccc0000-0000-0000-0000-000000000003'''
insert into auth.users (id, email, raw_user_meta_data) values (:u3, 'google@consent.test', '{"full_name": "G User"}');
select tests.check((select terms_version is null from public.profiles where id = :u3), 'a Google account starts without an acceptance record');
set role authenticated;
set request.jwt.claim.sub = :u3;
select public.accept_terms('2026-10');
select tests.check((select terms_version = '2026-10' and terms_accepted_at is not null from public.profiles where id = :u3), 'accept_terms stores the version and time on the caller''s own profile');
select tests.throws($$select public.accept_terms('  ')$$) as blank \gset
select tests.check(:'blank'::boolean, 'an empty version is rejected');
reset role;
select tests.check((select terms_version is null from public.profiles where id = :u2), 'accepting does not touch anyone else''s profile');
set role anon;
select tests.throws($$select public.accept_terms('2026-10')$$) as anon_try \gset
select tests.check(:'anon_try'::boolean, 'signed-out callers cannot accept terms');
reset role;
