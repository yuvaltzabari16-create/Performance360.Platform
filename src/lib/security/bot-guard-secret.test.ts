import { describe, expect, it } from "vitest";
import { botGuardSecret } from "./bot-guard";

describe("botGuardSecret", () => {
  it("uses BOT_GUARD_SECRET when set", () => {
    expect(botGuardSecret({ BOT_GUARD_SECRET: "s3cret", SUPABASE_SERVICE_ROLE_KEY: "svc" })).toBe("s3cret");
  });
  it("otherwise derives from the server-only service key, never the public anon key", () => {
    const k = botGuardSecret({ SUPABASE_SERVICE_ROLE_KEY: "svc" });
    expect(k).toContain("svc");
    expect(k).not.toBe(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  });
});
