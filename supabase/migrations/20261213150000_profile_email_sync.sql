-- Keep profiles.email equal to the sign-in address. It was copied once at sign-up, so after an email change
-- notifications, invitations and the account-deletion check kept using the old address.

create or replace function public.sync_profile_email()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.email is not null and new.email is distinct from old.email then
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end $$;

revoke execute on function public.sync_profile_email() from public, anon, authenticated;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row execute function public.sync_profile_email();

-- Accounts whose address already changed.
update public.profiles p set email = u.email
  from auth.users u
 where u.id = p.id and u.email is not null and p.email is distinct from u.email;
