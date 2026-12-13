-- A deactivated account is paused: no access to athletes, no changes; own things stay readable.

\set dcoach '''43430000-0000-0000-0000-000000000001'''
\set dath   '''43430000-0000-0000-0000-0000000000a1'''

insert into auth.users (id, email, raw_user_meta_data) values (:dcoach, 'deact-coach@deact.test', '{}');

set role authenticated;
set request.jwt.claim.sub = :dcoach;
select public.complete_onboarding('personal_trainer', 'Paused Coach');
insert into public.athletes (id, owner_coach_id, full_name) values (:dath, :dcoach, 'Their Athlete');
reset role;
insert into public.readiness_entries (athlete_id, entry_date, fatigue) values (:dath, current_date, 3);
set role authenticated;
set request.jwt.claim.sub = :dcoach;
insert into public.training_programs (title) values ('Paused Program');
select tests.check((select count(*) from public.athletes where id = :dath) = 1, 'before: the coach sees their athlete');
select tests.check((select count(*) from public.readiness_entries where athlete_id = :dath) = 1, 'and their readiness');

select public.deactivate_my_account();
select tests.check((select count(*) from public.athletes where id = :dath) = 0, 'after deactivating, the athlete is no longer visible');
select tests.check((select count(*) from public.readiness_entries where athlete_id = :dath) = 0, 'nor their health data');
select tests.throws(format($$insert into public.athletes (owner_coach_id, full_name) values (%L, 'New One')$$, :dcoach)) as d_insert \gset
select tests.check(:'d_insert'::boolean, 'no new athletes');
select tests.check(tests.affected($$update public.training_programs set title = 'Changed' where title = 'Paused Program'$$) = 0, 'no changes to their own programs');
select tests.check((select count(*) from public.training_programs where title = 'Paused Program') = 1, 'but their own programs are still readable (for the data download)');
select tests.check((select count(*) from public.profiles where id = auth.uid() and deactivated_at is not null) = 1, 'and so is their profile');
reset role;

-- Support reactivates by clearing the flag: access comes back.
update public.profiles set deactivated_at = null where id = :dcoach;
set role authenticated;
set request.jwt.claim.sub = :dcoach;
select tests.check((select count(*) from public.athletes where id = :dath) = 1, 'after reactivation the coach sees the athlete again');
reset role;
