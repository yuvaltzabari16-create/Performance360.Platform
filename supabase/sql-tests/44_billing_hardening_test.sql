-- Billing: an older Stripe event never overrides a newer one, and a locked team cannot change data when
-- billing is switched on (reading stays possible for the data download).

\set bdir  '''44440000-0000-0000-0000-000000000001'''
\set bhead '''44440000-0000-0000-0000-000000000002'''
\set bpt   '''44440000-0000-0000-0000-000000000003'''
insert into auth.users (id, email, raw_user_meta_data) values
  (:bdir, 'b-dir@bill.test', '{}'), (:bhead, 'b-head@bill.test', '{}'), (:bpt, 'b-pt@bill.test', '{}');

set role authenticated;
set request.jwt.claim.sub = :bdir;
select public.create_organization('Bill FC', null, 'Bea Director') as borg \gset
select public.create_staff_invite('head_coach') as binv \gset
set request.jwt.claim.sub = :bhead;
select public.join_organization(:'binv', 'Ben Head');
set request.jwt.claim.sub = :bpt;
select public.complete_onboarding('personal_trainer', 'Pia Private');
reset role;

-- ----- event order --------------------------------------------------------------
set role service_role;
select public.billing_apply(:'borg'::uuid, 'cus_b', 'sub_b', 'pro', 'active', now() + interval '30 days', now()) as e_new \gset
select public.billing_apply(null, 'cus_b', 'sub_b', null, 'canceled', null, now() - interval '1 hour') as e_old \gset
reset role;
select tests.check(:'e_new' = 'applied', 'the newer event is stored');
select tests.check(:'e_old' = 'stale', 'an older event that arrives later is ignored');
select tests.check((select status from public.org_subscriptions where org_id = :'borg') = 'active', 'so the subscription stays active');
set role service_role;
select public.billing_apply(null, 'cus_b', 'sub_b', null, 'canceled', null, now() + interval '1 minute') as e_later \gset
reset role;
select tests.check((select status from public.org_subscriptions where org_id = :'borg') = 'canceled', 'a genuinely newer event still applies');

-- ----- lock --------------------------------------------------------------------
-- Access has ended (canceled). Billing not switched on: nothing is blocked.
set role authenticated;
set request.jwt.claim.sub = :bhead;
insert into public.training_programs (title) values ('Before Lock');
select tests.check((select count(*) from public.training_programs where title = 'Before Lock') = 1, 'with billing off, an ended subscription blocks nothing');
reset role;

insert into public.app_settings (key, value) values ('billing_required', 'on');
set role authenticated;
set request.jwt.claim.sub = :bhead;
select tests.throws($$insert into public.training_programs (title) values ('After Lock')$$) as locked_insert \gset
select tests.check(:'locked_insert'::boolean, 'with billing on, a locked team cannot add data');
select tests.check(tests.affected($$update public.training_programs set title = 'Renamed' where title = 'Before Lock'$$) = 0, 'or change it');
select tests.check((select count(*) from public.training_programs where title = 'Before Lock') = 1, 'but can still read it, for the data download');
set request.jwt.claim.sub = :bpt;
insert into public.training_programs (title) values ('Private Coach Program');
select tests.check((select count(*) from public.training_programs where title = 'Private Coach Program') = 1, 'a coach who is not on a team is not affected');
reset role;

-- Paying again lifts the lock.
set role service_role;
select public.billing_apply(null, 'cus_b', 'sub_b', null, 'active', now() + interval '30 days', now() + interval '2 minutes');
reset role;
set role authenticated;
set request.jwt.claim.sub = :bhead;
insert into public.training_programs (title) values ('After Paying');
select tests.check((select count(*) from public.training_programs where title = 'After Paying') = 1, 'after paying, the team can work again');
reset role;
delete from public.app_settings where key = 'billing_required';

-- Signed-in people cannot read or change the deployment switches.
set role authenticated;
set request.jwt.claim.sub = :bhead;
select tests.throws($$select * from public.app_settings$$) as read_settings \gset
select tests.check(:'read_settings'::boolean, 'nobody signed in can read app_settings');
select tests.throws($$insert into public.app_settings (key, value) values ('billing_required', 'off')$$) as write_settings \gset
select tests.check(:'write_settings'::boolean, 'or switch billing off');
reset role;
