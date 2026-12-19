import { describe, expect, it } from "vitest";
import { amrFromAccessToken, signedInRecently } from "./auth-recent";

const tokenWith = (payload: object) =>
  `x.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.y`;

describe("recent sign-in", () => {
  const now = 1_800_000_000;
  it("accepts a reset link or sign-in from the last 10 minutes", () => {
    expect(signedInRecently([{ method: "recovery", timestamp: now - 120 }], now)).toBe(true);
    expect(signedInRecently([{ method: "password", timestamp: now - 599 }], now)).toBe(true);
  });
  it("rejects an older session", () => {
    expect(signedInRecently([{ method: "password", timestamp: now - 3600 }], now)).toBe(false);
    expect(signedInRecently([], now)).toBe(false);
  });
  it("does not count a token refresh as a sign-in", () => {
    expect(signedInRecently([{ method: "token_refresh", timestamp: now - 5 }], now)).toBe(false);
  });
  it("reads amr from the access token and survives junk", () => {
    expect(amrFromAccessToken(tokenWith({ amr: [{ method: "otp", timestamp: 5 }] }))).toEqual([{ method: "otp", timestamp: 5 }]);
    expect(amrFromAccessToken("not-a-token")).toEqual([]);
    expect(amrFromAccessToken("a.@@@.b")).toEqual([]);
    expect(amrFromAccessToken(undefined)).toEqual([]);
  });
});
