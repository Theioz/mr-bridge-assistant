// Unit tests for turning habit_streaks rows into current/best streaks (#812).
// Run with: node --experimental-strip-types --test src/__tests__/habit-streaks.test.ts

import assert from "node:assert/strict";
import { test } from "node:test";
import { habitStreaks } from "../lib/streaks.ts";

const row = (last_date: string) => ({ habit_id: "h", best: 9, last_run: 4, last_date });

test("the latest run is current through today or yesterday", () => {
  assert.deepEqual(habitStreaks([row("2027-01-01")], "2027-01-01"), { h: { current: 4, best: 9 } });
  assert.deepEqual(habitStreaks([row("2026-12-31")], "2027-01-01"), { h: { current: 4, best: 9 } });
});

test("a run that ended before yesterday is over, and best is kept", () => {
  assert.deepEqual(habitStreaks([row("2026-12-30")], "2027-01-01"), { h: { current: 0, best: 9 } });
});
