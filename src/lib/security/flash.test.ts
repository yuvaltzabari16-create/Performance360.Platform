import { describe, expect, it } from "vitest";
import { unsignedFlash } from "./flash";
import { flashPath } from "./flash-server";

const S = "test-secret";
const at = (path: string) => new URL(path, "https://p360.test");

describe("signed flash messages", () => {
  it("keeps a message the server signed (server and middleware agree)", async () => {
    const path = flashPath("/team?tab=staff", "ok", "נשמר", S);
    expect(path).toContain("tab=staff");
    expect(await unsignedFlash(at(path), S)).toBeNull();
  });
  it("drops a message someone typed into a link", async () => {
    const cleaned = await unsignedFlash(at("/login?next=%2Fteam&error=Your+account+is+locked.+Call+050"), S);
    expect(cleaned?.searchParams.get("error")).toBeNull();
    expect(cleaned?.searchParams.get("next")).toBe("/team");
  });
  it("drops a signed link whose text was changed, or that adds a second message", async () => {
    const path = flashPath("/settings", "ok", "Saved", S);
    expect(await unsignedFlash(at(path.replace("Saved", "Call+us")), S)).not.toBeNull();
    expect(await unsignedFlash(at(`${path}&error=Locked`), S)).not.toBeNull();
    expect(await unsignedFlash(at(path), "other-secret")).not.toBeNull();
  });
  it("skips the check when this runtime has no server secret", async () => {
    expect(await unsignedFlash(at("/login?error=anything"), null)).toBeNull();
  });
  it("leaves URLs without a message alone", async () => {
    expect(await unsignedFlash(at("/dashboard?x=1"), S)).toBeNull();
  });
  it("replaces an older message in the path instead of stacking them", () => {
    const path = flashPath("/x?error=old&fs=zzz", "ok", "new", S);
    expect(path).not.toContain("error=");
    expect(path.match(/fs=/g)).toHaveLength(1);
  });
});
