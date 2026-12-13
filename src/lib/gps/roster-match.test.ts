import { describe, expect, it } from "vitest";
import { rosterMatcher } from "./roster-match";

describe("rosterMatcher", () => {
  const match = rosterMatcher([
    { id: "a1", full_name: "Noa Levi" },
    { id: "a2", full_name: "Daniel Cohen" },
    { id: "a3", full_name: "daniel  cohen" },
  ]);
  it("matches a unique name, ignoring case and spacing", () => {
    expect(match("NOA LEVI")).toEqual({ id: "a1" });
  });
  it("never guesses between two athletes with the same name", () => {
    expect(match("Daniel Cohen")).toEqual({ ambiguous: true });
  });
  it("returns null for a name not on the roster", () => {
    expect(match("Someone Else")).toBeNull();
  });
});
