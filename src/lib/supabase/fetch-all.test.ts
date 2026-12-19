import { describe, expect, it } from "vitest";
import { fetchAll, PAGE_SIZE } from "./fetch-all";

/** A stand-in for the API: returns rows[from..to], never more than `cap` at once. */
const api = (total: number, cap = PAGE_SIZE) => {
  const rows = Array.from({ length: total }, (_, i) => ({ id: i }));
  const calls: [number, number][] = [];
  const page = async (from: number, to: number) => {
    calls.push([from, to]);
    return { data: rows.slice(from, Math.min(to + 1, from + cap)), error: null };
  };
  return { page, calls };
};

describe("fetchAll", () => {
  it("reads past the 1000-row cap: 1500 saved, 1500 read", async () => {
    const { page, calls } = api(1500);
    const { data } = await fetchAll(page);
    expect(data).toHaveLength(1500);
    expect(new Set(data.map((r) => r.id)).size).toBe(1500);
    expect(calls).toEqual([[0, 999], [1000, 1999]]);
  });
  it("stops after one request for a small result, and handles empty", async () => {
    expect((await fetchAll(api(42).page)).data).toHaveLength(42);
    const empty = api(0);
    expect((await fetchAll(empty.page)).data).toEqual([]);
    expect(empty.calls).toHaveLength(1);
  });
  it("reads an exact multiple of the page size", async () => {
    const { page, calls } = api(2000);
    expect((await fetchAll(page)).data).toHaveLength(2000);
    expect(calls).toHaveLength(3);
  });
  it("respects the safety maximum and returns errors with what it has", async () => {
    expect((await fetchAll(api(5000).page, 2500)).data).toHaveLength(2500);
    let n = 0;
    const failing = async (from: number, to: number) => (n++ === 0 ? { data: Array.from({ length: to - from + 1 }, (_, i) => i), error: null } : { data: null, error: { message: "boom" } });
    const r = await fetchAll(failing);
    expect(r.error?.message).toBe("boom");
    expect(r.data).toHaveLength(PAGE_SIZE);
  });
});
