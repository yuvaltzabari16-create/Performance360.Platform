import Link from "next/link";
import { Avatar, ButtonLink, Card, EmptyState, PageHeader, Stat } from "@/components/ui";
import { friendlyDate, longDate, partOfDay } from "@/lib/display-date";
import { appHour } from "@/lib/today";
import { requireProfile } from "@/lib/auth";
import type { Dictionary } from "@/lib/i18n";
import { bestTrial } from "@/lib/metrics";
import type { ReadinessEntry } from "@/lib/types";
import { OpenInjuriesCard, type OpenInjury } from "@/components/injury/OpenInjuriesCard";
import { TodayDecisions, type DecisionRow } from "@/components/dashboard/TodayDecisions";
import { workloads } from "@/lib/gps/workload";
import { decideToday } from "@/lib/decision";
import { isoDaysAgo } from "./dates";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { testName } from "@/lib/test-names";

// All figures below are counted from the database; nothing is estimated or seeded.
export async function CoachDashboard({ t }: { t: Dictionary }) {
  const { supabase, user, profile, org } = await requireProfile();
  const orgRole = org?.org_role ?? null;
  const td = t.dashboard;
  const today = isoDaysAgo(0);
  const [athletes, programs, tests30, sessions7, recentTests, readinessRecent, injuries, openInjuries, adjustments] = await Promise.all([
    fetchAll((from, to) => supabase.from("athletes").select("id, full_name, user_id").eq("status", "active").order("full_name").order("id").range(from, to)),
    supabase.from("training_programs").select("id", { count: "exact", head: true }).eq("coach_id", user.id).eq("status", "active"),
    supabase.from("test_results").select("id", { count: "exact", head: true }).gte("tested_on", isoDaysAgo(30)),
    supabase.from("workout_completions").select("id", { count: "exact", head: true }).gte("completed_on", isoDaysAgo(7)).neq("status", "skipped"),
    supabase.from("test_results").select("id, athlete_id, tested_on, side, trials, test_definitions(name, unit, higher_is_better), athletes(full_name)").order("created_at", { ascending: false }).limit(6),
    fetchAll((from, to) => supabase.from("readiness_entries").select("*").gte("entry_date", isoDaysAgo(21)).order("entry_date", { ascending: false }).order("id").range(from, to)),
    supabase.from("injuries").select("id, athlete_id, body_area, stage, injury_date, athletes(full_name)").eq("status", "open").order("injury_date", { ascending: true }).limit(6),
    fetchAll((from, to) => supabase.from("injuries").select("athlete_id, stage").eq("status", "open").order("id").range(from, to)),
    fetchAll((from, to) => supabase.from("day_adjustments").select("athlete_id").eq("day", today).order("id").range(from, to)),
  ]);

  // Workload comes from GPS rows the database lets this person read (squad-scoped).
  const { data: loadRows } = await (
    fetchAll((from, to) => supabase.from("gps_session_metrics").select("athlete_id, player_load, total_distance_m, gps_sessions!inner(session_date)").gte("gps_sessions.session_date", isoDaysAgo(40)).order("id").range(from, to))
  );
  const load = new Map(workloads(
    ((loadRows ?? []) as unknown as { athlete_id: string; player_load: number | null; total_distance_m: number; gps_sessions: { session_date: string } | { session_date: string }[] }[]).map((r) => ({
      athleteId: r.athlete_id,
      date: (Array.isArray(r.gps_sessions) ? r.gps_sessions[0] : r.gps_sessions).session_date,
      load: Number(r.player_load) || r.total_distance_m / 100,
    })),
    today,
  ).map((w) => [w.athleteId, w]));

  const entries = (readinessRecent.data ?? []) as ReadinessEntry[];
  const byAthlete = new Map<string, ReadinessEntry[]>();
  entries.forEach((e) => byAthlete.set(e.athlete_id, [...(byAthlete.get(e.athlete_id) ?? []), e]));
  const injuryOf = new Map(((openInjuries.data ?? []) as { athlete_id: string; stage: string | null }[]).map((i) => [i.athlete_id, i]));
  const roster = (athletes.data ?? []) as { id: string; full_name: string; user_id: string | null }[];
  const lightened = new Set(((adjustments.data ?? []) as { athlete_id: string }[]).map((a) => a.athlete_id));
  const calls: DecisionRow[] = roster.map((a) => ({
    lightened: lightened.has(a.id),
    athleteId: a.id,
    name: a.full_name,
    userId: a.user_id,
    decision: decideToday({ entries: byAthlete.get(a.id) ?? [], today, workload: load.get(a.id) ?? null, injury: injuryOf.get(a.id) ?? null }),
  }));
  const checkedIn = roster.filter((a) => (byAthlete.get(a.id) ?? []).some((e) => e.entry_date === today)).length;

  const athleteCount = roster.length;
  const injuriesCard = (
          <OpenInjuriesCard injuries={(injuries.data ?? []) as unknown as OpenInjury[]} today={today} t={t} href="/injuries" showAthlete />
  );
  return (
    <>
      <PageHeader
        title={`${{ morning: td.greetingMorning, afternoon: td.greetingAfternoon, evening: td.greetingEvening }[partOfDay(appHour())]}, ${profile.full_name.split(" ")[0] || profile.email}`}
        subtitle={`${longDate(today, profile.locale)} · ${t.roles[profile.role]}`}
        actions={
          // Each role gets the shortcuts of its own work. On a phone the "+" button in the tab bar has them,
          // so today's calls come straight after the greeting.
          <div className="hidden flex-wrap gap-2 sm:flex">{
          orgRole === "physiotherapist" ? (
            <>
              <ButtonLink variant="secondary" href="/testing/new">{td.recordTest}</ButtonLink>
              <ButtonLink variant="secondary" href="/gps">{t.gps.title}</ButtonLink>
              <ButtonLink href="/injuries">{t.injury.nav}</ButtonLink>
            </>
          ) : orgRole === "head_of_performance" ? (
            <>
              <ButtonLink variant="secondary" href="/testing/new">{td.recordTest}</ButtonLink>
              <ButtonLink variant="secondary" href="/gps">{t.gps.title}</ButtonLink>
              <ButtonLink href="/training/new">{td.newProgram}</ButtonLink>
            </>
          ) : (
            <>
              <ButtonLink variant="secondary" href="/testing/new">{td.recordTest}</ButtonLink>
              <ButtonLink variant="secondary" href="/training/new">{td.newProgram}</ButtonLink>
              <ButtonLink href="/athletes/new">{td.addAthlete}</ButtonLink>
            </>
          )
          }</div>
        }
      />
      {athleteCount === 0 ? (
        <EmptyState
          title={t.athletes.empty}
          body={td.emptyCoach}
          action={<div className="flex gap-2"><ButtonLink href="/athletes/new">{td.addAthlete}</ButtonLink><ButtonLink variant="secondary" href="/code">{t.nav.code}</ButtonLink></div>}
        />
      ) : (
        <div className="space-y-6">
          <TodayDecisions rows={calls} checkedIn={checkedIn} t={t} />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label={td.activeAthletes} value={athleteCount} icon="users" />
            <Stat label={td.activePrograms} value={programs.count ?? 0} icon="chart" tone="violet" />
            <Stat label={td.sessionsLogged} value={sessions7.count ?? 0} icon="pulse" tone="sky" />
            <Stat label={td.testsThisMonth} value={tests30.count ?? 0} icon="stopwatch" tone="amber" />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
          {injuriesCard}
          <Card title={td.recentTests} action={<Link className="text-xs text-brand-700 hover:underline" href="/testing">{t.testing.title}</Link>}>
            {(recentTests.data ?? []).length === 0 ? <p className="text-sm text-muted">{t.testing.empty}</p> : (
              <ul className="divide-y divide-line text-sm">
                {(recentTests.data ?? []).map((r) => {
                  const def = r.test_definitions as unknown as { name: string; unit: string; higher_is_better: boolean };
                  return (
                    <li key={r.id} className="row-hover flex items-center justify-between gap-3 py-2">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar name={(r.athletes as unknown as { full_name: string }).full_name} size="sm" />
                        <div className="min-w-0">
                          <Link href={`/testing?athlete=${r.athlete_id}`} className="font-medium hover:text-brand-700"><bdi>{(r.athletes as unknown as { full_name: string }).full_name}</bdi></Link>
                          <div className="text-xs text-muted"><bdi>{testName(def.name, profile.locale)}</bdi>{r.side !== "both" && ` · ${t.testing.sides[r.side as "left" | "right"]}`} · <span className="whitespace-nowrap">{friendlyDate(r.tested_on, profile.locale, today)}</span></div>
                        </div>
                      </div>
                      <span className="num shrink-0 whitespace-nowrap font-medium">{bestTrial(r.trials as number[], def.higher_is_better)} {def.unit}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          </div>
        </div>
      )}
    </>
  );
}
