-- "Go lighter today": only staff who work with the athlete set it; the athlete sees their own; nobody else sees it.

\set dcoach '''51510000-0000-0000-0000-000000000001'''
\set duser  '''51510000-0000-0000-0000-000000000002'''
\set dother '''51510000-0000-0000-0000-000000000003'''
\set dath   '''51510000-0000-0000-0000-0000000000a1'''

insert into auth.users (id, email, raw_user_meta_data) values
  (:dcoach, 'adj-coach@adj.test', '{}'), (:duser, 'adj-athlete@adj.test', '{}'), (:dother, 'adj-other@adj.test', '{}');

set role authenticated;
set request.jwt.claim.sub = :dcoach;
select public.complete_onboarding('personal_trainer', 'Adjust Coach');
insert into public.athletes (id, owner_coach_id, full_name) values (:dath, :dcoach, 'Adjust Athlete');
insert into public.day_adjustments (athlete_id, day) values (:dath, current_date);
select tests.check((select volume_pct from public.day_adjustments where athlete_id = :dath) = 67, 'the coach sets "go lighter" for today (two thirds of the volume by default)');
select tests.throws(format($$insert into public.day_adjustments (athlete_id, day, volume_pct) values (%L, current_date + 1, 10)$$, :dath)) as too_low \gset
select tests.check(:'too_low'::boolean, 'a lighter day keeps at least 30% of the volume');
select tests.throws(format($$insert into public.day_adjustments (athlete_id, day) values (%L, current_date)$$, :dath)) as dup \gset
select tests.check(:'dup'::boolean, 'one adjustment per athlete per day');
reset role;
set p360.allow_link = 'on';
update public.athletes set user_id = :duser where id = :dath;
reset p360.allow_link;

set role authenticated;
set request.jwt.claim.sub = :duser;
select public.complete_onboarding('athlete', 'Adjust Athlete');
select tests.check((select count(*) from public.day_adjustments where athlete_id = :dath) = 1, 'the athlete sees their own adjustment');
select tests.throws(format($$insert into public.day_adjustments (athlete_id, day) values (%L, current_date + 2)$$, :dath)) as self_ins \gset
select tests.check(:'self_ins'::boolean, 'the athlete cannot set an adjustment for themselves');
select tests.check(tests.affected(format($$delete from public.day_adjustments where athlete_id = %L$$, :dath)) = 0, 'nor remove the coach''s');

set request.jwt.claim.sub = :dother;
select public.complete_onboarding('personal_trainer', 'Other Coach');
select tests.check((select count(*) from public.day_adjustments where athlete_id = :dath) = 0, 'another coach sees nothing');
select tests.throws(format($$insert into public.day_adjustments (athlete_id, day) values (%L, current_date + 3)$$, :dath)) as other_ins \gset
select tests.check(:'other_ins'::boolean, 'and cannot set one');

set request.jwt.claim.sub = :dcoach;
select tests.check(tests.affected(format($$delete from public.day_adjustments where athlete_id = %L$$, :dath)) = 1, 'the coach can undo it');
reset role;
