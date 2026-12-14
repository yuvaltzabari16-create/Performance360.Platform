import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUILT_IN_TEST_NAMES, testName, testProtocol } from "./test-names";

describe("built-in test names in Hebrew", () => {
  it("covers every test the reference data adds", () => {
    const sql = readFileSync("supabase/migrations/20261020195707_reference_data.sql", "utf8");
    const names = [...sql.matchAll(/insert into public\.test_definitions .*? values \(null, '([^']*)'/g)].map((m) => m[1]);
    expect(names.length).toBe(19);
    expect([...names].sort()).toEqual([...BUILT_IN_TEST_NAMES].sort());
  });
  it("translates only on Hebrew screens and leaves coach-made tests alone", () => {
    expect(testName("10 m Sprint", "he")).toBe("ספרינט 10 מ'");
    expect(testName("10 m Sprint", "en")).toBe("10 m Sprint");
    expect(testName("My custom hop test", "he")).toBe("My custom hop test");
    expect(testProtocol("My custom hop test", "mine", "he")).toBe("mine");
    expect(testProtocol("Squat Jump", "x", "he")).toMatch(/[֐-׿]/);
  });
});
