-- "Go lighter today": a coach's adjustment to one athlete's training on one day.
-- The planned session is shared by everyone on the program, so it is never edited; the athlete's view of that
-- day's sessions is scaled instead (fewer sets, lighter load, effort capped). One row per athlete per day.
create table if not exists public.day_adjustments (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athletes (id) on delete cascade,
  day date not null,
  kind text not null default 'lighter' check (kind in ('lighter')),
  -- Share of the planned volume to keep, in percent.
  volume_pct int not null default 67 check (volume_pct between 30 and 100),
  note text check (note is null or char_length(note) <= 500),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (athlete_id, day)
);
create index if not exists day_adjustments_athlete_day_idx on public.day_adjustments (athlete_id, day desc);
alter table public.day_adjustments enable row level security;

-- Staff who work with the athlete read and write; the athlete reads their own.
create policy day_adj_select on public.day_adjustments for select to authenticated
  using (public.is_athlete_professional(athlete_id) or public.is_own_athlete_record(athlete_id));
create policy day_adj_insert on public.day_adjustments for insert to authenticated
  with check (public.is_athlete_professional(athlete_id) and created_by = (select auth.uid()));
create policy day_adj_update on public.day_adjustments for update to authenticated
  using (public.is_athlete_professional(athlete_id))
  with check (public.is_athlete_professional(athlete_id) and created_by = (select auth.uid()));
create policy day_adj_delete on public.day_adjustments for delete to authenticated
  using (public.is_athlete_professional(athlete_id));

-- Same restrictive rules as every other athlete table: two-step verification and no writes while deactivated.
create policy mfa_required on public.day_adjustments as restrictive for all to authenticated
  using (public.mfa_ok()) with check (public.mfa_ok());
create policy account_active_insert on public.day_adjustments as restrictive for insert to authenticated with check (public.account_active());
create policy account_active_update on public.day_adjustments as restrictive for update to authenticated using (public.account_active());
create policy account_active_delete on public.day_adjustments as restrictive for delete to authenticated using (public.account_active());
-- And the billing lock (only active when billing is switched on, see 20261213200000_billing_hardening).
create policy billing_lock_insert on public.day_adjustments as restrictive for insert to authenticated with check ((select public.billing_write_ok()));
create policy billing_lock_update on public.day_adjustments as restrictive for update to authenticated using ((select public.billing_write_ok()));
create policy billing_lock_delete on public.day_adjustments as restrictive for delete to authenticated using ((select public.billing_write_ok()));

grant select, insert, update, delete on public.day_adjustments to authenticated;
