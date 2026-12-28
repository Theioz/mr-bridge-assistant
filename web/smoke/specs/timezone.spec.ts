import { createClient } from "@supabase/supabase-js";
import { test, expect } from "../fixtures/auth";

// #805: abroad, "today" is the day where the owner is.

const HOME = "America/Los_Angeles";
const dateIn = (timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
// At any moment one of these is on another date than home.
const AWAY = ["Pacific/Kiritimati", "Pacific/Pago_Pago"].find((tz) => dateIn(tz) !== dateIn(HOME))!;

test.use({ timezoneId: AWAY });

test("abroad, the app offers to switch and a meal then lands on the local date", async ({
  signedInPage: page,
  consoleErrors,
}) => {
  const html = page.locator("html");
  const offer = page.getByRole("button", { name: /^Use .* time$/ });
  const setting = page.getByRole("combobox", { name: "Time zone" });
  const notes = `smoke-805-${Date.now()}`;
  try {
    await page.goto("/meals");
    await expect(html).toHaveAttribute("data-tz", HOME);
    await offer.click();
    await expect(html).toHaveAttribute("data-tz", AWAY);
    await expect(offer).toHaveCount(0);

    const logged = await page.request.post("/api/meals/log", {
      data: { meal_type: "snack", notes, calories: 1 },
    });
    expect(logged.ok()).toBe(true);
    const db = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
    await db.auth.signInWithPassword({
      email: process.env.SMOKE_TEST_EMAIL!,
      password: process.env.SMOKE_TEST_PASSWORD!,
    });
    const { data } = await db.from("meal_log").select("date").eq("notes", notes);
    expect(data).toEqual([{ date: dateIn(AWAY) }]);
    await db.from("meal_log").delete().eq("notes", notes);
    // Shows how old food is, which the server and the browser must agree on.
    await page.goto("/inventory");
  } finally {
    await page.goto("/settings");
    await expect(setting).toHaveValue(AWAY);
    await setting.selectOption("");
    await expect(html).toHaveAttribute("data-tz", HOME);
  }

  // "Not now" is remembered.
  await page.getByRole("button", { name: "Not now" }).click();
  await page.reload();
  await expect(setting).toHaveValue("");
  await expect(offer).toHaveCount(0);
  expect(consoleErrors).toEqual([]);
});
