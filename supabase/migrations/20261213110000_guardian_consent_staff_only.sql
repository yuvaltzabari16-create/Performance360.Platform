-- Parent / guardian consent can only be recorded by the athlete's staff.
--
-- Before: the athlete could tick the consent box on their own profile (source 'athlete_declared'),
-- and could also write guardian_consent_source = 'staff_recorded' directly through the API, because
-- nothing checked who was writing it. A minor could record their own parent's consent.
--
-- Now, on insert or update by a signed-in user:
--   * recording or changing consent needs a professional link to the athlete (or the coach creating
--     the record, or a platform admin), never the athlete's own account;
--   * the source must be 'staff_recorded' and the time is set by the database;
--   * withdrawing consent (clearing both fields) stays open to anyone who can edit the record.
-- Rows already marked 'athlete_declared' are left as they are; the app no longer counts them as consent.
-- Server-side jobs without a signed-in user (auth.uid() is null) are not affected.

create or replace function public.athletes_guard_consent()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'UPDATE'
     and new.guardian_consent_at is not distinct from old.guardian_consent_at
     and new.guardian_consent_source is not distinct from old.guardian_consent_source then
    return new;
  end if;
  if new.guardian_consent_at is null and new.guardian_consent_source is null then
    return new; -- withdrawn, or never given
  end if;
  if new.user_id = auth.uid()
     or not (public.is_platform_admin()
             or (tg_op = 'INSERT' and new.owner_coach_id = auth.uid())
             or (tg_op = 'UPDATE' and public.is_athlete_professional(new.id))) then
    raise exception 'guardian consent can only be recorded by the athlete''s staff' using errcode = '42501';
  end if;
  if new.guardian_consent_source is distinct from 'staff_recorded' then
    raise exception 'guardian consent must be recorded as staff_recorded' using errcode = '22023';
  end if;
  new.guardian_consent_at := now();
  return new;
end $$;
revoke execute on function public.athletes_guard_consent() from public, anon, authenticated;

create trigger athletes_guard_consent before insert or update on public.athletes
  for each row execute function public.athletes_guard_consent();
