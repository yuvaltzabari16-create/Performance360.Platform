import { readinessFlag, wellnessIndex } from "@/lib/metrics";
import type { ReadinessEntry } from "@/lib/types";
import type { WorkloadStatus } from "@/lib/gps/workload";

/**
 * "Today's decision" for one athlete: one call per athlete per day, built only from rows the coach can already read
 * (today's check-in and the athlete's own recent ones, open injuries, GPS workload). It is a prompt for the coach,
 * never a diagnosis, and every decision carries the facts behind it.
 *
 *  - talk:    something the coach should hear about before training (pain, a clear drop, several warning signs).
 *  - adjust:  train, but lighter or modified (one warning sign, high workload, an injury in rehab).
 *  - go:      checked in and nothing stands out.
 *  - unknown: no check-in today and nothing else to go on.
 */
export type DecisionKind = "talk" | "adjust" | "go" | "unknown";

export type Reason =
  | { code: "pain"; note: string | null }
  | { code: "drop"; index: number; usual: number }
  | { code: "sleep_short"; hours: number }
  | { code: "sleep_poor"; value: number }
  | { code: "fatigue_high"; value: number }
  | { code: "soreness_high"; value: number }
  | { code: "stress_high"; value: number }
  | { code: "load_high"; ratio: number }
  | { code: "injury"; stage: string | null }
  | { code: "no_checkin" };

export interface Decision {
  kind: DecisionKind;
  reasons: Reason[];
  /** Today's readiness score, when there is a check-in with enough answers. */
  index: number | null;
}

export interface DecisionInput {
  /** The athlete's check-ins, any order; today's (if any) is found by date. */
  entries: ReadinessEntry[];
  today: string;
  workload?: { status: WorkloadStatus; ratio: number | null } | null;
  injury?: { stage: string | null } | null;
}

/** A drop this far below the athlete's own usual score is worth a conversation by itself. */
export const BIG_DROP = 1.25;
export const SHORT_SLEEP_HOURS = 6;
const HIGH = 4; // 4 or 5 on a "1 = not at all, 5 = very" item
const POOR = 2; // 1 or 2 on a "1 = very poor, 5 = excellent" item

const r1 = (n: number) => Math.round(n * 10) / 10;

export function decideToday({ entries, today, workload, injury }: DecisionInput): Decision {
  const entry = entries.find((e) => e.entry_date === today) ?? null;
  const prior = entries
    .filter((e) => e.entry_date < today)
    .sort((a, b) => (a.entry_date < b.entry_date ? 1 : -1))
    .slice(0, 14)
    .map((e) => wellnessIndex(e));
  const index = entry ? wellnessIndex(entry) : null;

  const strong: Reason[] = []; // each one alone means "talk"
  const signs: Reason[] = []; // each one alone means "adjust"; three or more mean "talk"
  const context: Reason[] = []; // changes the plan, not a reason to talk

  if (entry) {
    if (entry.pain_reported) strong.push({ code: "pain", note: entry.pain_notes });
    const known = prior.filter((v): v is number => v != null);
    if (index != null && readinessFlag(index, prior)) {
      const usual = known.reduce((a, b) => a + b, 0) / known.length;
      (usual - index >= BIG_DROP ? strong : signs).push({ code: "drop", index: r1(index), usual: r1(usual) });
    }
    if (entry.sleep_hours != null && entry.sleep_hours < SHORT_SLEEP_HOURS) signs.push({ code: "sleep_short", hours: entry.sleep_hours });
    if (entry.sleep_quality != null && entry.sleep_quality <= POOR) signs.push({ code: "sleep_poor", value: entry.sleep_quality });
    if (entry.fatigue != null && entry.fatigue >= HIGH) signs.push({ code: "fatigue_high", value: entry.fatigue });
    if (entry.soreness != null && entry.soreness >= HIGH) signs.push({ code: "soreness_high", value: entry.soreness });
    if (entry.stress != null && entry.stress >= HIGH) signs.push({ code: "stress_high", value: entry.stress });
  }
  if (workload?.status === "high" && workload.ratio != null) signs.push({ code: "load_high", ratio: workload.ratio });
  if (injury) context.push({ code: "injury", stage: injury.stage });

  const reasons = [...strong, ...signs, ...context];
  if (!entry) reasons.push({ code: "no_checkin" });

  let kind: DecisionKind;
  if (strong.length || signs.length >= 3) kind = "talk";
  else if (signs.length || context.length) kind = "adjust";
  else kind = entry ? "go" : "unknown";
  return { kind, reasons, index };
}

/** Order on the coach's screen: the calls that need a person first. */
export const DECISION_ORDER: DecisionKind[] = ["talk", "adjust", "unknown", "go"];

/** Consecutive days with a check-in, ending today (or yesterday, so the streak isn't "lost" before today's entry). */
export function checkInStreak(dates: string[], today: string): number {
  const have = new Set(dates);
  const day = (offset: number) => new Date(Date.parse(today + "T00:00:00Z") - offset * 86_400_000).toISOString().slice(0, 10);
  const start = have.has(today) ? 0 : have.has(day(1)) ? 1 : -1;
  if (start < 0) return 0;
  let n = 0;
  while (have.has(day(start + n))) n++;
  return n;
}
