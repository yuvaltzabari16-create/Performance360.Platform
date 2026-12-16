import { Icon } from "@/components/ui/Icon";
import { todayIso } from "@/lib/today";
import { friendlyDate } from "@/lib/display-date";
import { AttachmentsPanel } from "@/components/files/AttachmentsPanel";
import { loadAttachments } from "@/lib/files/data";
import Link from "next/link";
import { Avatar, Badge, ButtonLink, Card, EmptyState, FlashMessage, PageHeader, Table, Td } from "@/components/ui";
import { AutoSubmitSelect, ConfirmSubmit } from "@/components/ui/client";
import { TrendChart } from "@/components/charts/TrendChart";
import { getMyAthleteId, requireProfile } from "@/lib/auth";
import { isUuid } from "@/lib/forms";
import { bestTrial, isImprovement, limbDifference, meanTrial, summarizeResults } from "@/lib/metrics";
import type { TestDefinition, TestResult } from "@/lib/types";
import { round } from "@/lib/units";
import { deleteResult } from "./actions";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { testName } from "@/lib/test-names";
import { teamBoard } from "@/lib/test-board";
import { cx } from "@/components/ui";

export const metadata = { title: "Testing" };

function fmtPct(v: number | null) {
  if (v == null) return "—";
  return `${v > 0 ? "+" : ""}${round(v, 1)}%`;
}

