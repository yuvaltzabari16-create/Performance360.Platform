-- Upload limits (external audit, ⚪ "limit how many files a user can upload").
--
-- Each file was already capped at 5 MB, but nothing capped how many. A trigger on public.attachments now
-- refuses an upload when the uploader has reached:
--   * 50 files in the last 24 hours            (app_settings 'attachments_per_day')
--   * 200 MB of files in total                 (app_settings 'attachments_total_mb')
--   * 20 files on one record (message, injury…) (app_settings 'attachments_per_record')
-- The numbers can be changed without a migration by inserting the key into public.app_settings.
-- The error message starts with 'upload limit' so the app can show a friendly text.

create or replace function public.attachment_limit(p_key text, p_default integer)
returns integer language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  return coalesce((select value::integer from public.app_settings where key = p_key), p_default);
exception when others then
  return p_default;
end $$;
revoke execute on function public.attachment_limit(text, integer) from public, anon, authenticated;

create or replace function public.attachments_enforce_limits()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_by uuid := coalesce(new.uploaded_by, auth.uid());
begin
  if v_by is null then return new; end if;
  -- One upload at a time per person, so two parallel uploads cannot both slip under the limit.
  perform pg_advisory_xact_lock(hashtext('attachments:' || v_by::text));

  if (select count(*) from public.attachments where uploaded_by = v_by and created_at > now() - interval '24 hours')
       >= public.attachment_limit('attachments_per_day', 50) then
    raise exception 'upload limit: too many files today' using errcode = 'P0001';
  end if;
  if (select coalesce(sum(size_bytes), 0) from public.attachments where uploaded_by = v_by) + new.size_bytes
       > public.attachment_limit('attachments_total_mb', 200)::bigint * 1024 * 1024 then
    raise exception 'upload limit: storage full' using errcode = 'P0001';
  end if;
  if (select count(*) from public.attachments where kind = new.kind and ref_id = new.ref_id)
       >= public.attachment_limit('attachments_per_record', 20) then
    raise exception 'upload limit: too many files on this item' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.attachments_enforce_limits() from public, anon, authenticated;

drop trigger if exists attachments_enforce_limits on public.attachments;
create trigger attachments_enforce_limits before insert on public.attachments
  for each row execute function public.attachments_enforce_limits();
