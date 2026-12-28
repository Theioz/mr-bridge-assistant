// Unit tests for planning a recipe from the app (#800).
// Run with: node --experimental-strip-types --test src/__tests__/plan-recipe.test.ts

import assert from "node:assert/strict";
import { test } from "node:test";
import { FakeSupabase } from "./helpers/fake-supabase.ts";
import { planRecipe, removePlan } from "../lib/nutrition/plan-recipe.ts";

const USER = "u1";
const DAYS = ["2026-12-31", "2027-01-01"];
const ask = { recipe_id: "r1", date: "2027-01-01", meal_type: "dinner" };

function seeded(plan?: Record<string, unknown>) {
  return new FakeSupabase({
    recipes: [
      { id: "r1", user_id: USER, name: "Soup" },
      { id: "theirs", user_id: "u2", name: "Not mine" },
    ],
    meal_plans: plan
      ? [{ id: "p1", user_id: USER, date: ask.date, meal_type: "dinner", name: "Curry", ...plan }]
      : [],
  });
}

test("a free slot is planned", async () => {
  const db = seeded();
  assert.equal((await planRecipe(db.client, USER, DAYS, ask)).ok, true);
  const [row] = db.table("meal_plans");
  assert.equal(row.recipe_id, "r1");
  assert.equal(row.status, "planned");
});

test("a held slot is replaced only when the caller names the plan it holds", async () => {
  const db = seeded({ status: "planned" });
  for (const replaces of [undefined, "p0"]) {
    const res = await planRecipe(db.client, USER, DAYS, { ...ask, replaces });
    assert.equal(res.ok, false);
    assert.match(res.ok ? "" : res.error, /Curry is already planned/);
  }
  assert.equal(db.table("meal_plans")[0].recipe_id, undefined);

  assert.equal((await planRecipe(db.client, USER, DAYS, { ...ask, replaces: "p1" })).ok, true);
  assert.equal(db.table("meal_plans").length, 1);
  assert.equal(db.table("meal_plans")[0].recipe_id, "r1");
});

test("an eaten meal is neither replaced nor removed", async () => {
  const db = seeded({ status: "eaten" });
  const res = await planRecipe(db.client, USER, DAYS, { ...ask, replaces: "p1" });
  assert.equal(res.ok ? 0 : res.status, 409);
  assert.equal((await removePlan(db.client, USER, "p1")).ok, false);
  assert.equal(db.table("meal_plans")[0].status, "eaten");
});

test("a day off the page, a bad meal and someone else's recipe are refused", async () => {
  const db = seeded();
  for (const [bad, status] of [
    [{ date: "2027-01-02" }, 400],
    [{ meal_type: "brunch" }, 400],
    [{ recipe_id: "theirs" }, 404],
  ] as const) {
    const res = await planRecipe(db.client, USER, DAYS, { ...ask, ...bad });
    assert.equal(res.ok ? 0 : res.status, status);
  }
  assert.equal(db.table("meal_plans").length, 0);
});

test("only the owner removes a plan", async () => {
  const db = seeded({ status: "planned" });
  assert.equal((await removePlan(db.client, "u2", "p1")).ok, false);
  assert.equal((await removePlan(db.client, USER, "p1")).ok, true);
  assert.equal(db.table("meal_plans").length, 0);
});
