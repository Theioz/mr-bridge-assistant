import type { Page } from "@playwright/test";
import { test, expect } from "../fixtures/auth";

/** A page left open must reload its data on return and at midnight (#793). */

async function setVisibility(page: Page, state: "hidden" | "visible") {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { value, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

/** router.refresh() refetches the current URL as a server-component request, not a prefetch. */
function countRefreshes(page: Page, pathname: string): () => number {
  let count = 0;
  page.on("request", (req) => {
    const headers = req.headers();
    if (new URL(req.url()).pathname !== pathname) return;
    if (headers["rsc"] && !headers["next-router-prefetch"]) count += 1;
  });
  return () => count;
}

test("returning after a while refreshes, a quick switch does not", async ({
  signedInPage: page,
}) => {
  await page.clock.install({ time: new Date() });
  await page.goto("/habits");
  await expect(page.locator("h1").first()).toBeVisible();
  const refreshes = countRefreshes(page, "/habits");

  await setVisibility(page, "hidden");
  await page.clock.fastForward(5_000);
  await setVisibility(page, "visible");
  await page.waitForTimeout(500);
  expect(refreshes()).toBe(0);

  await setVisibility(page, "hidden");
  await page.clock.fastForward(45_000);
  await setVisibility(page, "visible");
  await expect.poll(refreshes).toBe(1);
});

test("the date changing while the page is open refreshes it", async ({ signedInPage: page }) => {
  // 23:58 in the seeded user's time zone (USER_TIMEZONE in smoke/stack.sh), standard time.
  await page.clock.install({ time: new Date("2027-01-15T07:58:00Z") });
  await page.goto("/habits");
  await expect(page.locator("h1").first()).toBeVisible();
  const refreshes = countRefreshes(page, "/habits");

  await page.clock.runFor(4 * 60_000);
  await expect.poll(refreshes).toBe(1);
});
