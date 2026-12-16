import { describe, expect, it } from "vitest";
import { teamBoard } from "./test-board";

const tests = [{ id: "cmj", higher_is_better: true }, { id: "sprint", higher_is_better: false }, { id: "rare", higher_is_better: true }];
const r = (athlete_id: string, test_id: string, tested_on: string, trials: number[], side = "both") => ({ athlete_id, test_id, tested_on, trials, side });

describe("teamBoard", () => {
  const board = teamBoard([
    r("a", "cmj", "2026-11-30", [34, 35]), r("a", "cmj", "2026-12-14", [36, 37]),
    r("b", "cmj", "2026-12-14", [40]),
    r("a", "sprint", "2026-11-30", [1.8]), r("a", "sprint", "2026-12-14", [1.75, 1.77]),
    r("b", "sprint", "2026-11-30", [1.72]), r("b", "sprint", "2026-12-14", [1.76]),
    r("a", "rare", "2026-12-14", [5]),
    r("b", "cmj", "2026-12-15", [50], "left"),
  ], tests, 2);

  it("picks the tests most athletes did", () => expect(board.columns).toEqual(["cmj", "sprint"]));
  it("latest best and change from the previous day", () => {
    expect(board.cell("a", "cmj")).toMatchObject({ latest: 37, previous: 35, changePct: 5.7, improved: true, top: false });
  });
  it("a slower sprint is not an improvement", () => {
    expect(board.cell("b", "sprint")).toMatchObject({ latest: 1.76, improved: false });
    expect(board.cell("a", "sprint")).toMatchObject({ latest: 1.75, improved: true, top: true });
  });
  it("one test day: no change yet", () => expect(board.cell("b", "cmj")).toMatchObject({ latest: 40, previous: null, changePct: null, improved: null, top: true }));
  it("left/right results stay out", () => expect(board.cell("b", "cmj")?.date).toBe("2026-12-14"));
  it("missing cell is null", () => expect(board.cell("c", "cmj")).toBeNull());
});
