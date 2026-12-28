import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test, expect } from "../fixtures/auth";

// The axe sweep in a11y.spec.ts sees each page as it opens. These are the parts a click away.

async function expectNoSeriousViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const blocking = violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  expect(blocking.map((v) => `${v.id}: ${v.nodes[0].target.join(" ")}`)).toEqual([]);
}

test("every library dialog traps focus, closes on Escape and gives focus back", async ({
  signedInPage: page,
}) => {
  await page.goto("/library");
  const add = page.getByRole("button", { name: "Add", exact: true });
  const cases = [
    { opener: page.getByRole("button", { name: "Import" }), title: "Import from IMDb" },
    { opener: add, title: "What are you adding?" },
  ];
  for (const { opener, title } of cases) {
    const dialog = page.getByRole("dialog", { name: title });
    // The page is painted before its buttons work.
    await expect(async () => {
      await opener.click();
      await expect(dialog).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await expectNoSeriousViolations(page);
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press("Tab");
      await expect(dialog.locator(":focus")).toHaveCount(1);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  }

  await add.click();
  await page.getByRole("button", { name: "Movie" }).click();
  const search = page.getByRole("dialog", { name: /^Add a / });
  await expect(search.getByRole("textbox")).toBeFocused();
  await expectNoSeriousViolations(page);
  await page.keyboard.press("Escape");
  await expect(search).toHaveCount(0);
  // The picker that led here is gone, so focus goes to what opened the picker.
  await expect(add).toBeFocused();
});

test("arrow keys move along a tab bar", async ({ signedInPage: page }) => {
  await page.goto("/inventory");
  const tab = (name: string) => page.getByRole("tab", { name });
  await expect(async () => {
    await tab("Kitchen").focus();
    await page.keyboard.press("ArrowRight");
    await expect(tab("List")).toHaveAttribute("aria-selected", "true", { timeout: 1_000 });
  }).toPass();
  await expect(tab("List")).toBeFocused();
  await page.keyboard.press("End");
  await expect(tab("Catalog")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(tab("Kitchen")).toHaveAttribute("aria-selected", "true");
});

test("the photo scanner has no unnamed buttons", async ({ signedInPage: page }) => {
  await page.goto("/meals?tab=scanner");
  await expect(page.getByRole("tab", { name: "Scanner" })).toHaveAttribute("aria-selected", "true");
  await expectNoSeriousViolations(page);
});

test("an address that does not exist says so", async ({ signedInPage: page }) => {
  await page.goto("/no-such-page");
  await expect(page.getByRole("heading", { name: "There is no page here" })).toBeVisible();
  await page.goto("/library/11111111-1111-4111-8111-111111111111");
  await expect(
    page.getByRole("heading", { name: "That title is not in your library" }),
  ).toBeVisible();
  await page.goto("/share/library/nothing");
  await expect(page.getByRole("heading", { name: "This link does not work" })).toBeVisible();
});
