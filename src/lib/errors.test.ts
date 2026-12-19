import { describe, expect, it } from "vitest";
import en from "@/lib/i18n/en";
import he from "@/lib/i18n/he";
import { friendlyError } from "./errors";

describe("friendly error messages", () => {
  it("never passes a raw technical message through", () => {
    const raw = 'new row violates row-level security policy for table "athletes"';
    expect(friendlyError(raw, en)).toBe(en.common.notAllowed);
    expect(friendlyError(raw, he)).toBe(he.common.notAllowed);
    expect(friendlyError("some brand new postgres message", he)).toBe(he.common.error);
    expect(friendlyError(undefined, en)).toBe(en.common.error);
  });
  it("maps the common cases", () => {
    expect(friendlyError('duplicate key value violates unique constraint "x"', he)).toBe(he.common.errors.duplicate);
    expect(friendlyError("New password should be different from the old password.", he)).toBe(he.common.errors.samePassword);
    expect(friendlyError("Password should be at least 8 characters.", he)).toBe(he.auth.passwordRule);
    expect(friendlyError("For security purposes, you can only request this after 37 seconds.", he)).toBe(he.common.errors.tooMany);
    expect(friendlyError("name is required", he)).toBe(he.common.errors.required);
    expect(friendlyError("program not found", he)).toBe(he.common.errors.missing);
    expect(friendlyError("a team needs at least one director", he)).toBe(he.team.lastDirector);
    expect(friendlyError("upload limit: storage full", he)).toBe(he.files.errors.limit);
    expect(friendlyError("TypeError: fetch failed", he)).toBe(he.common.errors.network);
    expect(friendlyError('new row for relation "x" violates check constraint "y"', he)).toBe(he.common.errors.invalid);
  });
  it("has every message in Hebrew", () => {
    for (const [k, v] of Object.entries(he.common.errors)) {
      expect(v, k).toMatch(/[֐-׿]/);
      expect(v).not.toBe((en.common.errors as Record<string, string>)[k]);
    }
  });
});
