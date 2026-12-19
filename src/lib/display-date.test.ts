import { describe, expect, it } from "vitest";
import { friendlyDate, longDate, partOfDay } from "./display-date";

describe("friendlyDate", () => {
  const today = "2026-12-14";
  it("says today, yesterday and tomorrow in words", () => {
    expect(friendlyDate("2026-12-14", "en", today)).toBe("Today");
    expect(friendlyDate("2026-12-13", "en", today)).toBe("Yesterday");
    expect(friendlyDate("2026-12-15", "en", today)).toBe("Tomorrow");
    expect(friendlyDate("2026-12-14", "he", today)).toBe("היום");
    expect(friendlyDate("2026-12-13", "he", today)).toBe("אתמול");
  });
  it("gives day and month this year, and the year only for other years", () => {
    expect(friendlyDate("2026-11-30", "en", today)).toBe("Nov 30");
    expect(friendlyDate("2025-11-30", "en", today)).toBe("Nov 30, 2025");
    expect(friendlyDate("2026-11-30", "he", today)).toContain("30");
  });
  it("accepts timestamps and leaves anything else as it was", () => {
    expect(friendlyDate("2026-12-14T08:00:00Z", "en", today)).toBe("Today");
    expect(friendlyDate("", "en", today)).toBe("");
    expect(friendlyDate(null, "en", today)).toBe("");
    expect(friendlyDate("soon", "en", today)).toBe("soon");
  });
});

describe("longDate and partOfDay", () => {
  it("writes the full day", () => expect(longDate("2026-12-14", "en")).toBe("Monday, December 14"));
  it("splits the day", () => {
    expect([3, 6, 11, 12, 17, 18, 23].map(partOfDay)).toEqual(["evening", "morning", "morning", "afternoon", "afternoon", "evening", "evening"]);
  });
});