export default async function TestingPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, user, profile, org, t } = await requireProfile();
  const readOnly = org?.org_role === "director"; // the director reads results; staff record them
  const tt = t.testing;
  const isAthlete = profile.role === "athlete";

  const myId = isAthlete ? await getMyAthleteId() : null;
  const { data: athletes } = isAthlete
    ? { data: [] as { id: string; full_name: string }[] }
    : await supabase.from("athletes").select("id, full_name").eq("status", "active").order("full_name").limit(500);
  const athleteId = isAthlete ? myId : isUuid(sp.athlete) ? sp.athlete : null;

  // Without a selected athlete, professionals see recent results across their roster.
  if (!athleteId) {
    const { data: recent } = isAthlete
      ? { data: [] }
      : await supabase
          .from("test_results")
          .select("id, athlete_id, tested_on, side, trials, method, test_definitions(name, unit, higher_is_better), athletes(full_name)")
          .order("tested_on", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(12);
    // Team board: a year of results across the roster, reduced to the latest per athlete and test.
    const since = new Date(Date.parse(todayIso() + "T00:00:00Z") - 365 * 86_400_000).toISOString().slice(0, 10);
    const { data: yearRows } = isAthlete
      ? { data: [] }
      : await fetchAll((from, to) => supabase.from("test_results").select("athlete_id, test_id, tested_on, side, trials").gte("tested_on", since).order("id").range(from, to));
    const boardIds = [...new Set(((yearRows ?? []) as { test_id: string }[]).map((r) => r.test_id))];
    const { data: boardDefs } = boardIds.length ? await supabase.from("test_definitions").select("id, name, unit, higher_is_better").in("id", boardIds) : { data: [] };
    const defById = new Map(((boardDefs ?? []) as { id: string; name: string; unit: string; higher_is_better: boolean }[]).map((d) => [d.id, d]));
    const board = teamBoard((yearRows ?? []) as { athlete_id: string; test_id: string; tested_on: string; side: string; trials: number[] }[], [...defById.values()]);
    const boardAthletes = (athletes ?? []).filter((a) => board.columns.some((c) => board.cell(a.id, c)));
    const anyMethod = (recent ?? []).some((r) => r.method);
    return (
      <>
        <PageHeader
          title={isAthlete ? tt.myTitle : tt.title}
          actions={!isAthlete && !readOnly && (
            <>
              <ButtonLink variant="secondary" href="/testing/batteries">{tt.batteries}</ButtonLink>
              <ButtonLink href="/testing/new">{tt.record}</ButtonLink>
            </>
          )}
        />
        <FlashMessage error={sp.error} ok={sp.ok} />
        {!isAthlete && (
          <form action="/testing" className="mb-5 max-w-sm">
            <AutoSubmitSelect name="athlete" defaultValue="" aria-label={tt.athlete}>
              <option value="">{tt.filterAthlete}</option>
              {(athletes ?? []).map((a) => <option key={a.id} value={a.id}>{a.full_name}</option>)}
            </AutoSubmitSelect>
          </form>
        )}
        {(recent ?? []).length === 0 ? (
          <EmptyState title={tt.empty} body={isAthlete ? t.readiness.needsProfile : readOnly ? undefined : tt.emptyHelp} action={!isAthlete && !readOnly && <ButtonLink href="/testing/new">{tt.record}</ButtonLink>} />
        ) : (
          <div className="min-w-0 space-y-6">
          {board.columns.length > 0 && boardAthletes.length > 0 && (
            <section aria-labelledby="team-board-title" className="rise min-w-0 max-w-full overflow-hidden rounded-[22px] bg-surface/90 shadow-[var(--shadow-card)] ring-1 ring-line/60">
              <header className="px-6 pt-5">
                <h2 id="team-board-title" className="text-xl font-bold tracking-tight text-ink">{tt.teamBoard}</h2>
                <p className="mt-1 max-w-prose text-sm text-muted">{tt.teamBoardSub}</p>
              </header>
              <div className="mt-3 max-w-full overflow-x-auto px-3 pb-3">
                <table className="w-full min-w-[30rem] text-sm">
                  <thead>
                    <tr className="text-start text-xs text-muted">
                      <th scope="col" className="px-3 py-2 text-start font-medium">{tt.athlete}</th>
                      {board.columns.map((id) => {
                        const d = defById.get(id)!;
                        return (
                          <th key={id} scope="col" className="px-3 py-2 text-end font-medium">
                            <bdi className="text-ink-soft">{testName(d.name, profile.locale)}</bdi>
                            <span className="ms-1 whitespace-nowrap">({d.unit}<Icon name={d.higher_is_better ? "up" : "down"} className="ms-0.5 size-3" />)</span>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="[&>tr:hover]:bg-brand-500/[0.05]">
                    {boardAthletes.map((a) => (
                      <tr key={a.id} className="border-t border-line/60">
                        <th scope="row" className="px-3 py-2.5 text-start font-medium">
                          <Link href={`/testing?athlete=${a.id}`} className="flex items-center gap-2.5 hover:text-brand-700"><Avatar name={a.full_name} size="sm" /><bdi className="truncate">{a.full_name}</bdi></Link>
                        </th>
                        {board.columns.map((id) => {
                          const c = board.cell(a.id, id);
                          const d = defById.get(id)!;
                          return (
                            <td key={id} className="px-3 py-2.5 text-end align-middle">
                              {!c ? <span className="text-muted">—</span> : (
                                <span className="inline-flex flex-col items-end leading-tight">
                                  <span className={cx("num inline-flex items-center gap-1 font-semibold", c.top ? "text-brand-800" : "text-ink")}>
                                    {c.top && <><Icon name="star" filled className="size-3.5 text-amber-500" /><span className="sr-only">{tt.bestOnTeam}: </span></>}
                                    {c.latest} <span className="text-xs font-normal text-muted">{d.unit}</span>
                                  </span>
                                  <span className={cx("num text-xs", c.improved === true ? "font-medium text-brand-700" : "text-muted")}>
                                    {c.changePct == null ? tt.firstTest : `${c.changePct > 0 ? "+" : ""}${c.changePct}%`}
                                  </span>
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          <h2 className="text-[17px] font-semibold tracking-tight text-ink">{tt.recentLog}</h2>
          <Table head={[t.common.date, tt.athlete, tt.test, tt.best, ...(anyMethod ? [tt.method] : [])]}>
            {(recent ?? []).map((r) => {
              const def = r.test_definitions as unknown as { name: string; unit: string; higher_is_better: boolean };
              return (
                <tr key={r.id}>
                  <Td><span className="whitespace-nowrap">{friendlyDate(r.tested_on, profile.locale, todayIso())}</span></Td>
                  <Td><Link href={`/testing?athlete=${r.athlete_id}`} className="flex items-center gap-2.5 font-medium hover:text-brand-700"><Avatar name={(r.athletes as unknown as { full_name: string }).full_name} size="sm" /><bdi>{(r.athletes as unknown as { full_name: string }).full_name}</bdi></Link></Td>
                  <Td><bdi>{testName(def.name, profile.locale)}</bdi>{r.side !== "both" && ` · ${tt.sides[r.side as "left" | "right"]}`}</Td>
                  <Td><span className="num font-medium">{bestTrial(r.trials as number[], def.higher_is_better)} {def.unit}</span></Td>
                  {anyMethod && <Td className="text-ink-soft">{r.method ?? "—"}</Td>}
                </tr>
              );
            })}
          </Table>
          </div>
        )}
      </>
    );
  }

  const [{ data: athlete }, { data: resultsData }] = await Promise.all([
    supabase.from("athletes").select("id, full_name").eq("id", athleteId).maybeSingle(),
    fetchAll((from, to) => supabase.from("test_results").select("*").eq("athlete_id", athleteId).order("tested_on").order("id").range(from, to)),
  ]);
  const results = (resultsData ?? []) as TestResult[];
  const testIds = [...new Set(results.map((r) => r.test_id))];
  const { data: defsData } = testIds.length ? await supabase.from("test_definitions").select("*").in("id", testIds) : { data: [] };
  const defs = new Map(((defsData ?? []) as TestDefinition[]).map((d) => [d.id, d]));
  const selectedTest = isUuid(sp.test) && defs.has(sp.test) ? sp.test : null;

  // Group by test, then side.
  const groups = [...defs.values()]
    .filter((d) => !selectedTest || d.id === selectedTest)
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
    .map((def) => {
      const rows = results.filter((r) => r.test_id === def.id);
      const sides = (["both", "left", "right"] as const).filter((s) => rows.some((r) => r.side === s));
      const bySide = sides.map((side) => ({ side, summary: summarizeResults(rows.filter((r) => r.side === side), def.higher_is_better) }));
      const left = bySide.find((s) => s.side === "left")?.summary.latest ?? null;
      const right = bySide.find((s) => s.side === "right")?.summary.latest ?? null;
      const dates = [...new Set(rows.map((r) => r.tested_on))].sort();
      const chart = dates.map((date) => {
        const point: Record<string, string | number | null> = { date };
        for (const side of sides) {
          const sameDay = rows.filter((r) => r.tested_on === date && r.side === side).map((r) => bestTrial(r.trials, def.higher_is_better)).filter((v): v is number => v != null);
          point[side] = sameDay.length ? (def.higher_is_better ? Math.max(...sameDay) : Math.min(...sameDay)) : null;
        }
        return point;
      });
      return { def, rows, bySide, limbDiff: limbDifference(left, right, def.higher_is_better), chart, sides };
    });

  const testFiles = await loadAttachments(supabase, "test", [athleteId]);
  const sideColors = { both: "#23985e", left: "#2563eb", right: "#d97706" };

  return (
    <>
      <PageHeader
        title={isAthlete ? tt.myTitle : `${tt.title}: ${athlete?.full_name ?? ""}`}
        crumbs={isAthlete ? [] : [{ href: "/testing", label: tt.title }, { href: `/athletes/${athleteId}`, label: athlete?.full_name ?? "" }]}
        actions={
          <>
            {results.length > 0 && <ButtonLink variant="secondary" href={`/testing/export?athlete=${athleteId}`}>{t.common.exportCsv}</ButtonLink>}
            {!isAthlete && !readOnly && <ButtonLink href={`/testing/new?athlete=${athleteId}`}>{tt.record}</ButtonLink>}
          </>
        }
      />
      <FlashMessage error={sp.error} ok={sp.ok} />
      <form action="/testing" className="mb-5 grid max-w-xl gap-2 sm:grid-cols-2">
        {!isAthlete ? (
          <AutoSubmitSelect name="athlete" defaultValue={athleteId} aria-label={tt.athlete}>
            <option value="">{tt.filterAthlete}</option>
            {(athletes ?? []).map((a) => <option key={a.id} value={a.id}>{a.full_name}</option>)}
          </AutoSubmitSelect>
        ) : <input type="hidden" name="athlete" value={athleteId} />}
        {defs.size > 1 && (
          <AutoSubmitSelect name="test" defaultValue={selectedTest ?? ""} aria-label={tt.test}>
            <option value="">{tt.test}: {t.common.all}</option>
            {[...defs.values()].map((d) => <option key={d.id} value={d.id}>{testName(d.name, profile.locale)}</option>)}
          </AutoSubmitSelect>
        )}
      </form>
      <p className="mb-5 text-xs text-muted">{tt.bestRule} {tt.measuredVsCalc} {tt.noNorms}</p>
      <div className="mb-6 rounded-xl border border-line bg-surface p-4">
        <AttachmentsPanel kind="test" refId={athleteId} athleteId={athleteId} back={`/testing?athlete=${athleteId}`} files={testFiles} canUpload={!isAthlete && !readOnly} userId={user.id} t={t} />
      </div>

      {groups.length === 0 ? (
        <EmptyState title={tt.empty} body={tt.emptyHelp} />
      ) : (
        <div className="space-y-6">
          {groups.map(({ def, rows, bySide, limbDiff, chart, sides }) => (
            <Card key={def.id} title={<span>{testName(def.name, profile.locale)} <span className="font-normal text-muted">({def.unit}{def.higher_is_better ? <Icon name="up" className="ms-1 size-3.5" /> : <Icon name="down" className="ms-1 size-3.5" />})</span></span>}>
              <div className="grid gap-4 lg:grid-cols-5">
                <div className="space-y-3 lg:col-span-2">
                  {bySide.map(({ side, summary: s }) => (
                    <div key={side} className="rounded-lg bg-canvas p-3">
                      {sides.length > 1 || side !== "both" ? <div className="mb-2 text-xs font-medium text-ink-soft">{tt.sides[side]}</div> : null}
                      <dl className="grid grid-cols-2 gap-2 text-sm">
                        <div><dt className="text-xs text-muted">{tt.latest}</dt><dd className="num font-semibold">{s.latest ?? "—"}</dd></div>
                        <div><dt className="text-xs text-muted">{tt.pb}</dt><dd className="num font-semibold">{s.personalBest ?? "—"}</dd></div>
                        <div>
                          <dt className="text-xs text-muted">{tt.fromPrevious}</dt>
                          <dd className={`num ${isImprovement(s.latest != null && s.previous != null ? s.latest - s.previous : null, def.higher_is_better) ? "text-brand-700" : ""}`}>{fmtPct(s.changeFromPreviousPct)}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted">{tt.fromBaseline}</dt>
                          <dd className={`num ${isImprovement(s.latest != null && s.baseline != null ? s.latest - s.baseline : null, def.higher_is_better) ? "text-brand-700" : ""}`}>{fmtPct(s.changeFromBaselinePct)}</dd>
                        </div>
                      </dl>
                      {s.methods.length > 1 && <p className="mt-2 text-xs text-amber-800">{tt.methodsMixed} {s.methods.join(", ")}</p>}
                    </div>
                  ))}
                  {limbDiff != null && (
                    <div className="rounded-lg border border-line p-3 text-sm">
                      <span className="text-xs text-muted">{tt.limbDiff}: </span>
                      <span className="num font-semibold">{round(limbDiff, 1)}%</span>
                    </div>
                  )}
                </div>
                <div className="lg:col-span-3">
                  <TrendChart
                    data={chart}
                    unit={def.unit}
                    reversed={!def.higher_is_better}
                    series={sides.map((s) => ({ key: s, label: tt.sides[s], color: sideColors[s] }))}
                  />
                </div>
              </div>
              <details className="mt-4">
                <summary className="cursor-pointer text-xs text-brand-700">{tt.history} ({rows.length})</summary>
                <div className="mt-2 overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="text-xs text-muted">
                      <tr><th className="py-1 text-start font-medium">{t.common.date}</th><th className="text-start font-medium">{tt.side}</th><th className="text-start font-medium">{tt.trials}</th><th className="text-start font-medium">{tt.best}</th><th className="text-start font-medium">{tt.mean}</th><th className="text-start font-medium">{tt.method}</th><th /></tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {[...rows].reverse().map((r) => (
                        <tr key={r.id}>
                          <td className="py-1.5"><span className="whitespace-nowrap">{friendlyDate(r.tested_on, profile.locale, todayIso())}</span> {r.is_baseline && <Badge tone="blue">{tt.baselineShort}</Badge>}</td>
                          <td>{tt.sides[r.side]}</td>
                          <td className="num text-ink-soft">{r.trials.join(" / ")}</td>
                          <td className="num font-medium">{bestTrial(r.trials, def.higher_is_better)}</td>
                          <td className="num">{r.trials.length > 1 ? round(meanTrial(r.trials)!, 3) : "—"}</td>
                          <td className="text-ink-soft">
                            {r.method ?? "—"}
                            {r.data_quality !== "good" && <> <Badge tone="amber">{tt.qualities[r.data_quality]}</Badge></>}
                          </td>
                          <td className="text-end">
                            {r.tester_id === user.id && (
                              <form action={deleteResult}>
                                <input type="hidden" name="id" value={r.id} />
                                <input type="hidden" name="athlete_id" value={athleteId} />
                                <ConfirmSubmit variant="ghost" className="px-2 py-0.5 text-xs text-red-700" message={`${t.common.delete}?`}>{t.common.delete}</ConfirmSubmit>
                              </form>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
