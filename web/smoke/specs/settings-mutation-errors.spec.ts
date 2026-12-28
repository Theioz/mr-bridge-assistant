import type { Page, Route } from "@playwright/test";
import { test, expect } from "../fixtures/auth";

/**
 * Regression guard for #823 — the rest of the #792 class (see mutation-errors.spec.ts).
 *
 * Settings, notifications and the theme toggle save through server actions. Each must say when the
 * save failed, and must not keep showing a value that was never stored.
 */

/** Next server actions POST to the current URL carrying a `next-action` header. */
async function failServerActions(page: Page) {
  await page.route("**/*", async (route: Route) => {
    const req = route.request();
    if (req.method() !== "POST" || !req.headers()["next-action"]) return route.fallback();
    await route.fulfill({ status: 500, contentType: "text/plain", body: "smoke-induced failure" });
  });
}

/** Next's own route announcer is also role=alert, so match on text. */
const alert = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });

test("a failed profile save keeps the text and never says Saved", async ({
  signedInPage: page,
}) => {
  await page.goto("/settings");
  const name = page.locator("#field-name");
  const typed = `smoke-823-${Date.now()}`;
  await failServerActions(page);
  await name.fill(typed);
  await name.press("Enter");
  await expect(alert(page, "Couldn't save")).toBeVisible();
  await expect(name).toHaveValue(typed);
  await expect(page.getByRole("button", { name: "Saved" })).toHaveCount(0);
});

test("a failed fitness choice goes back to the saved one", async ({ signedInPage: page }) => {
  await page.goto("/settings?tab=fitness");
  const tag = page.getByPlaceholder(/Add other equipment/);
  await failServerActions(page);
  await tag.fill("smoke-823-tag");
  await tag.press("Enter");
  await expect(alert(page, "Couldn't save your equipment")).toBeVisible();
  await expect(page.getByRole("button", { name: /Remove smoke-823-tag/i })).toHaveCount(0);
  await expect(tag).toHaveValue("smoke-823-tag");
});

test("equipment: a failed add keeps the form, and a new item can be removed at once", async ({
  signedInPage: page,
}) => {
  const item = `smoke-823-${Date.now()}`;
  await page.goto("/settings?tab=fitness");
  await page.getByLabel("Equipment type").selectOption("_custom");
  const name = page.getByPlaceholder("Equipment name");
  await name.fill(item);
  const add = page.getByRole("button", { name: "Add", exact: true });

  await failServerActions(page);
  await add.click();
  await expect(alert(page, "Couldn't add that equipment")).toBeVisible();
  await expect(name).toHaveValue(item);

  await page.unroute("**/*");
  await add.click();
  const row = page.getByText(new RegExp(item, "i"));
  await expect(row).toBeVisible();

  // The new row used to carry a made-up id, so removing it before a reload removed nothing.
  const removed = page.waitForResponse((r) => !!r.request().headers()["next-action"] && r.ok());
  await page.getByRole("button", { name: new RegExp(`Remove ${item}`, "i") }).click();
  await expect(row).toHaveCount(0);
  await removed;
  await page.reload();
  await expect(page.getByLabel("Equipment type")).toBeVisible();
  await expect(row).toHaveCount(0);
});

test("a failed watchlist add restores the ticker to the box", async ({ signedInPage: page }) => {
  await page.route("**/api/stocks/validate**", (r) => r.fulfill({ json: { valid: true } }));
  await page.goto("/settings?tab=watchlists");
  await failServerActions(page);
  const box = page.getByPlaceholder(/ticker/i);
  await box.fill("ZZSMK");
  await box.press("Enter");
  await expect(alert(page, "Couldn't add ZZSMK")).toBeVisible();
  await expect(box).toHaveValue("ZZSMK");
  await expect(page.getByRole("button", { name: /Remove ZZSMK/ })).toHaveCount(0);
});

test("a theme that wasn't saved to the account says so", async ({ signedInPage: page }) => {
  await page.goto("/settings?tab=appearance");
  await failServerActions(page);
  await page.getByRole("radio", { name: "Dark" }).click();
  await expect(alert(page, "couldn't be saved to your account")).toBeVisible();

  await page.goto("/dashboard");
  await page
    .getByRole("button", { name: /^Theme:/ })
    .first()
    .click();
  await expect(alert(page, "couldn't be saved to your account")).toBeVisible();
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(alert(page, "couldn't be saved to your account")).toHaveCount(0);
});
