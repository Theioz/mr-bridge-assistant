import { test, expect } from "../fixtures/auth";

/** Looking further back than a week (#802). */

test("meal trends follow the shared window", async ({ signedInPage: page }) => {
  await page.goto("/meals");
  await page.getByRole("button", { name: "Trends", exact: true }).click();
  try {
    await page.getByRole("button", { name: "30D", exact: true }).click();
    const chart = page.getByRole("img", { name: "Calorie intake 30D" });
    // seed.sql logs one lunch 25 days ago, outside every shorter window.
    await expect(chart.locator("title", { hasText: "700 kcal" })).toHaveCount(1);
    await page.getByRole("button", { name: "14D", exact: true }).click();
    await expect(page.getByRole("img", { name: "Calorie intake 14D" })).toBeVisible();
    await expect(page.locator("svg title", { hasText: "700 kcal" })).toHaveCount(0);
  } finally {
    await page.context().clearCookies({ name: "mb-window" });
  }
});

test("earlier meals can be shown, across a gap", async ({ signedInPage: page }) => {
  await page.goto("/meals");
  await expect(page.getByRole("heading", { name: "Past 6 Days" })).toBeVisible();
  await page.getByRole("button", { name: "Show earlier meals" }).click();
  await expect(page.getByText("Leek and potato pie")).toBeVisible();
  // Nothing is logged before it.
  await expect(page.getByRole("button", { name: "Show earlier meals" })).toHaveCount(0);
});

test("the waist trend shows its goal", async ({ signedInPage: page }) => {
  await page.goto("/fitness");
  const chart = page.getByRole("img", { name: /^Waist / });
  await expect(chart).toBeVisible();
  await expect(chart.getByText("Goal 33 in")).toBeVisible();
  await page.goto("/weekly");
  await expect(page.getByRole("cell", { name: /in · goal 33/ })).toBeVisible();
});
