import type { SessionExercise } from "@/lib/types";

/** Sections that set up or wind down a session; a lighter day keeps them as planned. */
const KEEP = new Set(["warmup", "mobility", "activation", "recovery", "cooldown"]);
/** Sections measured in time or distance rather than sets. */
const ENDURANCE = new Set(["conditioning", "sprint"]);

export const LIGHTER_LOAD = 0.9;
export const LIGHTER_RPE_CAP = 7;
export const LIGHTER_MIN_RIR = 3;

const half = (n: number) => Math.round(n * 2) / 2;

/**
 * A planned exercise as it should be done on a "go lighter" day: `pct` of the sets (at least one), about 10% less
 * weight, effort capped at RPE 7 / 3 reps in reserve, and less time or distance for conditioning and sprints.
 * Warm-up, mobility, activation, recovery and cool-down stay as planned. Returns a new object; the plan is untouched.
 */
export function lighten(e: SessionExercise, pct: number): SessionExercise {
  if (KEEP.has(e.section)) return e;
  const f = Math.min(1, Math.max(0.3, pct / 100));
  const out = { ...e };
  if (e.sets != null) out.sets = Math.max(1, Math.round(e.sets * f));
  else if (ENDURANCE.has(e.section)) {
    if (e.duration_s != null) out.duration_s = Math.max(1, Math.round(e.duration_s * f));
    if (e.distance_m != null) out.distance_m = Math.max(1, Math.round(e.distance_m * f));
  }
  if (e.load_kg != null) out.load_kg = half(e.load_kg * LIGHTER_LOAD);
  if (e.percent_1rm != null) out.percent_1rm = Math.round(e.percent_1rm * LIGHTER_LOAD);
  if (e.rpe != null) out.rpe = Math.min(e.rpe, LIGHTER_RPE_CAP);
  if (e.rir != null) out.rir = Math.max(e.rir, LIGHTER_MIN_RIR);
  return out;
}
