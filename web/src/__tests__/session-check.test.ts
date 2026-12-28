// Unit tests for the signed-out / auth-unavailable distinction (#843).
// Run with: node --experimental-strip-types --test src/__tests__/session-check.test.ts

import assert from "node:assert/strict";
import { test } from "node:test";
import { authUnavailable } from "../lib/supabase/session-check.ts";

test("a definite answer is not an outage", () => {
  assert.equal(authUnavailable(null), false);
  for (const status of [400, 401, 403, 404]) assert.equal(authUnavailable({ status }), false);
});

test("a server error, rate limit or timeout is an outage", () => {
  for (const status of [408, 429, 500, 502, 503, 504]) {
    assert.equal(authUnavailable({ status }), true, String(status));
  }
});

test("a dropped connection has no HTTP status and is an outage", () => {
  assert.equal(authUnavailable({ status: 0 }), true);
  assert.equal(authUnavailable({}), true);
});
