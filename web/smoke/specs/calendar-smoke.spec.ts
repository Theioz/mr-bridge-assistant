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

test("the calendar shows events and cannot change them", async ({ signedInPage: page }) => {
  const day = new Date().toLocaleDateString("en-CA");
  await page.route("**/api/google/calendar/range**", (r) =>
    r.fulfill({
      json: {
        events: [
          {
            eventId: "smoke-808",
            title: "Smoke 808 event",
            start: day,
            end: day,
            allDay: true,
            calendarName: "Smoke",
            calendarType: "primary",
            location: "Room 1",
          },
        ],
      },
    }),
  );
  await page.goto("/calendar");
  await page.getByText("Smoke 808 event").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Room 1")).toBeVisible();
  await expect(dialog.getByRole("button")).toHaveCount(1); // Close
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("button", { name: "+ Event" })).toHaveCount(0);
});
