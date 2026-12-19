import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { TOO_MANY_CSP, langFor, tooManyRequestsHtml } from "./too-many";

describe("too many requests page", () => {
  it("picks the language from the cookie, then the browser, else English", () => {
    expect(langFor("he", "en-US")).toBe("he");
    expect(langFor("en", "he-IL")).toBe("en");
    expect(langFor(undefined, "he-IL,he;q=0.9")).toBe("he");
    expect(langFor(undefined, "fr-FR")).toBe("en");
    expect(langFor(undefined, null)).toBe("en");
  });
  it("renders Hebrew right to left with the wait time", () => {
    const html = tooManyRequestsHtml("he", 30);
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("יותר מדי בקשות");
    expect(html).toContain("30 שניות");
  });
  it("renders English with minutes for longer waits", () => {
    const html = tooManyRequestsHtml("en", 90);
    expect(html).toContain('dir="ltr"');
    expect(html).toContain("2 minutes");
  });
  it("allows no scripts on the page", () => {
    expect(TOO_MANY_CSP).toContain("default-src 'none'");
    expect(TOO_MANY_CSP).not.toContain("script-src");
    expect(tooManyRequestsHtml("en", 5)).not.toContain("<script");
  });
});

describe("guardRequest when the limit is hit", () => {
  it("returns a 429 page in the visitor's language", async () => {
    process.env.RATE_LIMIT_AUTH_MAX = "1";
    const { guardRequest } = await import("./index");
    const make = () =>
      new NextRequest("http://localhost/login", {
        method: "POST",
        headers: { "x-forwarded-for": "9.9.9.9", cookie: "p360-locale=he" },
      });
    let res = guardRequest(make());
    for (let i = 0; i < 5 && !res; i++) res = guardRequest(make());
    expect(res?.status).toBe(429);
    expect(res?.headers.get("content-type")).toContain("text/html");
    expect(res?.headers.get("retry-after")).toBeTruthy();
    expect(await res!.text()).toContain("יותר מדי בקשות");
  });
});
