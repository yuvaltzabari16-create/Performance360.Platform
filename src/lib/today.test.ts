import { describe, expect, it } from "vitest";
import { appTimeZone, isoDaysAgo, todayIso } from "./today";

describe("today in the app's time zone", () => {
  it("is already tomorrow in Israel at 23:30 UTC (01:30 / 02:30 local)", () => {
    expect(todayIso(new Date("2026-12-13T23:30:00Z"), "Asia/Jerusalem")).toBe("2026-12-14");
    expect(todayIso(new Date("2026-07-13T22:30:00Z"), "Asia/Jerusalem")).toBe("2026-07-14");
  });
  it("matches UTC once both have passed midnight", () => {
    expect(todayIso(new Date("2026-12-14T03:00:00Z"), "Asia/Jerusalem")).toBe("2026-12-14");
  });
  it("counts days back from the local date, across months", () => {
    expect(isoDaysAgo(0, new Date("2026-12-31T23:30:00Z"), "Asia/Jerusalem")).toBe("2027-01-01");
    expect(isoDaysAgo(1, new Date("2026-12-31T23:30:00Z"), "Asia/Jerusalem")).toBe("2026-12-31");
    expect(isoDaysAgo(30, new Date("2026-03-01T12:00:00Z"), "Asia/Jerusalem")).toBe("2026-01-30");
    expect(isoDaysAgo(-1, new Date("2026-12-13T12:00:00Z"), "Asia/Jerusalem")).toBe("2026-12-14");
  });
  it("defaults to Israel and ignores an invalid APP_TIME_ZONE", () => {
    const before = process.env.APP_TIME_ZONE;
    process.env.APP_TIME_ZONE = "Not/AZone";
    expect(appTimeZone()).toBe("Asia/Jerusalem");
    process.env.APP_TIME_ZONE = "Europe/London";
    expect(appTimeZone()).toBe("Europe/London");
    if (before === undefined) delete process.env.APP_TIME_ZONE; else process.env.APP_TIME_ZONE = before;
  });
});
