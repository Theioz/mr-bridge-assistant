// Every API route, called the way Next calls it (#817).
//
// The proxy turns signed-out callers away first, but it is one line of config away from being
// skipped for a path, and the service client behind many of these handlers ignores row security.
// So each handler must refuse on its own, before it reads the request or the database. A new
// route is covered the moment its file exists.

import assert from "node:assert/strict";
import { globSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { NextRequest } from "next/server.js";
import { API_DIR, loadRoute, session } from "./helpers/load-route.ts";
import { FakeSupabase } from "./helpers/fake-supabase.ts";

const ID = "11111111-1111-4111-8111-111111111111";
const params = Promise.resolve({ id: ID, sessionId: ID });
const files = globSync("**/route.ts", { cwd: API_DIR }).sort();

const request = (file: string, method: string, body?: unknown) =>
  new NextRequest(`http://app.test/api/${file.replace(/\/route\.ts$/, "")}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

/** Where a provider sends the browser back to. They end in a page, so they redirect instead. */
const REDIRECTS = /^auth\/.*\/callback\//;

before(() => {
  process.env.CRON_SECRET = "s3cret";
  process.env.OWNER_USER_ID = "owner";
});
after(() => {
  delete process.env.CRON_SECRET;
  delete process.env.OWNER_USER_ID;
});

describe("signed out", () => {
  it("finds the routes", () => assert.ok(files.length >= 50, `${files.length} files`));

  for (const file of files) {
    it(file, async () => {
      session.user = null;
      session.db = null; // Any query throws.
      for (const [method, handler] of await loadRoute(join(API_DIR, file))) {
        const res = await handler(request(file, method, method === "GET" ? undefined : {}), {
          params,
        });
        if (REDIRECTS.test(file)) {
          assert.equal(res.status, 307, method);
          assert.match(res.headers.get("location")!, /\/(login|settings\?error=\w+)$/);
        } else {
          assert.equal(res.status, 401, `${method} answered ${res.status}`);
        }
      }
    });
  }
});

describe("signed in", () => {
  /** The routes that read a JSON body, by how they are written. */
  const reads = files.filter((f) => !/^(cron|internal|auth|sync|vitals)\//.test(f));

  it("a body that is not JSON is a 400, never a crash", async () => {
    session.user = { id: "u1" };
    session.db = new FakeSupabase({ backlog_items: [{ id: ID, user_id: "u1" }] });
    let checked = 0;
    for (const file of reads) {
      for (const [method, handler] of await loadRoute(join(API_DIR, file))) {
        if (!/readBody|write\(/.test(handler.toString())) continue;
        const req = new NextRequest("http://app.test/api/x", { method, body: "{" });
        const res = await handler(req, { params });
        assert.equal(res.status, 400, `${method} ${file} answered ${res.status}`);
        assert.equal((await res.json()).error, "Invalid JSON");
        checked++;
      }
    }
    assert.ok(checked >= 20, `${checked} handlers`);
  });

  const call = async (file: string, method: string, body: unknown, db = new FakeSupabase()) => {
    session.user = { id: "u1" };
    session.db = db;
    const handler = (await loadRoute(join(API_DIR, file))).get(method)!;
    const res = await handler(request(file, method, body), { params });
    return { status: res.status, body: await res.json(), db };
  };

  it("a meal needs only its type, and is logged to today", async () => {
    const { todayString } = await import("../lib/timezone.ts");
    const res = await call("meals/log/route.ts", "POST", { meal_type: "lunch", notes: "Soup" });
    assert.equal(res.status, 201);
    const [row] = res.db.table("meal_log");
    assert.equal(row.date, todayString());
    assert.equal(row.source, "manual");
    assert.equal("origin" in row, false);
  });

  it("a refused meal says which field and why", async () => {
    const post = (body: object) => call("meals/log/route.ts", "POST", body);
    const errors = [
      (await post({})).body.error,
      (await post({ meal_type: "lunch", date: "2026-02-30" })).body.error,
      (await post({ meal_type: "lunch", origin: "moon" })).body.error,
      (await post({ meal_type: "lunch", calories: "lots" })).body.error,
    ];
    assert.deepEqual(errors, [
      "meal_type must be breakfast, lunch, dinner, or snack",
      "date must be a real day as YYYY-MM-DD",
      "origin must be one of home, restaurant, delivery, travel",
      "calories: Invalid input: expected number, received string",
    ]);
  });

  it("editing one field of a recipe leaves the others alone", async () => {
    const db = new FakeSupabase({
      recipes: [{ id: ID, user_id: "u1", name: "Stew", instructions: "Simmer", cuisine: "Irish" }],
    });
    const res = await call("recipes/[id]/route.ts", "PATCH", { typical_portions: 4 }, db);
    assert.equal(res.status, 200);
    const [row] = db.table("recipes");
    assert.deepEqual([row.instructions, row.cuisine, row.typical_portions], ["Simmer", "Irish", 4]);
  });

  it("editing one field of a library item leaves the others alone", async () => {
    const db = new FakeSupabase({
      backlog_items: [{ id: ID, user_id: "u1", title: "Dune", release_date: "1965-08-01" }],
    });
    const res = await call("backlog/[id]/route.ts", "PATCH", { rating: 9, share_token: "x" }, db);
    assert.equal(res.status, 200);
    const [row] = db.table("backlog_items");
    assert.deepEqual([row.title, row.release_date, row.rating], ["Dune", "1965-08-01", 9]);
    assert.equal("share_token" in row, false);
  });
});
