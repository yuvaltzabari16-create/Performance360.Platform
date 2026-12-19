-- Two-step verification in the database: an account with a verified second factor reads and
-- writes athlete data only with an aal2 token. Accounts without a factor are unaffected.

\set mcoach '''35350000-0000-0000-0000-000000000001'''
\set mplain '''35350000-0000-0000-0000-000000000002'''
\set mathl  '''35350000-0000-0000-0000-0000000000a1'''
\set mathl2 '''35350000-0000-0000-0000-0000000000a2'''

insert into auth.users (id, email, raw_user_meta_data) values
  (:mcoach, 'mfa-coach@mfa.test', '{}'), (:mplain, 'plain-coach@mfa.test', '{}');

set role authenticated;
set request.jwt.claim.sub = :mcoach;
select public.complete_onboarding('personal_trainer', 'Factor Coach');
insert into public.athletes (id, owner_coach_id, full_name) values (:mathl, :mcoach, 'Protected Athlete');
insert into public.athlete_notes (athlete_id, body) values (:mathl, 'Knee feels better');
set request.jwt.claim.sub = :mplain;
select public.complete_onboarding('personal_trainer', 'Plain Coach');
insert into public.athletes (id, owner_coach_id, full_name) values (:mathl2, :mplain, 'Plain Athlete');
reset role;

-- The first coach turns on two-step verification.
insert into auth.mfa_factors (user_id, status) values (:mcoach, 'verified');

set role authenticated;
set request.jwt.claim.sub = :mcoach;
set request.jwt.claim.aal = 'aal1';
select tests.check((select count(*) from public.athletes where id = :mathl) = 0, 'a password-only session cannot read athletes');
select tests.check((select count(*) from public.athlete_notes) = 0, 'a password-only session cannot read notes');
select tests.throws(format($$insert into public.athlete_notes (athlete_id, body) values (%L, 'forged')$$, :mathl)) as aal1_write \gset
select tests.check(:'aal1_write'::boolean, 'a password-only session cannot write notes');
select tests.check(tests.affected(format($$update public.athletes set full_name = 'Changed' where id = %L$$, :mathl)) = 0, 'a password-only session cannot change an athlete');
select tests.check((select count(*) from public.profiles where id = auth.uid()) = 1, 'the sign-in flow can still read the own profile');

set request.jwt.claim.aal = 'aal2';
select tests.check((select count(*) from public.athletes where id = :mathl) = 1, 'after the code (aal2) the athlete is visible');
select tests.check((select count(*) from public.athlete_notes where athlete_id = :mathl) = 1, 'after the code the notes are visible');

reset request.jwt.claim.aal;
set request.jwt.claim.sub = :mplain;
select tests.check((select count(*) from public.athletes where id = :mathl2) = 1, 'accounts without a second factor work as before');
reset role;

-- Every table with row level security is covered, except the ones the sign-in flow needs, app_settings and login_throttle,
-- which signed-in people cannot reach at all (no grants). A new table must get the same policy (see supabase/README.md).
select tests.check(not exists (
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
    and c.relname <> all (array['profiles', 'organization_members', 'test_definitions', 'exercises', 'app_settings', 'login_throttle'])
    and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname
                    and p.policyname = 'mfa_required' and p.permissive = 'RESTRICTIVE')
), 'every protected table has the restrictive mfa_required policy');
