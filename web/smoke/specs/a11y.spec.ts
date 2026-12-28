import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { SETTINGS_TABS } from "../../src/lib/settings-tabs";
import { test, expect } from "../fixtures/auth";

type Route = {
  path: string;
  auth: "signed-in" | "public";
  settled: (page: Page) => Locator;
};

// Sentinels are semantic, not networkidle — /dashboard holds
// streaming / long-poll connections that never quiet the network tab.
const ROUTES: Route[] = [
  { path: "/dashboard", auth: "signed-in", settled: (p) => p.locator("h1").first() },
  { path: "/fitness", auth: "signed-in", settled: (p) => p.locator("h1").first() },
  { path: "/habits", auth: "signed-in", settled: (p) => p.locator("h1").first() },
  { path: "/tasks", auth: "signed-in", settled: (p) => p.locator("h1").first() },
  { path: "/weekly", auth: "signed-in", settled: (p) => p.locator("h1").first() },
  { path: "/journal", auth: "signed-in", settled: (p) => p.locator("h1").first() },
  { path: "/meals", auth: "signed-in", settled: (p) => p.locator("h1").first() },
  { path: "/meals/groceries", auth: "signed-in", settled: (p) => p.locator("h1").first() },
  { path: "/inventory", auth: "signed-in", settled: (p) => p.locator("h1").first() },
  { path: "/jobs", auth: "signed-in", settled: (p) => p.locator("h1").first() },
  { path: "/library", auth: "signed-in", settled: (p) => p.locator("h1").first() },
  // /calendar has no h1 (full-bleed view); its toolbar renders whether or not Google
  // Calendar is connected.
  {
    path: "/calendar",
    auth: "signed-in",
    settled: (p) => p.getByRole("button", { name: "Previous" }),
  },
  { path: "/notifications", auth: "signed-in", settled: (p) => p.locator("h1").first() },
  { path: "/settings", auth: "signed-in", settled: (p) => p.locator("h1").first() },
  // /settings opens Profile; each other tab is a page of its own.
  ...SETTINGS_TABS.filter((t) => t.key !== "profile").map((t): Route => ({
    path: `/settings?tab=${t.key}`,
    auth: "signed-in",
    settled: (p) => p.locator("h1").first(),
  })),
  { path: "/login", auth: "public", settled: (p) => p.getByLabel("Email") },
];

// Both palettes: contrast is a property of the theme, and the default account follows the system.
for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`a11y — axe sweep (critical + serious), ${colorScheme}`, () => {
    test.use({ colorScheme });
    test.describe.configure({ mode: "parallel" });
    for (const route of ROUTES) {
      test(`${route.path}`, async ({ signedInPage, page }, testInfo) => {
        const target = route.auth === "signed-in" ? signedInPage : page;
        await target.goto(route.path);
        await expect(route.settled(target)).toBeVisible({ timeout: 20_000 });

        // Let colour fades finish: axe would report the contrast of a half-way colour.
        await target.evaluate(async () => {
          const finite = document
            .getAnimations()
            .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity);
          await Promise.allSettled(finite.map((a) => a.finished));
        });

        const results = await new AxeBuilder({ page: target }).analyze();

        const blocking = results.violations.filter(
          (v) => v.impact === "critical" || v.impact === "serious",
        );
        const advisory = results.violations.filter(
          (v) => v.impact === "moderate" || v.impact === "minor",
        );

        // Advisory findings surface in the HTML report without failing the
        // gate — stays visible so we don't silently accumulate them.
        for (const v of advisory) {
          testInfo.annotations.push({
            type: `a11y:${v.impact}`,
            description: `${v.id} — ${v.help} (${v.nodes.length} node${v.nodes.length === 1 ? "" : "s"})`,
          });
        }

        if (blocking.length > 0) {
          const summary = blocking
            .map((v) => {
              const nodes = v.nodes
                .slice(0, 3)
                .map((n) => `    - ${n.target.join(" ")}`)
                .join("\n");
              return `  [${v.impact}] ${v.id}: ${v.help}\n${nodes}`;
            })
            .join("\n");
          throw new Error(
            `${blocking.length} critical/serious a11y violation${blocking.length === 1 ? "" : "s"} on ${route.path}:\n${summary}`,
          );
        }
      });
    }
  });
}
