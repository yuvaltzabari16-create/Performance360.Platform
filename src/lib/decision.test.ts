import { describe, expect, it } from "vitest";
import { checkInStreak, decideToday } from "./decision";
import type { ReadinessEntry } from "./types";

const today = "2026-12-16";
let n = 0;
function entry(date: string, v: Partial<ReadinessEntry> = {}): ReadinessEntry {
  return {
    id: String(++n), athlete_id: "a", entry_date: date, sleep_hours: 8, sleep_quality: 4, fatigue: 2, soreness: 2, stress: 2, mood: 4, motivation: 4,
    pain_reported: false, pain_notes: null, notes: null, ...v,
  };
}
const usualWeek = ["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15"].map((d) => entry(d));

describe("decideToday", () => {
  it("no check-in and nothing else: unknown", () => {
    expect(decideToday({ entries: usualWeek, today })).toEqual({ kind: "unknown", reasons: [{ code: "no_checkin" }], index: null });
  });

  it("a normal check-in: go", () => {
    const d = decideToday({ entries: [...usualWeek, entry(today)], today });
    expect(d.kind).toBe("go");
    expect(d.reasons).toEqual([]);
    expect(d.index).toBe(4);
  });

  it("pain always means talk, with the athlete's note", () => {
    const d = decideToday({ entries: [...usualWeek, entry(today, { pain_reported: true, pain_notes: "left knee" })], today });
    expect(d.kind).toBe("talk");
    expect(d.reasons[0]).toEqual({ code: "pain", note: "left knee" });
  });

  it("one warning sign: adjust", () => {
    const d = decideToday({ entries: [...usualWeek, entry(today, { sleep_hours: 5 })], today });
    expect(d.kind).toBe("adjust");
    expect(d.reasons).toEqual([{ code: "sleep_short", hours: 5 }]);
  });

  it("three warning signs: talk", () => {
    const d = decideToday({ entries: [...usualWeek, entry(today, { sleep_hours: 5, soreness: 4, stress: 5 })], today });
    expect(d.kind).toBe("talk");
  });

  it("a big drop against the athlete's own usual is a talk; a smaller one is an adjust", () => {
    const big = decideToday({ entries: [...usualWeek, entry(today, { sleep_quality: 1, fatigue: 5, mood: 2, motivation: 2, soreness: 3, stress: 3 })], today });
    expect(big.kind).toBe("talk");
    expect(big.reasons[0]).toMatchObject({ code: "drop", usual: 4 });
    const small = decideToday({ entries: [...usualWeek, entry(today, { mood: 2, motivation: 2, soreness: 3 })], today });
    expect(small.reasons.map((r) => r.code)).toContain("drop");
    expect(small.kind).toBe("adjust");
  });

  it("no drop flag without enough history", () => {
    const d = decideToday({ entries: [entry("2026-12-15"), entry(today, { mood: 1, motivation: 1, sleep_quality: 3 })], today });
    expect(d.reasons.map((r) => r.code)).not.toContain("drop");
  });

  it("high workload adjusts even without a check-in", () => {
    const d = decideToday({ entries: [], today, workload: { status: "high", ratio: 1.7 } });
    expect(d.kind).toBe("adjust");
    expect(d.reasons).toEqual([{ code: "load_high", ratio: 1.7 }, { code: "no_checkin" }]);
  });

  it("an open injury adjusts, it does not ask for a talk every day", () => {
    const d = decideToday({ entries: [...usualWeek, entry(today)], today, injury: { stage: "rehab" } });
    expect(d.kind).toBe("adjust");
  });

  it("unknown workload never counts", () => {
    expect(decideToday({ entries: [entry(today)], today, workload: { status: "unknown", ratio: null } }).kind).toBe("go");
  });
});

describe("checkInStreak", () => {
  it("counts back from today", () => expect(checkInStreak(["2026-12-16", "2026-12-15", "2026-12-14", "2026-12-12"], today)).toBe(3));
  it("keeps yesterday's streak before today's check-in", () => expect(checkInStreak(["2026-12-15", "2026-12-14"], today)).toBe(2));
  it("is zero after a missed day", () => expect(checkInStreak(["2026-12-14"], today)).toBe(0));
});
