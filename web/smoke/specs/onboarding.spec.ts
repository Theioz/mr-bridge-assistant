import type { Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { test, expect } from "../fixtures/auth";

// The setup wizard, start to finish. It writes to `profile`, so the rows are put back afterwards.

async function db() {
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
  const { data } = await client.auth.signInWithPassword({
    email: process.env.SMOKE_TEST_EMAIL!,
    password: process.env.SMOKE_TEST_PASSWORD!,
  });
  return { client, userId: data.user!.id };
}

const heading = (page: Page, name: string) => page.getByRole("heading", { name });
const next = (page: Page) => page.getByRole("button", { name: "Continue" }).click();
const chip = (page: Page, name: string | RegExp) => page.getByRole("button", { name });

test("the setup wizard saves each step and finishes", async ({ signedInPage: page }) => {
  const { client, userId } = await db();
  const { data: before } = await client.from("profile").select("*").eq("user_id", userId);
  try {
    await client.from("profile").delete().eq("user_id", userId);
    await page.goto("/onboarding");

    await page.locator("#onboarding-name").fill("Smoke");
    await next(page);

    await expect(heading(page, "Body stats")).toBeVisible();
    await page.locator("#onboarding-weight").fill("175");
    await page.locator("#onboarding-height-ft").fill("5");
    await page.locator("#onboarding-height-in").fill("10");
    await page.locator("#onboarding-target-weight").fill("165");
    await page.getByRole("button", { name: "Male", exact: true }).click();
    await next(page);

    // Skipping writes nothing.
    await expect(heading(page, "What brings you")).toBeVisible();
    await chip(page, /Fitness & Nutrition/).click();
    await page.getByRole("button", { name: "Skip" }).click();

    await expect(heading(page, "Fitness goals")).toBeVisible();
    await chip(page, "Build muscle").click();
    await chip(page, "4").click();
    await next(page);

    await expect(heading(page, "Workout preferences")).toBeVisible();
    await chip(page, "Strength training").click();
    const other = page.getByPlaceholder(/Add other equipment/);
    await other.fill("Sled");
    await other.press("Enter");
    await expect(other).toHaveValue("");
    await next(page);

    await expect(heading(page, "Nutrition targets")).toBeVisible();
    await page.locator("#onboarding-protein").fill("180");
    await next(page);

    await expect(heading(page, "Connect your data sources")).toBeVisible();
    await expect(page.getByText("Step 7 of 7")).toBeVisible();
    await page.getByRole("button", { name: "Finish setup" }).click();
    await page.waitForURL("**/dashboard");

    const { data } = await client.from("profile").select("key,value").eq("user_id", userId);
    const saved = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
    expect(saved).toMatchObject({
      name: "Smoke",
      body_weight_lb: "175",
      height_cm: "178",
      weight_goal_lbs: "165",
      biological_sex: "male",
      fitness_goal: "build_muscle",
      workout_days_per_week: "4",
      protein_goal: "180",
      onboarding_completed: "true",
    });
    expect(JSON.parse(saved.workout_preferences)).toEqual(["strength"]);
    expect(JSON.parse(saved.equipment_preference)).toEqual(["sled"]);
    expect(saved).not.toHaveProperty("primary_focus");
  } finally {
    await client.from("profile").delete().eq("user_id", userId);
    if (before?.length) await client.from("profile").insert(before);
  }
});
