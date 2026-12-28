// Unit tests for the day a meal is logged to (#801).
// Run with: node --experimental-strip-types --test src/__tests__/log-date.test.ts

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseLogDate } from "../lib/log-date.ts";

const TODAY = "2026-12-28";

test("no date means today", () => {
  assert.deepEqual(parseLogDate(undefined, TODAY), { ok: true, date: TODAY });
  assert.deepEqual(parseLogDate(null, TODAY), { ok: true, date: TODAY });
});

test("today and past days are accepted", () => {
  assert.deepEqual(parseLogDate("2026-12-27", TODAY), { ok: true, date: "2026-12-27" });
  assert.deepEqual(parseLogDate(TODAY, TODAY), { ok: true, date: TODAY });
});

test("future, malformed and impossible days are refused", () => {
  for (const bad of [
    "2026-12-29",
    "2026-02-30",
    "12/27/2026",
    "2026-12-27T08:00:00Z",
    "",
    20261227,
  ]) {
    assert.equal(parseLogDate(bad, TODAY).ok, false, String(bad));
  }
});
