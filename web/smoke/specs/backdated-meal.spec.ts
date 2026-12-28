import type { Page } from "@playwright/test";
import { test, expect } from "../fixtures/auth";

/** A forgotten meal can be logged to a past day (#801). */

const stamp = Date.now();

async function submit(page: Page): Promise<{ id: string; date: string; notes: string }> {
  const saved = page.waitForResponse(
    (r) => r.url().endsWith("/api/meals/log") && r.request().method() === "POST",
  );
  await page.getByPlaceholder("What did you eat?").press("Enter");
  const response = await saved;
  expect(response.status()).toBe(201);
  return response.json();
}

test("a meal can be logged to yesterday, on a phone", async ({ signedInPage: page }) => {
  const MEAL = `smoke-801-${stamp}`;
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/meals");

  const day = page.getByLabel("Day", { exact: true });
  const yesterday = await day.locator("option").nth(1).getAttribute("value");
  await day.selectOption(yesterday);
  await page.getByPlaceholder("What did you eat?").fill(MEAL);
  const row = await submit(page);

  try {
    expect(row.date).toBe(yesterday);
    await expect(page.getByText(MEAL, { exact: true })).toBeVisible();
    // The next meal must not follow it to yesterday.
    await expect(day).toHaveValue("");
    await expect(page.getByPlaceholder("What did you eat?")).toHaveValue("");
  } finally {
    await page.request.delete("/api/meals/log", { data: { id: row.id } });
  }
});

test("a past day's Add and Log again fill the form", async ({ signedInPage: page }) => {
  await page.goto("/meals");
  const day = page.getByLabel("Day", { exact: true });
  const input = page.getByPlaceholder("What did you eat?");
  const yesterday = await day.locator("option").nth(1).getAttribute("value");

  // At a slow phone's speed: the form used to be looked for before it was on screen.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 12 });

  // From another tab: the form has to come back with the day chosen.
  await page.getByRole("tab", { name: "Trends" }).click();
  await page
    .getByRole("button", { name: /^Add a meal to/ })
    .first()
    .click();
  await expect(day).toHaveValue(yesterday!);
  await expect(input).toBeFocused();

  const past = page.locator("section", { hasText: "Past 6 Days" });
  await past.getByRole("button", { name: "Log again" }).first().click();
  await expect(input).toHaveValue("Porridge with berries");
  await expect(day).toHaveValue("");

  // Leaving the tab drops it.
  await page.getByRole("tab", { name: "Trends" }).click();
  await page.getByRole("tab", { name: "Today" }).click();
  await expect(input).toHaveValue("");
});

test("the API refuses a future day", async ({ signedInPage: page }) => {
  const res = await page.request.post("/api/meals/log", {
    data: { meal_type: "snack", notes: "smoke-801-future", date: "2999-01-01" },
  });
  expect(res.status()).toBe(400);
});
