// A failed write while editing or deleting a task series must stop and say so (#823).
// Run with: node --experimental-strip-types --test src/__tests__/series-write-errors.test.ts
// (from the web/ directory)

import assert from "node:assert/strict";
import { test } from "node:test";
import { deleteSeries } from "../lib/tasks/series.ts";
import { FakeSupabase } from "./helpers/fake-supabase.ts";

const args = { userId: "u1", seriesId: "s1" };

function seeded() {
  return new FakeSupabase({
    task_series: [{ id: "s1", user_id: "u1" }],
    tasks: [
      { id: "t1", series_id: "s1", user_id: "u1", status: "active", occurrence_date: "2999-01-01" },
      {
        id: "t2",
        series_id: "s1",
        user_id: "u1",
        status: "completed",
        occurrence_date: "2020-01-01",
      },
    ],
  });
}

test("deleting a series removes its upcoming tasks and keeps the completed ones", async () => {
  const db = seeded();
  assert.deepEqual(await deleteSeries({ supabase: db.client, ...args }), { ok: true });
  assert.equal(db.table("task_series").length, 0);
  assert.deepEqual(
    db.table("tasks").map((t) => t.id),
    ["t2"],
  );
});

test("the series survives when its upcoming tasks can't be removed", async () => {
  // Deleting it anyway would leave them behind as ordinary tasks nobody can clear in one go.
  const db = seeded();
  db.failures.set("tasks:delete", "boom");
  assert.deepEqual(await deleteSeries({ supabase: db.client, ...args }), {
    ok: false,
    error: "boom",
  });
  assert.equal(db.table("task_series").length, 1);
  assert.equal(db.table("tasks").length, 2);
});
