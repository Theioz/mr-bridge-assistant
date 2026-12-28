import { test, expect } from "../fixtures/auth";

// The test account has no Google connection. The page must say so, rather than show an empty week
// or an error, and the API must not report missing server configuration.
test("calendar without a Google connection points to Settings", async ({
  signedInPage: page,
  consoleErrors,
}) => {
  const range = page.waitForResponse((r) => r.url().includes("/api/google/calendar/range"));
  await page.goto("/calendar");
  expect(await (await range).json()).toMatchObject({ not_connected: true });

  await expect(page.getByText("Google Calendar is not connected")).toBeVisible();
  await expect(
    page.locator("#main-content").getByRole("link", { name: "Settings" }),
  ).toHaveAttribute("href", "/settings");
  expect(consoleErrors).toHaveLength(0);
});
