# Changelog

All notable changes, newest first. Format: [Keep a Changelog](https://keepachangelog.com), grouped by theme.
The product has not been released publicly yet, so everything is under *Unreleased*.

## Unreleased

### Added (Today's calls, December 2026)
- **Today's calls** is the coach's home. Every athlete gets one call for the day: *Talk first*, *Go lighter*, *Good to go* or *No check-in*. Each call shows the facts behind it (pain and the athlete's note, a score clearly below the athlete's own usual, short or poor sleep, high fatigue, soreness or stress, workload above 1.5, an injury in rehab). Rules in `src/lib/decision.ts`, with tests. It is a prompt, not a diagnosis, and nothing is estimated: every input is a row the coach can already read.
- One-tap follow-ups: "Ask to talk" sends a fixed message to that athlete, and "Remind N to check in" messages everyone who hasn't checked in yet (up to 60). All of them go through the same `send_message` permission check as the messages page.
- **20-second check-in** on the athlete's home: four questions as large tap targets plus pain, with sleep hours and notes one tap away. After sending, the athlete stays on the home screen and sees a streak of consecutive check-in days.
- The coach's readiness table shows the same call and reasons, sorted by call, so the two screens never disagree.

- **"Make today lighter" changes the workout, not just a message.** One tap records a lighter day for that athlete (migration `20261216100000_day_adjustments`, with its own SQL test). The athlete's sessions for that day show the planned exercises already adjusted: two thirds of the sets (at least one), about 10% less weight, effort capped at RPE 7 / 3 reps in reserve, shorter conditioning and sprints; warm-up and cool-down stay as planned. The shared plan is never edited. The athlete sees a note on the workout and a "Lighter today" badge on their home, gets a message if they have an account, and the coach can undo it the same day. Rules in `src/lib/lighten.ts`, with tests.
- The athlete page opens with today's call for that athlete, its reasons, and the same lighter-day control.

- **Team board on Testing**: the coach's testing page opens with a table of athletes by the most-used tests: each athlete's latest result, the change from their previous test (green when it is better for that test: higher jump, faster sprint) and a star on the best result on the board. Both-sides results only, so left and right never mix. Rules in `src/lib/test-board.ts`, with tests. The list of recent results stays below it, shorter, and the method column only appears when a result has one.

### Changed (Today's calls)
- The readiness-flags card and the workload alerts card on the coach's home are folded into Today's calls. Low workload is still shown on the GPS page.
- A training program opens with the program itself; its files box moved to the bottom of the page.
- The coach's home no longer shows a check-ins tile (the count is in Today's calls), and on phones the header shortcuts are left to the "+" button so today's calls come first.

### Changed (design: livelier screens, December 2026)
- Dashboard tiles have an icon, a number that counts up as the page opens, and a progress bar for today's check-ins.
- Cards and tiles rise in one after another; list rows react to the pointer. "Reduce motion" turns all of it off.
- Greeting follows the time of day, with today's date under it.
- Dates read as people say them ("Today", "Yesterday", "Nov 30") on the dashboards and the athlete page.
- Avatars next to athletes in the readiness and recent-test lists.
- Trend charts have a soft fill under the line, and grid and tooltip colours that follow light and dark.
- Athlete home: a stronger "today's workout" card (it was white in dark mode), and only the next session has a solid button.
- The same treatment on training, testing, readiness, GPS and injuries: friendly dates, avatars in the recent-tests table, and rows that react to the pointer. Table headers are no longer all capitals.
- Calendar: English workout names in the Hebrew calendar are cut at the end of the name, and the full name shows on hover.
- Chart axes show at most two decimals (readiness showed 3.9566…).
- "Wellness index" is now called "Readiness score" ("מדד מוכנות"), the same name as the screen it lives on. The calculation is unchanged.

