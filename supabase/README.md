# Supabase: migrations and tests

- `migrations/` — the schema history, applied in file-name order. **Never edit a migration that has been
  applied anywhere; add a new file.** A fresh database built from these files must equal production.
- `sql-tests/` — SQL tests (`*_test.sql`) that run after the migrations in a throwaway Postgres:
  `npm run test:db`. They prove who can and cannot read or write each kind of data. Add one for every change
  to tables, policies or functions.
- `manual/` — SQL that must be run by a person in the Supabase SQL editor. Today:
  `pending_delete_functions.sql` (functions containing a `DELETE`, which the assistant's database connection
  cannot confirm). Run it once, then remove it from this list in `docs/KNOWN-ISSUES.md`.
- `data/` — generated reference data (exercise library) used by the generator scripts in `scripts/`.

## Conventions

- Timestamped names `YYYYMMDDHHMMSS_topic.sql`. Applied migrations on the live project carry the time they
  were applied, so repo names are aligned with them when that differs.
- Every table: `enable row level security` in the same migration (an event trigger also enforces it), explicit
  policies, `revoke insert, update, delete … from anon, authenticated` when writes go through functions.
- Two-step verification: every table with athlete, training, health or team data also gets
  `create policy mfa_required … as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok())`
  (see `20261213120000_mfa_in_database`). `sql-tests/35_mfa_test.sql` fails when a table is missing it.
- Functions: `security definer set search_path = public, pg_temp`, `revoke execute … from public, anon`,
  `grant execute … to authenticated` only for what the app calls. Internal helpers get no grant.
- Table names must not collide with objects on the live project: check `list_tables` first (the project also
  holds tables from another prototype, e.g. `messages`, which is why ours is `direct_messages`).

## Live project status (15 migrations applied)

| Migration | Live |
| --- | --- |
| core, reference_data, training_functions, hardening, exercise_library, teams | applied |
| messages_return_to_play, revoke_rls_auto_enable_execute | applied (written by another session; not in this repo) |
| injuries, role_scoping, gps, director_and_messages, role_access_v2, attachments_and_physio_gps, consent_and_minors | applied (repo file names carry the live version numbers) |
| `delete_account` (`delete_my_account`) | **pending: run `manual/pending_delete_functions.sql`** |
| wearables | applied; the feature was removed from the app (ADR 0007) and the tables are unused |
| `delete_gps_session`, `remove_attachment`, `wearable_erase_data` | **pending: same file** |
| `20261213100000_removed_staff_access` (audit fix) | **pending: review, then apply** |
| `20261213110000_guardian_consent_staff_only` (audit fix) | **pending: review, then apply** |
| `20261213120000_mfa_in_database` (audit fix) | **pending: review, then apply; test a sign-in with two-step verification right after** |
| `20261213130000_keep_logged_training` (audit fix) | **pending: review, then apply** |
| `20261213140000_exercise_library_fixes` (audit fix) | **pending: review, then apply** |
| `20261213150000_profile_email_sync` (audit fix) | **pending: review, then apply** |
| `20261213160000_org_code_links_roster` (audit fix) | **pending: review, then apply** |
| `20261213170000_staff_see_assigned_programs` (audit fix) | **pending: review, then apply** |
| `20261213180000_coach_feedback_staff_only` (audit fix) | **pending: review, then apply** |
| `20261213190000_deactivation_pauses_access` (audit fix) | **pending: review, then apply** |
| `20261213200000_billing_hardening` (audit fix) | **pending: review, then apply** (and deploy the app right after: the webhook sends the event time) |
| `20261213210000_app_today` (audit fix) | **pending: review, then apply** (after `20261213200000`, which creates `app_settings`) |
| `20261214100000_attachment_limits` (audit fix) | **pending: review, then apply** (after `20261213200000`, which creates `app_settings`) |
| `20261214110000_login_throttle` (audit follow-up) | **pending: review, then apply** (the app works without it; sign-in limits start once it is applied) |
| `20261214120000_rls_performance` (performance advisor) | **pending: review, then apply** (rewrites access rules in place and adds indexes; no change in who sees what) |
| `20261214130000_no_anonymous_roles` (security advisor) | **pending: review, then apply** (the academy app is not affected: it never sets a role on profiles) |
| `20261216100000_day_adjustments` ("go lighter today") | **pending: review, then apply.** Until then the button shows an error and everything else on the home screen works as before |
