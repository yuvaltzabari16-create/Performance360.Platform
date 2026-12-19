-- A physiotherapist on the team can open (but not change) a program assigned to an athlete they work with.

\set pdir    '''41410000-0000-0000-0000-000000000001'''
\set phead   '''41410000-0000-0000-0000-000000000002'''
\set pphysio '''41410000-0000-0000-0000-000000000003'''
\set pout    '''41410000-0000-0000-0000-000000000004'''

insert into auth.users (id, email, raw_user_meta_data) values
  (:pdir, 'p-dir@prog.test', '{}'), (:phead, 'p-head@prog.test', '{}'), (:pphysio, 'p-physio@prog.test', '{}'), (:pout, 'p-out@prog.test', '{}');

set role authenticated;
set request.jwt.claim.sub = :pdir;
select public.create_organization('Program FC', 'football', 'Pat Director') as porg \gset
select public.create_staff_invite('head_coach') as pinv_head \gset
select public.create_staff_invite('physiotherapist') as pinv_physio \gset
set request.jwt.claim.sub = :phead;
select public.join_organization(:'pinv_head', 'Hal Head');
set request.jwt.claim.sub = :pphysio;
select public.join_organization(:'pinv_physio', 'Phy Physio');
set request.jwt.claim.sub = :pout;
select public.complete_onboarding('physiotherapist', 'Out Sider');

set request.jwt.claim.sub = :phead;
insert into public.athletes (owner_coach_id, full_name) values (auth.uid(), 'Program Athlete');
select id as pathlete from public.athletes where full_name = 'Program Athlete' \gset
select public.add_athlete_to_roster(:'pathlete');
insert into public.training_programs (title) values ('Team Program');
select id as pprog from public.training_programs where title = 'Team Program' \gset
insert into public.training_sessions (program_id, title, week_number, day_number) values (:'pprog', 'Day 1', 1, 1);
insert into public.program_assignments (program_id, athlete_id, start_date) values (:'pprog', :'pathlete', current_date);

set request.jwt.claim.sub = :pphysio;
select tests.check((select count(*) from public.program_assignments where athlete_id = :'pathlete') = 1, 'the physio sees the athlete has a program');
select tests.check((select count(*) from public.training_programs where id = :'pprog') = 1, 'and can open it');
select tests.check((select count(*) from public.training_sessions where program_id = :'pprog') = 1, 'including its sessions');
select tests.check(tests.affected(format($$update public.training_programs set title = 'Changed' where id = %L$$, :'pprog')) = 0, 'but cannot change it');

set request.jwt.claim.sub = :pout;
select tests.check((select count(*) from public.training_programs where id = :'pprog') = 0, 'someone outside the team still cannot open it');
reset role;
