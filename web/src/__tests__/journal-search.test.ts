import { test } from "node:test";
import assert from "node:assert/strict";
import { matchSnippet, searchEntries } from "../lib/journal/search.ts";

const entries = [
  { id: 1, responses: { best_moment: "Coffee with Ana" }, free_write: "Long walk by the lake" },
  { id: 2, responses: {}, free_write: "Tired. No walk." },
  { id: 3, responses: { challenge: "100% focus" }, free_write: null },
];
const ids = (q: string) => searchEntries(entries, q).map((e) => e.id);

test("every word must appear, in any field and any case", () => {
  assert.deepEqual(ids("walk"), [1, 2]);
  assert.deepEqual(ids("WALK ana"), [1]);
  assert.deepEqual(ids("walk nowhere"), []);
});

test("a blank query finds nothing, and symbols are plain text", () => {
  assert.deepEqual(ids("  "), []);
  assert.deepEqual(ids("100%"), [3]);
  assert.deepEqual(ids(".*"), []);
});

test("the snippet shows the match, cut on a word", () => {
  assert.equal(matchSnippet(entries[0], "lake"), "Long walk by the lake");
  const long = { responses: {}, free_write: `${"filler ".repeat(30)}target ${"tail ".repeat(60)}` };
  const snippet = matchSnippet(long, "target");
  assert.match(snippet, /^… filler .*target tail .* …$/);
  assert.ok(snippet.length < 170);
});
