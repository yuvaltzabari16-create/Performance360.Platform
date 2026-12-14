-- Anonymous sign-ins cannot open a Performance360 account (Supabase security advisor, 14 December 2026).
--
-- This Supabase project also serves the academy app, which uses anonymous sign-in. An anonymous session counts
-- as "authenticated", so with the public API it could call complete_onboarding / create_organization and get a
-- Performance360 role without an email address, the sign-up form or its bot check. Every Performance360 action
-- needs a role, so refusing to give one to an anonymous session closes all of these paths at once.
-- Existing accounts and the academy app's own tables are not affected.

create or replace function public.profiles_block_anonymous_role()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.role is not null and new.role is distinct from old.role
     and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'not allowed: sign up with an email address first' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.profiles_block_anonymous_role() from public, anon, authenticated;

drop trigger if exists profiles_block_anonymous_role on public.profiles;
create trigger profiles_block_anonymous_role before update of role on public.profiles
  for each row execute function public.profiles_block_anonymous_role();
