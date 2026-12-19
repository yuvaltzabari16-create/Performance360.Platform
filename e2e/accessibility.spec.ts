import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Automatic accessibility check (axe-core, WCAG 2.1 A and AA rules) on the public pages, in English and Hebrew,
// light and dark. Automatic tools find only part of the problems; this guards against regressions.
// The logo is excluded: WCAG 1.4.3 exempts text that is part of a logo or brand name from the contrast rule.
const PAGES = ["/", "/login", "/signup", "/forgot-password", "/privacy", "/terms", "/accessibility"];

for (const locale of ["en", "he"] as const) {
  for (const scheme of ["light", "dark"] as const) {
    test(`public pages pass the automatic accessibility check (${locale}, ${scheme}) @public`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({ colorScheme: scheme });
      await context.addCookies([{ name: "p360-locale", value: locale, url: baseURL ?? "http://localhost:3000" }]);
      const page = await context.newPage();
      const problems: string[] = [];
      for (const path of PAGES) {
        await page.goto(path);
        const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).exclude("[data-logo]").analyze();
        for (const v of violations) problems.push(`${path}: ${v.id} (${v.impact}) ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
      }
      await context.close();
      expect(problems, problems.join("\n")).toEqual([]);
    });
  }
}
