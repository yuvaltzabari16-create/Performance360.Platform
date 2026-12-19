-- "Today" follows the app's time zone (default Asia/Jerusalem), not UTC.

select tests.check(public.app_time_zone() = 'Asia/Jerusalem', 'the default zone is Israel');
select tests.check(public.app_today() = (now() at time zone 'Asia/Jerusalem')::date, 'today is the date in Israel');
insert into public.app_settings (key, value) values ('time_zone', 'Not/AZone');
select tests.check(public.app_time_zone() = 'Asia/Jerusalem', 'an unknown zone name falls back to the default');
update public.app_settings set value = 'Pacific/Kiritimati' where key = 'time_zone';
select tests.check(public.app_today() = (now() at time zone 'Pacific/Kiritimati')::date, 'the zone can be changed in app_settings');
delete from public.app_settings where key = 'time_zone';
select tests.check((select column_default from information_schema.columns where table_schema = 'public' and table_name = 'readiness_entries' and column_name = 'entry_date') like '%app_today()%', 'a check-in without a date is dated in the app''s zone');
select tests.check(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosrc ilike '%current_date%'), 'no database function uses the server''s UTC date');
