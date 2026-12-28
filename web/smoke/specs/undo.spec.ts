import type { Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { test, expect } from "../fixtures/auth";

// Every delete can be undone for five seconds, and is still sent if the app is left first (#806).

const stamp = Date.now();
const undo = (page: Page) => page.getByRole("status").getByRole("button", { name: "Undo" });

test("an undone delete sends nothing; leaving the page sends a waiting one", async ({
  signedInPage: page,
}) => {
  const name = `smoke-806-${stamp}`;
  const created = await page.request.post("/api/inventory", {
    data: { name, quantity: 1, location: "pantry" },
  });
  expect(created.ok()).toBe(true);
  const deletes: string[] = [];
  page.on("request", (r) => r.method() === "DELETE" && deletes.push(r.url()));

  const row = page.getByText(name, { exact: true });
  const remove = async () => {
    await page.goto("/inventory");
    await page.getByRole("tab", { name: "List" }).click();
    await page.getByRole("button", { name: `Remove ${name}` }).click();
    await expect(row).toHaveCount(0);
  };

  await remove();
  await undo(page).click();
  await expect(row).toBeVisible();
  await page.waitForTimeout(5500); // Past the undo window.
  expect(deletes).toEqual([]);

  await remove();
  await page.goto("/journal");
  await page.goto("/inventory");
  await page.getByRole("tab", { name: "List" }).click();
  await expect(page.getByText("Peas", { exact: true })).toBeVisible();
  // Freshly loaded, so it is gone from the database. (Playwright does not report a request that a
  // closing page sends, so there is nothing to count.)
  await expect(row).toHaveCount(0);
});

test("a library item deleted on its own page can be undone from the list", async ({
  signedInPage: page,
}) => {
  const title = `smoke-806-book-${stamp}`;
  const created = await page.request.post("/api/backlog", { data: { media_type: "book", title } });
  const { id } = await created.json();
  await page.goto(`/library/${id}`);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL(/\/library$/);
  await expect(page.getByText("Imaginary Quest")).toBeVisible();
  await expect(page.getByText(title, { exact: true })).toHaveCount(0);
  await undo(page).click();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  await page.request.delete(`/api/backlog/${id}`);
});

test("cancelling a workout can be undone", async ({ signedInPage: page }) => {
  // Another spec logs a set, which marks today's plan done and takes the button away.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  test.skip(!/\/\/(127\.0\.0\.1|localhost)[:/]/.test(url), "needs the throwaway stack");
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  const { error } = await createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .from("workout_plans")
    .update({ status: "planned" })
    .eq("date", today);
  expect(error).toBeNull();

  await page.goto("/fitness?tab=workouts");
  const cancel = page.getByRole("button", { name: "Cancel workout" }).first();
  await cancel.click();
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
  await undo(page).click();
  await expect(page.getByText("Cancelled", { exact: true })).toHaveCount(0);
  await expect(cancel).toBeVisible();
});

test("journal search finds an entry by words in any order", async ({ signedInPage: page }) => {
  await page.goto("/journal");
  await page.getByRole("tab", { name: "History" }).click();
  const box = page.getByLabel("Search all journal entries");
  await box.fill("book quiet");
  await expect(page.getByRole("status").getByText("1 entry")).toBeVisible();
  await expect(page.getByText("A quiet day. Finished the book.")).toBeVisible();
  await box.fill("zebra");
  await expect(page.getByText('No entries mention "zebra".')).toBeVisible();
});
