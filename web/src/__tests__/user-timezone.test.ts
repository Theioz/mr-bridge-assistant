import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { mealTypeAt } from "../lib/meals/meal-type.ts";
import { HOME_TZ, hourNow, setUserTz, todayString, userTz } from "../lib/timezone.ts";

// #805: "today" follows the owner. The zone is set while the server runs, not when it is deployed.

afterEach(() => setUserTz(null));

test("the zone set by the owner is the default of every date helper", () => {
  const inZone = (tz: string) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
  // These two are never on the same date.
  for (const tz of ["Pacific/Kiritimati", "Pacific/Niue"]) {
    setUserTz(tz);
    assert.equal(userTz(), tz);
    assert.equal(todayString(), inZone(tz));
  }
  assert.notEqual(inZone("Pacific/Kiritimati"), inZone("Pacific/Niue"));
});

test("nothing set, or a zone that does not exist, means home", () => {
  for (const tz of [null, "", "Mars/Olympus"]) {
    setUserTz("Europe/Rome");
    setUserTz(tz);
    assert.equal(userTz(), HOME_TZ);
  }
});

test("the hour is 0 at midnight, never 24", () => {
  const midnightInRome = new Date("2026-06-30T22:00:00Z");
  assert.equal(hourNow("Europe/Rome", midnightInRome), 0);
  assert.equal(hourNow("America/Los_Angeles", midnightInRome), 15);
});

test("a photo taken at 08:00 local is breakfast wherever that is", () => {
  const eightInTokyo = new Date("2026-06-30T23:00:00Z");
  assert.equal(mealTypeAt(hourNow("Asia/Tokyo", eightInTokyo)), "breakfast");
  assert.deepEqual([0, 3, 4, 11, 15, 21].map(mealTypeAt), [
    "snack",
    "snack",
    "breakfast",
    "lunch",
    "dinner",
    "snack",
  ]);
});
