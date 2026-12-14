-- Sign-in attempt limit: per email+address, per email, reset on success, and closed to browsers.

select tests.check(public.login_allowed('Runner@Example.com', '198.51.100.1'), 'a fresh email may sign in');
select public.login_failed('runner@example.com', '198.51.100.1') from generate_series(1, 4);
select tests.check(public.login_allowed('runner@example.com', '198.51.100.1'), 'four wrong passwords are still allowed');
select public.login_failed(' RUNNER@example.com', '198.51.100.1');
select tests.check(not public.login_allowed('runner@example.com', '198.51.100.1'), 'the fifth locks that email from that address');
select tests.check(public.login_allowed('runner@example.com', '198.51.100.2'), 'the same email from another address still may');
select tests.check(public.login_allowed('other@example.com', '198.51.100.1'), 'another email from the same address still may');

select public.login_succeeded('runner@example.com', '198.51.100.2');
select public.login_failed('spread@example.com', '203.0.113.' || g) from generate_series(1, 30) g;
select tests.check(not public.login_allowed('spread@example.com', '203.0.113.200'), 'thirty wrong passwords from many addresses lock the email');

update public.login_throttle set window_start = now() - interval '16 minutes';
select tests.check(public.login_allowed('spread@example.com', '203.0.113.200'), 'the lock ends after 15 minutes');
select public.login_failed('runner@example.com', '198.51.100.1');
select tests.check((select failures from public.login_throttle where key = (public.login_throttle_keys('runner@example.com', '198.51.100.1'))[2]) = 1, 'an old window starts again from one');

select public.login_failed('ok@example.com', '198.51.100.9') from generate_series(1, 3);
select public.login_succeeded('ok@example.com', '198.51.100.9');
select tests.check((select failures from public.login_throttle where key = (public.login_throttle_keys('ok@example.com', '198.51.100.9'))[2]) = 0, 'a correct password clears the count');

select tests.check(not exists (select 1 from public.login_throttle where key like '%example.com%'), 'emails are stored only as hashes');

set role anon;
select tests.throws($$select public.login_allowed('x@example.com', '1.1.1.1')$$) as anon_call \gset
select tests.check(:'anon_call'::boolean, 'a browser cannot call the functions');
select tests.throws($$select * from public.login_throttle$$) as anon_read \gset
select tests.check(:'anon_read'::boolean, 'nor read the table');
reset role;
