-- Upload limits: per day, per record and total size. Limits are lowered through app_settings for the test.

\set lcoach '''46460000-0000-0000-0000-000000000001'''
\set lath   '''46460000-0000-0000-0000-0000000000a1'''

insert into auth.users (id, email, raw_user_meta_data) values (:lcoach, 'limits-coach@lim.test', '{}');
insert into public.app_settings (key, value) values ('attachments_per_day', '3'), ('attachments_per_record', '2'), ('attachments_total_mb', '1')
  on conflict (key) do update set value = excluded.value;

set role authenticated;
set request.jwt.claim.sub = :lcoach;
select public.complete_onboarding('personal_trainer', 'Limits Coach');
insert into public.athletes (id, owner_coach_id, full_name) values (:lath, :lcoach, 'Limits Athlete');

select public.add_attachment('athlete', :lath, :lath, 'one.txt', 'a'::bytea);
select public.add_attachment('athlete', :lath, :lath, 'two.txt', 'b'::bytea);
select tests.throws(format($$select public.add_attachment('athlete', %L, %L, 'three.txt', 'c'::bytea)$$, :lath, :lath)) as per_record \gset
select tests.check(:'per_record'::boolean, 'a record takes no more files than the limit');

select public.add_attachment('test', :lath, :lath, 'three.txt', 'c'::bytea);
select tests.throws(format($$select public.add_attachment('test', %L, %L, 'four.txt', 'd'::bytea)$$, :lath, :lath)) as per_day \gset
select tests.check(:'per_day'::boolean, 'a person uploads no more files a day than the limit');

reset role;
update public.app_settings set value = '100' where key in ('attachments_per_day', 'attachments_per_record');
set role authenticated;
set request.jwt.claim.sub = :lcoach;
select tests.throws(format($$select public.add_attachment('test', %L, %L, 'big.txt', convert_to(repeat('x', 1048576), 'UTF8'))$$, :lath, :lath)) as total \gset
select tests.check(:'total'::boolean, 'total storage per person is capped');
select tests.check((select count(*) from public.attachments where uploaded_by = :lcoach) = 3, 'only the allowed files were stored');
select tests.check(public.add_attachment('test', :lath, :lath, 'small.txt', 'e'::bytea) is not null, 'small files still fit under the size cap');
reset role;
delete from public.app_settings where key like 'attachments_%';
