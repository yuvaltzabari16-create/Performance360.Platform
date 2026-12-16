import { bestTrial } from "@/lib/metrics";

export interface BoardResult { athlete_id: string; test_id: string; tested_on: string; side: string; trials: number[] }
export interface BoardTest { id: string; higher_is_better: boolean }

export interface BoardCell {
  latest: number;
  previous: number | null;
  /** Percent change from the previous test day, signed as measured (not as "better"). */
  changePct: number | null;
  /** The change is in the good direction for this test (faster sprint, higher jump). */
  improved: boolean | null;
  /** Best latest value in this test across the board. */
  top: boolean;
  date: string;
}

/**
 * The coach's team board: for each athlete and test, the latest test day's best trial and the change from the
 * day before it. Only two-sided results ("both") count, so left and right never mix. The columns are the tests
 * the most athletes have done (up to `maxTests`).
 */
export function teamBoard(results: BoardResult[], tests: BoardTest[], maxTests = 5) {
  const byId = new Map(tests.map((t) => [t.id, t]));
  const rows = results.filter((r) => r.side === "both" && byId.has(r.test_id));
  const reach = new Map<string, Set<string>>();
  for (const r of rows) reach.set(r.test_id, (reach.get(r.test_id) ?? new Set()).add(r.athlete_id));
  const columns = [...reach.entries()].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0])).slice(0, maxTests).map(([id]) => id);

  const cells = new Map<string, BoardCell>(); // key: athlete|test
  for (const testId of columns) {
    const def = byId.get(testId)!;
    const better = (a: number, b: number) => (def.higher_is_better ? a > b : a < b);
    const perAthlete = new Map<string, Map<string, number>>(); // athlete -> date -> best that day
    for (const r of rows.filter((x) => x.test_id === testId)) {
      const v = bestTrial(r.trials, def.higher_is_better);
      if (v == null) continue;
      const days = perAthlete.get(r.athlete_id) ?? new Map<string, number>();
      const cur = days.get(r.tested_on);
      days.set(r.tested_on, cur == null || better(v, cur) ? v : cur);
      perAthlete.set(r.athlete_id, days);
    }
    let topValue: number | null = null;
    for (const [athleteId, days] of perAthlete) {
      const dates = [...days.keys()].sort();
      const date = dates[dates.length - 1];
      const latest = days.get(date)!;
      const previous = dates.length > 1 ? days.get(dates[dates.length - 2])! : null;
      const changePct = previous ? Math.round(((latest - previous) / previous) * 1000) / 10 : null;
      const improved = previous == null || latest === previous ? null : better(latest, previous);
      cells.set(`${athleteId}|${testId}`, { latest, previous, changePct, improved, top: false, date });
      if (topValue == null || better(latest, topValue)) topValue = latest;
    }
    for (const athleteId of perAthlete.keys()) {
      const c = cells.get(`${athleteId}|${testId}`)!;
      if (c.latest === topValue) c.top = true;
    }
  }
  return { columns, cell: (athleteId: string, testId: string) => cells.get(`${athleteId}|${testId}`) ?? null };
}
