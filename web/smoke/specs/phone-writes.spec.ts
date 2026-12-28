import type { Page } from "@playwright/test";
import { test, expect } from "../fixtures/auth";

/** Writes that used to need the MCP tools from a laptop, done from a phone (#800). */

const phone = (page: Page) => page.setViewportSize({ width: 375, height: 812 });

test("a recipe can be planned, replaced and removed", async ({ signedInPage: page }) => {
  await phone(page);
  await page.goto("/meals");
  const week = page.locator("#week-plan");
  await page.getByRole("button", { name: "Recipes", exact: true }).click();
  await page.getByRole("button", { name: /^Lentil soup/ }).click();

  await page.getByRole("button", { name: "Plan it" }).click();
  // seed.sql plans tomorrow's lunch.
  await page.getByLabel("Plan for day").selectOption({ label: "Tomorrow" });
  await page.getByLabel("Plan for meal").selectOption("lunch");
  await expect(page.getByText("This replaces Lentil soup.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Replace" })).toBeVisible();

  await page.getByLabel("Plan for meal").selectOption("breakfast");
  const saved = page.waitForResponse(
    (r) => r.url().endsWith("/api/meal-plan") && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Save plan" }).click();
  const response = await saved;
  expect(response.status()).toBe(201);
  const { meal } = await response.json();

  try {
    await expect(page.getByText("Planned: Tomorrow, breakfast.")).toBeVisible();
    // Asking for the same slot again without naming what is there is refused.
    const { recipe_id } = response.request().postDataJSON();
    const clash = await page.request.post("/api/meal-plan", {
      data: { recipe_id, date: meal.date, meal_type: "breakfast" },
    });
    expect(clash.status()).toBe(409);

    await page.getByRole("button", { name: "Today", exact: true }).click();
    await week.getByRole("button", { name: /breakfast/ }).click();
    await week.getByRole("button", { name: "Remove from plan" }).click();
    await week.getByRole("button", { name: /^Yes, remove/ }).click();
    await expect(week.getByRole("button", { name: /breakfast/ })).toHaveCount(0);
  } finally {
    await page.request.delete("/api/meal-plan", { data: { id: meal.id } });
  }
});

test("a waist measurement can be logged and corrected", async ({ signedInPage: page }) => {
  await phone(page);
  await page.goto("/fitness");
  const waist = page.getByLabel("Waist", { exact: true });
  const save = page.getByRole("button", { name: "Save today's waist" });

  await waist.fill("340");
  await save.click();
  await expect(page.getByText("between 15 and 80")).toBeVisible();
  await expect(waist).toHaveValue("340");

  await waist.fill("34.5");
  await save.click();
  await expect(page.getByText(/^34\.5 in · /)).toBeVisible();
  await expect(waist).toHaveValue("");

  await waist.fill("34,2");
  await save.click();
  await expect(page.getByText(/^34\.2 in · /)).toBeVisible();
});
