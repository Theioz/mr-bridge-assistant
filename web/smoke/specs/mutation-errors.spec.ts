import type { Page, Route } from "@playwright/test";
import { test, expect } from "../fixtures/auth";

/**
 * Regression guard for #792 — the #687 class (see tasks-mutation-errors.spec.ts) everywhere else.
 *
 * A failed write must say so and must not discard what was typed. Every assertion is on text the
 * user can see, because the original failure mode was that nothing appeared.
 */

const stamp = Date.now();

/** Fail one method on one URL; everything else goes through. */
async function failRequests(page: Page, url: string, method: string) {
  await page.route(url, async (route: Route) => {
    if (route.request().method() !== method) return route.fallback();
    await route.fulfill({ status: 500, contentType: "text/plain", body: "smoke-induced failure" });
  });
}

/** Next server actions POST to the current URL carrying a `next-action` header. */
async function failServerActions(page: Page, url: string) {
  await page.route(url, async (route: Route) => {
    const req = route.request();
    if (req.method() !== "POST" || !req.headers()["next-action"]) return route.fallback();
    await route.fulfill({ status: 500, contentType: "text/plain", body: "smoke-induced failure" });
  });
}

/** Next's own route announcer is also role=alert, so match on text. */
const alert = (page: Page, text: string | RegExp) =>
  page.getByRole("alert").filter({ hasText: text });

test("quick-log keeps the text and reports a failure", async ({ signedInPage: page }) => {
  const MEAL = `smoke-792-log-${stamp}`;
  await page.goto("/meals");
  const input = page.getByPlaceholder("What did you eat?");

  await failRequests(page, "**/api/meals/log", "POST");
  await input.fill(MEAL);
  await input.press("Enter");
  await expect(alert(page, "Couldn't log that meal")).toBeVisible();
  await expect(input).toHaveValue(MEAL);

  // A dropped connection rejects rather than returning a status; same contract.
  await page.unroute("**/api/meals/log");
  await page.route("**/api/meals/log", (r) => r.abort());
  await input.press("Enter");
  await expect(alert(page, "check your connection")).toBeVisible();
  await expect(input).toHaveValue(MEAL);

  await page.unroute("**/api/meals/log");
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/meals/log"));
  await input.press("Enter");
  const { id } = await (await saved).json();
  await expect(alert(page, "Couldn't log")).toHaveCount(0);
  await expect(input).toHaveValue("");
  // Reload rather than wait for router.refresh(): this checks the write, not the repaint.
  await page.reload();
  await expect(page.getByText(MEAL, { exact: true })).toBeVisible();

  await page.request.delete("/api/meals/log", { data: { id } });
});

test("a failed meal edit keeps the form open; a failed delete restores the row", async ({
  signedInPage: page,
}) => {
  const MEAL = `smoke-792-edit-${stamp}`;
  const created = await page.request.post("/api/meals/log", {
    data: { meal_type: "lunch", notes: MEAL },
  });
  const { id } = await created.json();
  await page.goto("/meals");

  await page.getByText(MEAL, { exact: true }).click();
  const name = page.getByPlaceholder("Food name");
  await name.fill(`${MEAL}-renamed`);
  await failRequests(page, "**/api/meals/log", "PATCH");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(alert(page, "Couldn't save that meal")).toBeVisible();
  await expect(name).toHaveValue(`${MEAL}-renamed`);

  await page.unroute("**/api/meals/log");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(name).toHaveCount(0);
  await page.reload();
  const renamed = page.getByText(`${MEAL}-renamed`, { exact: true });
  await expect(renamed).toBeVisible();

  await failRequests(page, "**/api/meals/log", "DELETE");
  const row = renamed.locator("..");
  await row.getByRole("button", { name: "Delete meal" }).click();
  await expect(renamed).toHaveCount(0);
  // The DELETE is sent when the 5 s undo window closes.
  await expect(alert(page, "Couldn't delete that meal")).toBeVisible({ timeout: 10_000 });
  await expect(renamed).toBeVisible();

  await page.request.delete("/api/meals/log", { data: { id } });
});

