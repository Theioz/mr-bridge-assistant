// Unit tests for the short-lived shared lookup behind travel mode (#812).
// Run with: node --experimental-strip-types --test src/__tests__/shared-for.test.ts

import assert from "node:assert/strict";
import { test } from "node:test";
import { sharedFor, type SharedStore } from "../lib/shared-for.ts";

test("callers share one load, in flight and until it expires", async () => {
  const store: SharedStore<number> = new Map();
  let loads = 0;
  const load = async () => ++loads;
  const both = [sharedFor(store, "a", 100, load, 0), sharedFor(store, "a", 100, load, 0)];
  assert.deepEqual(await Promise.all(both), [1, 1]);
  assert.equal(await sharedFor(store, "a", 100, load, 99), 1);
  assert.equal(await sharedFor(store, "a", 100, load, 100), 2);
});

test("a failure is not kept", async () => {
  const store: SharedStore<string> = new Map();
  await assert.rejects(sharedFor(store, "a", 100, () => Promise.reject(new Error("down")), 0));
  assert.equal(await sharedFor(store, "a", 100, async () => "up", 1), "up");
});

test("another key loads its own value, and expired entries are dropped", async () => {
  const store: SharedStore<string> = new Map();
  await sharedFor(store, "yesterday", 100, async () => "old", 0);
  assert.equal(await sharedFor(store, "today", 100, async () => "new", 200), "new");
  assert.deepEqual([...store.keys()], ["today"]);
});
