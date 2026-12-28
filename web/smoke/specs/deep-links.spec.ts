import { test, expect } from "../fixtures/auth";

// Links that notifications, the Android shortcuts and the share sheet rely on (#804).

test("a link opens the tab it names, and the address follows the tab", async ({
  signedInPage: page,
}) => {
  await page.goto("/fitness?tab=workouts");
  await expect(page.getByText("Weekly program")).toBeVisible();
  await page.getByRole("button", { name: "Records", exact: true }).click();
  await expect(page).toHaveURL(/\/fitness\?tab=records$/);
  await page.reload();
  await expect(page.getByText("Personal records")).toBeVisible();
  await page.getByRole("button", { name: "Overview", exact: true }).click();
  await expect(page).toHaveURL(/\/fitness$/);

  await page.goto("/meals?tab=nonsense");
  await expect(page.getByText("Your kitchen")).toBeVisible();
});

test("every shortcut in the web app manifest opens a page", async ({ signedInPage: page }) => {
  const { shortcuts } = await (await page.request.get("/manifest.json")).json();
  expect(shortcuts.length).toBeGreaterThan(0);
  for (const { url } of shortcuts as { url: string }[]) {
    expect((await page.goto(url))!.status(), url).toBe(200);
    expect(page.url()).toContain(url);
  }
});

test("the Ideas tab starts from what is in the kitchen", async ({ signedInPage: page }) => {
  await page.goto("/meals?tab=ideas");
  const onHand = page.getByLabel("Ingredients on hand");
  await expect(onHand).toHaveValue(/Milk/);
  await expect(onHand).not.toHaveValue(/Spinach/); // Expired yesterday.
  const sent = page.waitForRequest("**/api/meals/suggest");
  await page.route("**/api/meals/suggest", (r) => r.fulfill({ json: { suggestions: [] } }));
  await page.getByRole("button", { name: "Get suggestions" }).click();
  expect((await sent).postDataJSON().ingredients).toContain("Milk");
});

test("photos shared to the Android app land in the scanner", async ({ signedInPage: page }) => {
  // Stands in for the shell's SharedPhoto plugin.
  await page.addInitScript(() => {
    const queue = ["/9j/4AAQ"];
    Object.assign(window, {
      shareAnother: () => queue.push("/9j/4AAQ"),
      Capacitor: {
        Plugins: {
          SharedPhoto: {
            take: async () => (queue.length ? { data: queue.shift(), type: "image/jpeg" } : {}),
          },
        },
      },
    });
  });
  await page.goto("/meals?tab=scanner");
  await expect(page.getByText("Shared photo")).toHaveCount(1);
  await page.evaluate(() => {
    (window as unknown as { shareAnother: () => void }).shareAnother();
    window.dispatchEvent(new Event("mrb:shared-photo"));
  });
  await expect(page.getByText("Shared photo")).toHaveCount(2);
});
