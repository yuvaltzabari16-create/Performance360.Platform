import { describe, expect, it } from "vitest";
import { lighten } from "./lighten";
import type { SessionExercise } from "./types";

const ex = (v: Partial<SessionExercise>): SessionExercise => ({
  id: "x", session_id: "s", exercise_id: null, exercise_name: "Back squat", section: "strength", position: 0, sets: 4, reps: "5",
  duration_s: null, distance_m: null, load_kg: 100, percent_1rm: 80, tempo: null, rest_s: 120, intensity_target: null, rpe: 8.5, rir: 1,
  cues: null, modifications: null, notes: null, ...v,
});

describe("lighten", () => {
  it("cuts sets, weight and effort on strength work", () => {
    const l = lighten(ex({}), 67);
    expect(l).toMatchObject({ sets: 3, reps: "5", load_kg: 90, percent_1rm: 72, rpe: 7, rir: 3, rest_s: 120 });
  });
  it("never goes below one set, and rounds weight to half a kilo", () => {
    expect(lighten(ex({ sets: 1, load_kg: 37 }), 50)).toMatchObject({ sets: 1, load_kg: 33.5 });
  });
  it("leaves easier targets alone", () => {
    expect(lighten(ex({ rpe: 6, rir: 4 }), 67)).toMatchObject({ rpe: 6, rir: 4 });
  });
  it("shortens conditioning without sets", () => {
    expect(lighten(ex({ section: "conditioning", sets: null, duration_s: 600, distance_m: 2000, load_kg: null, percent_1rm: null }), 67)).toMatchObject({ duration_s: 402, distance_m: 1340 });
  });
  it("keeps warm-up and cool-down as planned", () => {
    const w = ex({ section: "warmup" });
    expect(lighten(w, 50)).toBe(w);
  });
  it("does not change the planned exercise", () => {
    const e = ex({});
    lighten(e, 50);
    expect(e.sets).toBe(4);
  });
});
