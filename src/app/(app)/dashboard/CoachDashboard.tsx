import { Icon } from "@/components/ui/Icon";
import Link from "next/link";
import { Avatar, Badge, ButtonLink, Card, EmptyState, PageHeader, Stat } from "@/components/ui";
import { friendlyDate, longDate, partOfDay } from "@/lib/display-date";
import { appHour } from "@/lib/today";
import { requireProfile } from "@/lib/auth";
import type { Dictionary } from "@/lib/i18n";
import { bestTrial, readinessFlag, wellnessIndex } from "@/lib/metrics";
import type { ReadinessEntry } from "@/lib/types";
import { round } from "@/lib/units";
import { OpenInjuriesCard, type OpenInjury } from "@/components/injury/OpenInjuriesCard";
import { AlertsCard } from "@/components/dashboard/AlertsCard";
import { staffAlerts } from "@/lib/alerts";
import { isoDaysAgo } from "./dates";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { testName } from "@/lib/test-names";

// All figures below are counted from the database; nothing is estimated or seeded.
export async function CoachDashboard({ t }: { t: Dictionary }) {
  const { supabase, user, profile, org } = await requireProfile();
  const orgRole = org?.org_role ?? null;
  const td = t.dashboard;
  const today = isoDaysAgo(0);
  const [athletes, programs, tests30, sessions7, readinessToday, recentTests, readinessRecent, injuries] = await Promise.all([
    supabase.from("athletes").select("id", { count: "exact", head: true }).eq("status", "active"),
    supabase.from("training_programs").select("id", { count: "exact", head: true }).eq("coach_id", user.id).eq("status", "active"),
    supabase.from("test_results").select("id", { count: "exact", head: true }).gte("tested_on", isoDaysAgo(30)),
    supabase.from("workout_completions").select("id", { count: "exact", head: true }).gte("completed_on", isoDaysAgo(7)).neq("status", "skipped"),
    supabase.from("readiness_entries").select("id", { count: "exact", head: true }).eq("entry_date", today),
    supabase.from("test_results").select("id, athlete_id, tested_on, side, trials, test_definitions(name, unit, higher_is_better), athletes(full_name)").order("created_at", { ascending: false }).limit(6),
    fetchAll((from, to) => supabase.from("readiness_entries").select("*, athletes(full_name)").gte("entry_date", isoDaysAgo(21)).order("entry_date", { ascending: false }).order("id").range(from, to)),
    supabase.from("injuries").select("id, athlete_id, body_area, stage, injury_date, athletes(full_name)").eq("status", "open").order("injury_date", { ascending: true }).limit(6),
  ]);

  // Alerts come from rows the database lets this person read: squad-scoped.
  const { data: loadRows } = await (
    fetchAll((from, to) => supabase.from("gps_session_metrics").select("athlete_id, player_load, total_distance_m, gps_sessions!inner(session_date)").gte("gps_sessions.session_date", isoDaysAgo(40)).order("id").range(from, to))
  );
  const alerts = staffAlerts(
    ((loadRows ?? []) as unknown as { athlete_id: string; player_load: number | null; total_distance_m: number; gps_sessions: { session_date: string } | { session_date: string }[] }[]).map((r) => ({
      athleteId: r.athlete_id,
      date: (Array.isArray(r.gps_sessions) ? r.gps_sessions[0] : r.gps_sessions).session_date,
      load: Number(r.player_load) || r.total_distance_m / 100,
    })),
    [],
    today,
  );
  const alertIds = [...new Set(alerts.map((a) => a.athleteId))];
  const { data: alertNames } = alertIds.length ? await supabase.from("athletes").select("id, full_name").in("id", alertIds) : { data: [] };
  const alertNameMap = new Map((alertNames ?? []).map((a) => [a.id as string, a.full_name as string]));

  const entries = (readinessRecent.data ?? []) as (ReadinessEntry & { athletes: { full_name: string } })[];
  const byAthlete = new Map<string, typeof entries>();
  entries.forEach((e) => byAthlete.set(e.athlete_id, [...(byAthlete.get(e.athlete_id) ?? []), e]));
  const flagged = entries
    .filter((e) => e.entry_date === today)
    .filter((e) => {
      const prior = (byAthlete.get(e.athlete_id) ?? []).filter((h) => h.entry_date < e.entry_date).map((h) => wellnessIndex(h));
      return e.pain_reported || readinessFlag(wellnessIndex(e), prior);
    });

  const athleteCount = athletes.count ?? 0;
  const readinessCard = (
          <Card title={td.readinessReview} action={<Link className="text-xs text-brand-700 hover:underline" href="/readiness">{t.readiness.title}</Link>}>
            {flagged.length === 0 ? <p className="text-sm text-muted">{td.noFlags}</p> : (
              <ul className="divide-y divide-line text-sm">
                {flagged.map((e) => (
                  <li key={e.id} className="row-hover flex items-center justify-between gap-3 py-2">
                    <Link href={`/athletes/${e.athlete_id}`} className="flex min-w-0 items-center gap-3 font-medium hover:text-brand-700"><Avatar name={e.athletes.full_name} size="sm" /><bdi className="truncate">{e.athletes.full_name}</bdi></Link>
                    <span className="flex items-center gap-2">
                      <span className="num text-xs text-muted">{wellnessIndex(e) == null ? "—" : round(wellnessIndex(e)!, 1)}</span>
                      <Badge tone="amber">{t.readiness.flagged}{e.pain_reported && <Icon name="warning" className="ms-1 size-3.5" />}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-muted">{t.readiness.flagHelp}</p>
          </Card>
  );
  const injuriesCard = (
          <OpenInjuriesCard injuries={(injuries.data ?? []) as unknown as OpenInjury[]} today={today} t={t} href="/injuries" showAthlete />
  );
  return (
    <>
      <PageHeader
        title={`${{ morning: td.greetingMorning, afternoon: td.greetingAfternoon, evening: td.greetingEvening }[partOfDay(appHour())]}, ${profile.full_name.split(" ")[0] || profile.email}`}
        subtitle={`${longDate(today, profile.locale)} · ${t.roles[profile.role]}`}
        actions={
          // Each role gets the shortcuts of its own work.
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
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label={td.activeAthletes} value={athleteCount} icon="users" />
        <Stat label={td.activePrograms} value={programs.count ?? 0} icon="chart" tone="violet" />
        <Stat label={td.sessionsLogged} value={sessions7.count ?? 0} icon="pulse" tone="sky" />
        <Stat label={td.testsThisMonth} value={tests30.count ?? 0} icon="stopwatch" tone="amber" />
        <Stat label={td.readinessToday} value={readinessToday.count ?? 0} of={athleteCount || undefined} icon="checkin" tone="rose" progress={athleteCount ? (readinessToday.count ?? 0) / athleteCount : undefined} />
      </div>

      {athleteCount === 0 ? (
        <div className="mt-6">
          <EmptyState
            title={t.athletes.empty}
            body={td.emptyCoach}
            action={<div className="flex gap-2"><ButtonLink href="/athletes/new">{td.addAthlete}</ButtonLink><ButtonLink variant="secondary" href="/code">{t.nav.code}</ButtonLink></div>}
          />
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">{flagged.length + alerts.length + (injuries.data?.length ?? 0) > 0 ? <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-400 opacity-60" /><span className="relative inline-flex size-2 rounded-full bg-amber-500" /></span> : <span className="size-2 rounded-full bg-brand-500" />}{td.needsAttention}</h2>
          <div className="grid gap-6 lg:grid-cols-2">
{orgRole === "physiotherapist" ? <>{injuriesCard}{readinessCard}</> : <>{readinessCard}{injuriesCard}</>}
          </div>
          <AlertsCard alerts={alerts} names={alertNameMap} t={t} />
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
      )}
    </>
  );
}
