import { test, expect } from "../fixtures/auth";

// seed.sql completes each habit on two days of every three, up to yesterday, so the latest run and
// the best run are both 2. Read through the habit_streaks view as the signed-in user (#812).
test("streaks come through the habit_streaks view", async ({ signedInPage: page }) => {
  await page.goto("/habits");
  for (const habit of ["Read", "Stretch"]) {
    await expect(
      page.getByLabel(`${habit}: current 2 days, matches personal best`, { exact: true }),
    ).toBeVisible();
  }
});
