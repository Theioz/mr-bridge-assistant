// Unit tests for the client mutation helper (lib/mutate.ts, #792).
// Run with: node --experimental-strip-types --test src/__tests__/mutate.test.ts
// (from the web/ directory)
//
// Each case is a way a write can fail while `await fetch()` still looks fine to its caller.

import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { mutate } from "../lib/mutate.ts";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function reply(res: Response | (() => never)) {
  const calls: { url: string; init: RequestInit }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return typeof res === "function" ? res() : res;
  }) as typeof fetch;
  return calls;
}

const save = () =>
  mutate<{ id: number }>("/api/x", { method: "PATCH", body: { a: 1 }, failure: "Couldn't save" });

test("success returns the parsed body and sends JSON", async () => {
  const calls = reply(Response.json({ id: 7 }));
  assert.deepEqual(await save(), { ok: true, data: { id: 7 } });
  assert.equal(calls[0].init.method, "PATCH");
  assert.equal(calls[0].init.body, '{"a":1}');
  assert.deepEqual(calls[0].init.headers, { "Content-Type": "application/json" });
});

test("204 is a success with no body", async () => {
  reply(new Response(null, { status: 204 }));
  assert.equal((await save()).ok, true);
});

test("a server error is a failure carrying the server's reason", async () => {
  reply(Response.json({ error: "Not found" }, { status: 404 }));
  assert.deepEqual(await save(), { ok: false, error: "Couldn't save: Not found" });
});

test("a non-JSON error page is still a failure", async () => {
  reply(new Response("<h1>Bad gateway</h1>", { status: 502 }));
  assert.deepEqual(await save(), { ok: false, error: "Couldn't save — try again." });
});

test("a dropped connection resolves to a failure instead of rejecting", async () => {
  reply(() => {
    throw new TypeError("Failed to fetch");
  });
  const res = await save();
  assert.equal(res.ok, false);
  assert.match(res.ok ? "" : res.error, /^Couldn't save — check your connection/);
});

test("a followed redirect to /login is a failure, not a 200", async () => {
  const page = new Response("<html>Sign in</html>", { status: 200 });
  Object.defineProperty(page, "redirected", { value: true });
  reply(page);
  const res = await save();
  assert.match(res.ok ? "" : res.error, /session has expired/);
});

test("a 200 that is not JSON, or that carries an error, is a failure", async () => {
  reply(new Response("ok", { status: 200 }));
  assert.equal((await save()).ok, false);
  reply(Response.json({ error: "half done" }));
  assert.deepEqual(await save(), { ok: false, error: "Couldn't save: half done" });
});