test("a failed calendar delete keeps the event and says so", async ({ signedInPage: page }) => {
  // The smoke account has no Google connection, so the event is stubbed.
  const day = new Date().toLocaleDateString("en-CA");
  await page.route("**/api/google/calendar/range**", (r) =>
    r.fulfill({
      json: {
        events: [
          {
            eventId: "smoke-792",
            title: "Smoke 792 event",
            start: day,
            end: day,
            allDay: true,
            calendarName: "Smoke",
            calendarType: "primary",
          },
        ],
      },
    }),
  );
  await failRequests(page, "**/api/google/calendar/events/**", "DELETE");
  await page.goto("/calendar");
  await page.getByText("Smoke 792 event").first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await dialog.getByRole("button", { name: "Confirm?" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(/Couldn't delete that event/);
});

test("library failures keep the draft, the share link and the item", async ({
  signedInPage: page,
}) => {
  const created = await page.request.post("/api/backlog", {
    data: { media_type: "book", title: `smoke-792-book-${stamp}` },
  });
  const { id } = await created.json();
  await page.goto(`/library/${id}`);

  await failRequests(page, `**/api/backlog/${id}`, "PATCH");
  const review = page.getByPlaceholder("Write a review…");
  await review.fill("a long review");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(alert(page, "Couldn't save your changes")).toBeVisible();
  await expect(review).toHaveValue("a long review");
  await expect(page.getByRole("button", { name: "Save changes" })).toBeEnabled();

  await page.getByRole("button", { name: "Generate share link" }).click();
  const stop = page.getByRole("button", { name: "Stop sharing" });
  await expect(stop).toBeVisible();
  await failRequests(page, `**/api/backlog/${id}/share`, "DELETE");
  await stop.click();
  await expect(alert(page, "the link still works")).toBeVisible();
  await expect(stop).toBeVisible();

  await failRequests(page, `**/api/backlog/${id}`, "DELETE");
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(alert(page, "Couldn't delete this item")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/library/${id}$`));

  await page.request.delete(`/api/backlog/${id}`);
});

test("habit failures surface, and a dashboard check-in is really saved", async ({
  signedInPage: page,
}) => {
  const HABIT = `smoke-792-habit-${stamp}`;
  await page.goto("/habits");
  await page.getByRole("button", { name: "+ Add" }).click();
  const name = page.getByPlaceholder("Habit name");
  await name.fill(HABIT);

  await failServerActions(page, "**/habits**");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(alert(page, "Couldn't add that habit")).toBeVisible();
  await expect(name).toHaveValue(HABIT);

  await page.unroute("**/habits**");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const box = page.getByRole("checkbox", { name: HABIT });
  await expect(box).toBeVisible();

  await failServerActions(page, "**/habits**");
  await box.click();
  await expect(alert(page, "Couldn't save that check-in")).toBeVisible();
  await expect(box).toHaveAttribute("aria-checked", "false");
  await page.unroute("**/habits**");

  // The dashboard upserted on a unique key that no longer existed: the box ticked, the write was
  // rejected, and only a reload showed it.
  await page.goto("/dashboard");
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
  await page.getByRole("checkbox", { name: HABIT }).click();
  await saved;
  await expect(page.getByRole("checkbox", { name: HABIT })).toBeEnabled();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: HABIT })).toHaveAttribute("aria-checked", "true");

  // Cleanup: archive the habit so repeated runs don't accumulate rows.
  await page.goto("/habits");
  await page.getByRole("button", { name: "Manage" }).click();
  await page.locator(".db-row", { hasText: HABIT }).getByTitle("Archive habit").click();
  await expect(page.getByRole("checkbox", { name: HABIT })).toHaveCount(0);
});