### Fixed (external audit, December 2026)
- **Two-step verification enforced by the database**: for an account with a verified second factor, athlete, training, health and team data can only be read or changed with a token from after the code was entered (aal2). Before, only the app's pages checked it, so a stolen password was enough to call the API directly. Migration `20261213120000_mfa_in_database`.
- **Logged training is never deleted with the plan**: deleting an exercise, a session, a program, or a coach deleting their account used to delete what athletes had already logged. Completions and exercise logs now keep the session and exercise names and stay in the athlete's history and data export. Migration `20261213130000_keep_logged_training`.
- **Removed staff lose access**: removing someone from a team now also ends their personal link to every athlete on the team's roster, so they can no longer read athletes they added themselves (or new injuries). Their private clients are unaffected. Migration `20261213100000_removed_staff_access`.
- **Parental consent can't be self-recorded**: only the athlete's staff can record a parent or guardian's consent, always as "recorded by staff", with the time set by the database. An athlete can no longer tick it on their own profile or write the fields directly; they see who records it instead. Older "declared by the athlete" records no longer count as consent, so those minors are flagged again for staff. Migration `20261213110000_guardian_consent_staff_only`. Check with a lawyer what counts as valid consent; a parent-email confirmation link is a possible next step.
- **Workout generator, "avoid" wins**: an area named after an avoid word ("avoid the knee", "להימנע מהברך") is left out of every session type, rehab included. Keywords match whole words with Hebrew prefixes ("גבוהה" is not "גב", "משקל" is not "קל"). The preview lists how the request was read before the coach adds it.
- **Workout generator, medical conditions and age**: a request that names a medical condition (high blood pressure, pregnancy, a heart condition, diabetes, osteoporosis, epilepsy, concussion) is not generated; the coach is told it needs a doctor's clearance. Under-16s get beginner level without barbell or Olympic lifts.
- **Hebrew sign-in pages** no longer scroll sideways on phones (the bot-trap field was pushed 10,000px off-screen, which widens right-to-left pages).
- **Large groups: every row is counted**: the API returns at most 1,000 rows per request, so in a large group the dashboard, calendar, readiness, testing, assistant and CSV/JSON exports silently stopped at 1,000. They now read page by page (1,000 at a time, in a stable order) until the end.
- **No false "high load" for new athletes**: the workload ratio waits for 28 days of history instead of 14.
- **Sign-in redirect stays on this site**: a link like `/login?next=/%09/evil.com` could send someone to another site after signing in, because browsers drop tabs and read `\` as `/`. The return address is now resolved the way a browser would and used only if it stays on this site.
- **Workout content**: a leg session now warms up the legs (or the whole body), not the neck or elbows, and the library has general warm-ups (jog, skips, leg swings, inchworm and more; no videos yet). Shoulder rehab no longer includes post-op knee drills. Beginners get entry-level jumps, and when no exercise fits a planned part, the coach is told instead of it being left out silently. Weighted and barbell exercises tagged "bodyweight" (e.g. the deadlift) no longer show up in no-equipment sessions, and chest flys are listed as chest. Migration `20261213140000_exercise_library_fixes`. A coach should still review the library.
- **Account management**: after an email change, notifications go to the new address (the profile kept the old one). People who sign in with Google or an email code, and have no password, can now delete their account with a one-time code sent to their email. Migration `20261213150000_profile_email_sync`. The account-deletion function itself still needs `supabase/manual/pending_delete_functions.sql` run once on the live project (see docs/KNOWN-ISSUES.md).
- **No duplicate athlete on joining a team**: an athlete the staff added before they signed up, who then joins with the team code, is linked to that record (same email) instead of appearing twice; their own consent replaces the staff entry. Migration `20261213160000_org_code_links_roster`.
- **Staff can open an athlete's program**: a physiotherapist (or any staff member or collaborator who works with the athlete) saw that the athlete had a program but could not open it. They can now read it; only its author can change it. Migration `20261213170000_staff_see_assigned_programs`.
- **Coach feedback is the coach's**: an athlete could write or change the coach feedback on their own logged workout. Only staff who work with the athlete can now. Migration `20261213180000_coach_feedback_staff_only`.
- **Assistant, "How do I export my data?"**: an athlete asking this got a summary of their numbers (because of "my data") instead of the export instructions. How-to questions (export, download, delete, "how do I") now go to the help topics, and the export topic wins over privacy, in English and Hebrew.
- **"Deactivate account" pauses the account**: it used to only mark the profile, so a deactivated coach kept reading and changing athletes' data. Now staff access to athletes stops and nothing can be changed; the person can still read their own things, download their data and delete the account. Support reactivates by clearing the flag. Migration `20261213190000_deactivation_pauses_access`.
- **GPS import, athletes with the same name**: two roster athletes with the same name were matched to one record, so one got the other's data. Such names are now left out of the import with a message asking to tell them apart; the whole roster is read (not just the first 500).
- **Billing, before charging money**: an older Stripe event that arrives late no longer overrides a newer one (e.g. an old "canceled" after a renewal). The team id in the payment link is signed, so editing it in the address bar no longer attaches a payment to another team. When billing is switched on, a team whose trial or subscription has ended can no longer change data through the database either, not only on screen; reading stays open for the data export. Migration `20261213200000_billing_hardening`; see docs/DEPLOYMENT.md for the one-line switch.
- **"Today" in Israel time, not London/UTC**: between midnight and 02:00 (03:00 in summer) the app dated check-ins, logged workouts, injuries and tests as yesterday. One helper (`src/lib/today.ts`) and one database function (`public.app_today()`) now decide today's date, in Asia/Jerusalem by default (`APP_TIME_ZONE` and `app_settings` 'time_zone' to change it). Migration `20261213210000_app_today`.
- **Phone layout**: on the home page the "Sign in" button ran off the screen at phone width (in English, and in Hebrew too); the header controls now wrap under the logo, and a decorative glow no longer widens the page. In the calendar on a phone, workout names were cut to two letters; each day now shows a coloured dot per workout (its status), and the day panel below lists the names in full.
- **Next.js 15.5.29** (security fixes), with eslint-config-next to match. `npm audit --omit=dev` reports no vulnerabilities.
- **Docs point to the Supabase project in use**: README and the deployment guide named the old, empty Singapore project; the live one is `bheprhssdyladsddalpy` (Frankfurt).
- **Bot guard key**: without `BOT_GUARD_SECRET`, form tokens were signed with the public Supabase anon key, so they could be forged. The fallback is now derived from the server-only service-role key, and a warning is logged if neither is set. Set `BOT_GUARD_SECRET` on the live site anyway.
- **"Too many requests" page**: when the request limit is hit, visitors now get a short page in their language (Hebrew right to left, or English), with how long to wait and a link home, instead of a blank page with one English line. The page carries its own strict CSP and no scripts.
- **Changing the password asks for the current one** unless you signed in within the last 10 minutes (for example through a reset link). The check runs on a separate, throwaway sign-in so the current session and its two-step level are untouched.
- **Upload limits**: each person can upload up to 50 files a day and 200 MB in total, and an item (message, injury, test…) holds up to 20 files. Enforced by a database trigger (migration `20261214100000_attachment_limits`); the numbers can be changed in `app_settings` without a migration. The app shows a clear message in Hebrew or English when a limit is reached.
- **Error messages people can act on**: database and sign-in errors are no longer shown as raw English text. A shared helper (`src/lib/errors.ts`) maps them to short messages in Hebrew or English (no access, already exists, missing details, too many attempts, password rules, connection problem…), and the raw text goes to the server log instead.
- **Built-in fitness tests in Hebrew**: on Hebrew screens the 19 built-in tests (CMJ, sprints, 505, Yo-Yo…) show Hebrew names and instructions (`src/lib/test-names.ts`). Tests a coach creates are shown as written. Exercise names stay in English for now.
- **Messages in links can no longer be forged**: the app signs each `?error=` / `?ok=` message it puts in a link, and the middleware removes a message whose signature is missing or wrong. Before, anyone could send a real link to the site that showed their own text (for example a fake "account locked, call this number") in the app's message box. The three sign-in link messages (Google unavailable, expired link, wrong login option) are now in Hebrew too.
- **Browser tests in CI**: a new CI job builds the app and runs the Playwright tests tagged `@public` (no database needed) on every pull request. The tests that need a real Supabase still run by hand.
- **Sign-in attempt limit in the database**: 5 wrong passwords for one email from one address in 15 minutes, or 30 from anywhere, pause sign-in for that email (migration `20261214110000_login_throttle`). Every server instance shares it. Emails and addresses are stored only as hashes. The high per-email number keeps strangers from locking someone out. Until the migration is applied, sign-in works as before.
- **Faster access rules**: following the Supabase performance advisor, 37 access rules now check the signed-in user once per query instead of once per row, and 13 missing indexes were added (migration `20261214120000_rls_performance`). Who can see what is unchanged; every access-rule test passes on the rewritten rules, and a new test keeps new rules in the fast form.
- **Anonymous sessions cannot open an account**: the Supabase project also serves the academy app, which uses anonymous sign-in. A trigger now refuses to give an anonymous session a Performance360 role, so nobody can skip the sign-up form, email and bot check through the API (migration `20261214130000_no_anonymous_roles`).
- **Automatic accessibility check**: the public pages (home, sign-in, sign-up, password reset, privacy, terms, accessibility statement) are checked with axe-core against WCAG 2.1 A/AA in Hebrew and English, light and dark, in CI. They pass; the logo is excluded because WCAG exempts logos from the contrast rule.

### Removed
- **Wearables**: the Wearables page and menu entry, WHOOP connection and mock, Fitbit / WHOOP file import, the daily WHOOP sync, the wearables card on the athlete page, the wearables CSV export, the assistant's recovery questions and the privacy-policy text about them are gone (ADR 0007). GPS import is unchanged. The database tables stay in place, unused, so no stored data is deleted.

### Changed
- **Live WHOOP is paused** until WHOOP responds to the developer application: the connect button is replaced by a "coming soon" note and the scheduled sync does nothing, even if keys are present, until `WHOOP_LIVE=1` is set. Importing a WHOOP or Fitbit export file is unaffected.
- **No outside AI service.** The workout generator and the chat assistant now run entirely inside the app. "Auto-build session" picks exercises from your own library by focus, region, level, equipment and injury area (English and Hebrew requests, "Another version" for variety) and prescribes sets, reps, rest and RPE from fixed templates. The assistant answers from a hand-written, role-specific knowledge base in English and Hebrew, declines to diagnose or clear anyone, and says plainly when it has no answer. `ANTHROPIC_API_KEY`, `AI_*` settings and the mock provider are gone; nothing you type leaves the app.
- **Assistant answers from your data.** Ask "show my workload / readiness / injuries / recovery" or "how am I doing" (athletes), or "who is at risk", "who has not checked in today", "which athletes have a high workload", "who is injured" (staff). Answers use the app's own thresholds and the rows the person's database permissions already allow (squad-scoped for coaches, wearables only when shared), say when there isn't enough data, and never diagnose or clear anyone.

### Added
- **Sign in with an email code**: "Email me a sign-in code" on the sign-in and sign-up pages (off until `NEXT_PUBLIC_EMAIL_CODE_LOGIN=1`; setup in docs/DEPLOYMENT.md section 2b). A one-time 6-digit code replaces the password; new addresses create an account, accept the terms and choose their account type. The role choice and two-step verification apply as for passwords.
- **Ready for Netlify**: `netlify.toml` plus two scheduled functions (`netlify/functions`) that run the daily notification-email and WHOOP jobs, and a Netlify setup section in docs/DEPLOYMENT.md.
- **Team subscriptions**: every team starts with a 14-day trial; payment happens on the payment provider's hosted page (Stripe Payment Link); a signed webhook records the subscription; the billing page shows the plan status and, for the director, the plans and a manage link. With `BILLING_REQUIRED=1`, a team whose trial and subscription ended can only open billing, settings and the data export. Setup in docs/DEPLOYMENT.md section 2c.
- **Sign in with Google**: a "Continue with Google" button on the sign-in and sign-up pages (off until `NEXT_PUBLIC_GOOGLE_LOGIN=1`; setup in docs/DEPLOYMENT.md). New Google accounts accept the terms and privacy policy first, then choose their account type; the "Sign in as" role choice and two-step verification apply to Google sign-ins as well. `NEXT_PUBLIC_PASSWORD_LOGIN=0` can hide the password form.
- **Settings, expanded**: grouped sections with a jump bar (profile, preferences, appearance, notifications, security, privacy and data, account). New: phone and job title, week start (Monday, Sunday or Saturday), 12 or 24-hour clock, the page to open after sign-in, text size, reduce motion, change email, consent record, wearable-sharing shortcut and a JSON export button next to the CSV downloads.
- **Professional icons**: text symbols and emoji (stars, arrows, check marks, play signs) are replaced by one set of outline icons in the app.
- **Quick actions**: a "+" tab in the phone tab bar and a "Quick actions" button in the sidebar open a sheet of one-tap actions for the role (add athlete, record a test, new program, log an injury, message, import GPS, daily check-in, ...). Only actions the login may do appear.
- **Dark mode and iOS design**: Auto / Light / Dark appearance (Settings, sidebar and sign-in pages; remembered, no flash) with the green kept in both; iOS-style large titles, grouped inset cards, translucent material bars, springy press feedback, switch toggles, tinted buttons and an iOS-style bottom tab bar with a "Menu" sheet on phones.
- **Director menu**: overview, athletes, squads, training schedule, injuries, messages, GPS and settings (plus My Team for invitations). Testing, readiness and wearables are removed from the director.
- **Professional consultant**: the chat assistant for every role now consults on sport science, training, load, rehabilitation principles and running a department (role-specific expertise, longer answers, Markdown formatting, copy button). Still no diagnosis and no clearance to play.
- **Exercise videos**: learning player with captions where available, looping, no end-screen suggestions and slow-motion speed buttons; cues as numbered steps and common mistakes as warnings.
- **New look**: soft light backdrop with green glow, floating rounded cards, a floating light sidebar with initials avatars, pill badges, gradient buttons, larger headings and a product preview on the landing page, in the Performance360 green. Styled from shared components, so every page follows.
- **Email notifications**: people who turn on email notifications get a daily email copy of new notifications (Resend; optional, needs `RESEND_API_KEY`, `MAIL_FROM`, `CRON_SECRET` and the service-role key). Hebrew mails are right to left; links stay inside the app.
- **Squads**: the director and head of performance split the roster into squads and assign coaches. A head coach or assistant coach then sees only the athletes of their squads (database-enforced, including roster lists, GPS, injuries, wearables and notifications). Teams without squads behave as before.
- **Staff alerts**: coach, physiotherapist and head-of-performance dashboards flag high or low workload ratio and low shared recovery.
- **Data export**: CSV downloads (athletes, tests, injuries, GPS, readiness, wearables) from the relevant pages and from Settings, limited to what the signed-in person can already see; spreadsheet formulas are defused.
- **Settings**: notification categories (injuries, messages, plans, team, connections), sign out on all devices, and a download hub.
- **Role logins**: choosing a login shows what it opens and where to sign up; dashboards and shortcuts differ for the physiotherapist and the head of performance.
- **Scheduled WHOOP sync**: optional daily job (`vercel.json`, needs `CRON_SECRET` and `SUPABASE_SERVICE_ROLE_KEY`) through service-only database functions.
- **Uploads**: file content is checked against its type; renamed programs and mismatched files are refused (a plausibility check, not a virus scan).
- **Workload ratio**: the GPS page shows each athlete's 7-day load against their 28-day weekly average, flags ratios above 1.5 or below 0.8, and says "not enough history" under two weeks of data. Staff only.
- **AI chat assistant**: a floating help panel for every role (director, head coach, head of performance, physiotherapist, team staff, personal trainer, athlete) that explains how to use the app and answers training questions. It sees no player data, never diagnoses or clears anyone, and is rate limited per user (`AI_CHAT_REQUESTS_PER_HOUR`, default 40).
- **Wearables**: athletes connect WHOOP (OAuth, encrypted tokens, 30-day sync) or import WHOOP / Fitbit export files; recovery, HRV, resting heart rate, sleep and strain with charts; private until the athlete shares with staff and the director; disconnect and erase. Fitbit live link waits for Google Health API access.
- **Engineering**: CI (lint, types, unit, licenses, build, SQL tests), `npm run verify`, PR template, Dependabot,
  contributing guide, architecture notes, ADRs, generated roles matrix (`docs/ROLES.md`), known-issues register.
- **Legal and consent**: privacy policy and terms of use (English and Hebrew, draft until reviewed), required
  acceptance at sign-up recorded on the account, parent or guardian consent for athletes under 18 with warnings.
- **Deployment**: deployment guide, `/api/health`, operator environment variables.
- **Files**: attach documents and images (up to 5 MB) to messages, injuries, GPS sessions, athlete testing,
  athlete documents and training programs.
- **Roles**: five sign-in options checked against the account; director with a read-only club view of all
  information; physiotherapist with medical side, tests, rehab programs and GPS import; head of performance
  with training, testing and GPS; athletes see their own GPS results.
- **Messages**: private one-to-one messages between people who work together.
- **GPS and wearables**: CSV import (StatSports, Catapult, Polar, generic), distance, speed zones, high-speed
  and sprint metrics, accelerations, load, pitch heat maps, squad comparison, trends, labelled sample session.
- **Return to play**: injury timeline with six stages, staff injury board, athlete self-reporting, clearance by
  qualified roles with a written basis.
- **Dashboards**: one file per role, "Needs attention" for coaches, open injuries for athletes and directors.
- **AI workout assistant**, **training calendar**, **athlete "Today's workout"**, **Quick Assign**.
- **Security and compliance**: nonce-based CSP, https enforcement and HSTS, rate limiting, bot guard, two-factor
  authentication, idle sign-out, account deletion, autosave, accessibility statement, disclosures, license check,
  external-only payments.
- **Workout builder** with blocks and colour-coded prescription chips; **exercise library** of 347 exercises with videos.
- **Team accounts** with director and staff roles, single-use invitations and a consented athlete roster.
- **Phase 1 core**: sign-up and onboarding, athletes, coach codes, training planner, testing, readiness,
  notifications, English and Hebrew (RTL).

### Fixed
- Dependency advisory in `zod` (updated within the allowed range).

### Known issues
See `docs/KNOWN-ISSUES.md`.
