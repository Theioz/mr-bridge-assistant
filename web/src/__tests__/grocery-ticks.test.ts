// Unit tests for grocery-list ticks (#803).
// Run with: node --experimental-strip-types --test src/__tests__/grocery-ticks.test.ts

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseTicks, serializeTicks } from "../lib/nutrition/grocery-ticks.ts";

test("ticks last the day they were made", () => {
  const saved = serializeTicks(new Set(["|Tomatoes"]), "2026-12-28");
  assert.deepEqual([...parseTicks(saved, "2026-12-28")], ["|Tomatoes"]);
  assert.equal(parseTicks(saved, "2026-12-29").size, 0);
});

test("anything unreadable is no ticks", () => {
  for (const raw of [null, "", "{", "null", '"x"', '{"date":"2026-12-28","items":3}']) {
    assert.equal(parseTicks(raw, "2026-12-28").size, 0);
  }
});
