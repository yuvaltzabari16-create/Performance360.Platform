import { expect, test } from "@playwright/test";

// Tests tagged @public need no database: they run in CI against a production build with placeholder
// Supabase settings (see .github/workflows/ci.yml, job "e2e-public"). Run them locally with
// `npx playwright test --grep @public`.

test("forged messages in links are removed, other parameters stay @public", async ({ page }) => {
  await page.goto("/login?next=%2Fteam&error=Your+account+is+locked.+Call+050-0000000");
  await expect(page).toHaveURL(/\/login\?next=%2Fteam$/);
  await expect(page.getByText("Your account is locked")).toHaveCount(0);
});

test("too many sign-in attempts show a short page in Hebrew @public", async ({ browser, baseURL }) => {
  const limit = Number(process.env.RATE_LIMIT_AUTH_MAX ?? "0");
  test.skip(!limit || limit > 10, "needs a low RATE_LIMIT_AUTH_MAX on the server (the CI job sets 5)");
  const context = await browser.newContext();
  await context.addCookies([{ name: "p360-locale", value: "he", url: baseURL ?? "http://localhost:3000" }]);
  const api = context.request;
  let last = await api.post("/login", { form: { email: "x@example.com" }, headers: { "x-forwarded-for": "203.0.113.9" } });
  for (let i = 0; i < limit + 2 && last.status() !== 429; i++) {
    last = await api.post("/login", { form: { email: "x@example.com" }, headers: { "x-forwarded-for": "203.0.113.9" } });
  }
  expect(last.status()).toBe(429);
  expect(last.headers()["retry-after"]).toBeTruthy();
  const page = await context.newPage();
  await page.setContent(await last.text());
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading")).toHaveText("יותר מדי בקשות");
  await context.close();
});

test("public pages carry the security headers @public", async ({ request }) => {
  for (const path of ["/", "/login", "/privacy"]) {
    const h = (await request.get(path)).headers();
    expect(h["content-security-policy"], path).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(h["x-frame-options"], path).toBe("DENY");
    expect(h["x-content-type-options"], path).toBe("nosniff");
  }
});
