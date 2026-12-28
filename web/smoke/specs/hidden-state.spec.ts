import { test, expect } from "../fixtures/auth";

/** States that used to render as "nothing here" (#795). */

test("a failed calendar load says so and can be retried", async ({ signedInPage: page }) => {
  let fail = true;
  await page.route("**/api/google/calendar/range*", (route) =>
    route.fulfill({ json: fail ? { events: [], error: "smoke-induced failure" } : { events: [] } }),
  );
  await page.goto("/calendar");

  const alert = page.getByRole("alert").filter({ hasText: "Could not load calendar events" });
  await expect(alert).toBeVisible();

  fail = false;
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(alert).toHaveCount(0);
  await expect(page.getByText("Loading…")).toHaveCount(0);
});

test("unread notifications show on the mobile More button", async ({ signedInPage: page }) => {
  let count = 3;
  await page.route("**/api/notifications/unread-count", (route) =>
    route.fulfill({ json: { count } }),
  );
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/habits");
  await expect(page.getByRole("button", { name: /More.*unread notifications/ })).toBeVisible();

  count = 0;
  await page.reload();
  await expect(page.getByRole("button", { name: "More", exact: true })).toBeVisible();
});
