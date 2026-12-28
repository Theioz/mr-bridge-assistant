// Unit tests for the Meals page's history and trend loading (#802).
// Run with: node --experimental-strip-types --test src/__tests__/meal-history.test.ts

import assert from "node:assert/strict";
import { test } from "node:test";
import { allRows, historyDays, nextHistoryDays } from "../lib/nutrition/meal-history.ts";

test("only a sensible history param is used", () => {
  assert.equal(historyDays("20"), 20);
  for (const bad of [undefined, "", "abc", "3", "-9", "7.5", "99999", ["20", "30"]]) {
    assert.equal(historyDays(bad), 6);
  }
});

test("a step back reaches past a gap in the log", () => {
  assert.equal(nextHistoryDays("2026-12-28", "2026-12-21"), 20);
  assert.equal(nextHistoryDays("2026-12-28", "2026-10-28"), 74);
});

test("rows past the API's limit are fetched, and an error is not an empty list", async () => {
  const table = Array.from({ length: 2300 }, (_, i) => i);
  const got = await allRows(async (from, to) => ({ data: table.slice(from, to + 1), error: null }));
  assert.deepEqual(got, table);
  await assert.rejects(
    allRows(async () => ({ data: null, error: { message: "down" } })),
    /down/,
  );
});
