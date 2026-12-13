-- After a confirmed email change, the profile (used for notifications) has the new address.

\set euser '''38380000-0000-0000-0000-000000000001'''
insert into auth.users (id, email, raw_user_meta_data) values (:euser, 'old-address@sync.test', '{}');
select tests.check((select email from public.profiles where id = :euser) = 'old-address@sync.test', 'the profile starts with the sign-up address');
update auth.users set email = 'new-address@sync.test' where id = :euser;
select tests.check((select email from public.profiles where id = :euser) = 'new-address@sync.test', 'an email change reaches the profile');
update auth.users set raw_user_meta_data = '{"x": 1}' where id = :euser;
select tests.check((select email from public.profiles where id = :euser) = 'new-address@sync.test', 'other account changes leave it alone');
