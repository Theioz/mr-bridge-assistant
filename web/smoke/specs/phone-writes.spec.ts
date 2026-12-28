import type { Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { test, expect } from "../fixtures/auth";

/** Writes that used to need the MCP tools from a laptop, done from a phone (#800). */

const phone = (page: Page) => page.setViewportSize({ width: 375, height: 812 });

test("a recipe can be planned, replaced and removed", async ({ signedInPage: page }) => {
  await phone(page);
  await page.goto("/meals");
  const week = page.locator("#week-plan");
  await page.getByRole("tab", { name: "Recipes" }).click();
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

    await page.getByRole("tab", { name: "Today" }).click();
    await week.getByRole("button", { name: /breakfast/ }).click();
    await week.getByRole("button", { name: "Remove from plan" }).click();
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
  // The trend above the form shows the same reading.
  const form = page.locator("form").filter({ has: save });

  await waist.fill("340");
  await save.click();
  await expect(page.getByText("between 15 and 80")).toBeVisible();
  await expect(waist).toHaveValue("340");

  await waist.fill("34.5");
  await save.click();
  await expect(form.getByText(/^34\.5 in · /)).toBeVisible();
  await expect(waist).toHaveValue("");

  await waist.fill("34,2");
  await save.click();
  await expect(form.getByText(/^34\.2 in · /)).toBeVisible();
});

test("the grocery list can be ticked off, and a tick survives a reload", async ({
  signedInPage: page,
}) => {
  await phone(page);
  await page.goto("/meals");
  await page.getByRole("link", { name: /Grocery list/ }).click();
  // seed.sql plans a recipe that needs tomatoes and peas, and has only the peas.
  const tomatoes = page.getByRole("checkbox", { name: /Tomatoes/ });
  await expect(tomatoes).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: /Peas/ })).toHaveCount(0);
  await expect(page.getByText("Already in the kitchen (1)")).toBeVisible();

  await tomatoes.check();
  await expect(page.getByText("All 1 ticked off")).toBeVisible();
  await page.reload();
  await expect(tomatoes).toBeChecked();
  await tomatoes.uncheck();
  await expect(page.getByText("1 of 1 left to buy")).toBeVisible();
});

async function logOneSet(page: Page, open: string, exercise: string) {
  await phone(page);
  await page.goto("/fitness");
  await page.getByRole("button", { name: "This Week's Workouts" }).click();
  await page.getByRole("button", { name: open }).click();
  await page.getByLabel("Exercise", { exact: true }).fill(exercise);
  await page.getByRole("button", { name: "Add exercise" }).click();
  await page.getByLabel(`Weight for ${exercise} set 1`).fill("40");
  await page.getByLabel(`Reps for ${exercise} set 1`).fill("8");
  const saved = page.waitForResponse(
    (r) => r.url().endsWith("/api/strength-sessions") && r.request().method() === "POST",
  );
  await page
    .getByLabel(`Weight for ${exercise} set 1`)
    .locator("xpath=..")
    .getByRole("button", { name: /^Log set 1/ })
    .click();
  const response = await saved;
  expect(response.status()).toBe(201);
  // Read before the reload, which discards it.
  const { session_id, set } = await response.json();
  const { workout_plan_id } = response.request().postDataJSON();
  // Kept by the server, not just this page.
  await page.reload();
  await page.getByRole("button", { name: "This Week's Workouts" }).click();
  await expect(page.getByLabel(`Weight for ${exercise} set 2`)).toBeVisible();
  return { session_id, set, workout_plan_id };
}

test("a session can be started on a day without a plan", async ({ signedInPage: page }) => {
  // Only the throwaway database: this edits the plan seed.sql puts on today.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  test.skip(!/\/\/(127\.0\.0\.1|localhost)[:/]/.test(url), "needs the throwaway stack");
  const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  // A session left by an earlier run is linked to the plan, and a set added to it completes the plan.
  await db.from("strength_sessions").delete().eq("performed_on", today);
  const { data: plans, error } = await db
    .from("workout_plans")
    .update({ status: "cancelled" })
    .eq("date", today)
    .select("id");
  expect(error).toBeNull();
  expect(plans).toHaveLength(1);

  let sessionId: string | undefined;
  try {
    const logged = await logOneSet(page, "Start a session", "Goblet squat");
    sessionId = logged.session_id;
    expect(logged.workout_plan_id).toBeNull();
    await expect(page.getByText("End of workout")).toBeVisible();
    // The cancelled plan was not the workout that was done.
    const { data: plan } = await db.from("workout_plans").select("status").eq("id", plans![0].id);
    expect(plan).toEqual([{ status: "cancelled" }]);
  } finally {
    if (sessionId) await db.from("strength_sessions").delete().eq("id", sessionId);
    await db.from("workout_plans").update({ status: "planned" }).eq("id", plans![0].id);
  }
});

test("an exercise the plan does not list can be logged beside it", async ({
  signedInPage: page,
}) => {
  const { set } = await logOneSet(page, "Add an exercise", "Face pull");
  // After the two the plan lists.
  expect(set.exercise_order).toBe(2);
  await page.request.delete(`/api/strength-sessions?set_id=${set.id}`);
});
