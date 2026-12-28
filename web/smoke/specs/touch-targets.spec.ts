import { devices } from "@playwright/test";
import { SETTINGS_TABS } from "../../src/lib/settings-tabs";
import { test, expect } from "../fixtures/auth";

/**
 * On a phone every button, tab and picker is at least 44x44 (#795). The floor is one rule in
 * globals.css; this catches a control that escapes it, and a page the floor makes too wide.
 */

const { userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];
const viewport = { width: 375, height: 812 };
test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

/** Pages, and the tabs inside them that have no address of their own. */
const VIEWS: { path: string; tab?: string }[] = [
  { path: "/dashboard" },
  { path: "/fitness" },
  { path: "/fitness", tab: "This Week's Workouts" },
  { path: "/fitness", tab: "Records" },
  { path: "/habits" },
  { path: "/tasks" },
  { path: "/weekly" },
  { path: "/journal" },
  { path: "/meals" },
  { path: "/meals", tab: "Recipes" },
  { path: "/meals", tab: "Scanner" },
  { path: "/meals", tab: "Ideas" },
  { path: "/meals", tab: "Trends" },
  { path: "/meals/groceries" },
  { path: "/inventory" },
  { path: "/jobs" },
  { path: "/library" },
  { path: "/calendar" },
  { path: "/notifications" },
  ...SETTINGS_TABS.map((t) => ({ path: `/settings?tab=${t.key}` })),
];

test("controls are big enough to tap", async ({ signedInPage: page }) => {
  test.setTimeout(240_000);
  const small: string[] = [];
  for (const { path, tab } of VIEWS) {
    const view = tab ? `${path} › ${tab}` : path;
    await page.goto(path);
    await expect(
      page.locator("#main-content").locator("button, h1").filter({ visible: true }).first(),
    ).toBeVisible();
    if (tab) {
      const name = { name: tab, exact: true };
      await page.getByRole("tab", name).or(page.getByRole("button", name)).click();
    }
    await page.waitForTimeout(700); // Charts and lists load after the page.
    const found = await page.evaluate((screenWidth) => {
      const sel =
        "button, select, [role=tab], [role=button], input[type=date], input[type=number], input[type=time]";
      const out = [...document.querySelectorAll<HTMLElement>(`#main-content :is(${sel})`)]
        .filter((el) => el.checkVisibility({ visibilityProperty: true }))
        .map((el) => ({ el, box: el.getBoundingClientRect() }))
        .filter(({ box }) => box.width > 1 && (box.width < 43.5 || box.height < 43.5))
        .map(
          ({ el, box }) =>
            `${el.tagName.toLowerCase()} "${(el.ariaLabel ?? el.textContent ?? "").trim().slice(0, 40)}" ${Math.round(box.width)}x${Math.round(box.height)}`,
        );
      // Not innerWidth: a phone zooms out to fit a page that is too wide, and innerWidth grows with it.
      const wide = document.documentElement.scrollWidth - screenWidth;
      if (wide > 0) out.push(`the page is ${wide}px too wide`);
      return [...new Set(out)];
    }, viewport.width);
    small.push(...found.map((f) => `${view}: ${f}`));
  }
  expect(small).toEqual([]);
});

test("a short calendar event does not cover the next one", async ({ signedInPage: page }) => {
  // The smoke account has no Google connection, so the events are stubbed.
  const day = new Date().toLocaleDateString("en-CA");
  const event = (eventId: string, from: string, to: string) => ({
    eventId,
    title: eventId,
    start: `${day}T${from}:00`,
    end: `${day}T${to}:00`,
    allDay: false,
    calendarName: "Smoke",
    calendarType: "primary",
  });
  await page.route("**/api/google/calendar/range**", (r) =>
    r.fulfill({
      json: { events: [event("First", "12:00", "12:30"), event("Second", "12:30", "13:00")] },
    }),
  );
  await page.goto("/calendar");
  const first = await page.getByRole("button", { name: "First" }).boundingBox();
  const second = await page.getByRole("button", { name: "Second" }).boundingBox();
  expect(first!.y + first!.height).toBeLessThanOrEqual(second!.y + 1);
});
