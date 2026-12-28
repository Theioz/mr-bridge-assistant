// Unit tests for Oura token reuse and single-use refresh tokens (#816).
// Run with: node --experimental-strip-types --test src/__tests__/oura-token.test.ts

import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { FakeSupabase } from "./helpers/fake-supabase.ts";
import { ouraAccessToken } from "../lib/sync/oura-token.ts";

const USER = "u1";
const realFetch = globalThis.fetch;
let exchanges: string[];

/** Oura as it behaves: a refresh token works once, and each exchange issues the next. */
beforeEach(() => {
  process.env.ENCRYPTION_KEY = "k";
  process.env.OURA_CLIENT_ID = "id";
  process.env.OURA_CLIENT_SECRET = "secret";
  exchanges = [];
  let valid = "refresh-0";
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
    const presented = (init.body as URLSearchParams).get("refresh_token")!;
    exchanges.push(presented);
    await new Promise((r) => setTimeout(r, 5));
    if (presented !== valid) return new Response("spent", { status: 400 });
    const n = exchanges.length;
    valid = `refresh-${n}`;
    return Response.json({ access_token: `access-${n}`, refresh_token: valid, expires_in: 86400 });
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

function connected(row: Record<string, unknown> = {}) {
  const db = new FakeSupabase({
    user_integrations: [
      { user_id: USER, provider: "oura", refresh_token_encrypted: "enc:refresh-0", ...row },
    ],
  });
  const client = db.client as unknown as { rpc: unknown };
  client.rpc = async (fn: string, args: { token?: string; encrypted?: string }) =>
    fn === "encrypt_integration_token"
      ? { data: `enc:${args.token}`, error: null }
      : { data: args.encrypted!.slice(4), error: null };
  return {
    client: client as unknown as typeof db.client,
    row: () => db.table("user_integrations")[0],
  };
}

const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

test("two syncs at once share one exchange", async () => {
  const { client, row } = connected();
  const got = await Promise.all([ouraAccessToken(client, USER), ouraAccessToken(client, USER)]);
  assert.deepEqual(got, [
    { token: "access-1", reused: false },
    { token: "access-1", reused: true },
  ]);
  assert.deepEqual(exchanges, ["refresh-0"]);
  assert.equal(row().refresh_token_encrypted, "enc:refresh-1");
  assert.equal(row().access_token, "enc:access-1", "never stored in the clear");
});

test("a live stored token needs no exchange; one about to expire does", async () => {
  const live = connected({ access_token: "enc:stored", access_token_expires_at: inHours(5) });
  assert.equal((await ouraAccessToken(live.client, USER)).token, "stored");
  assert.deepEqual(exchanges, []);

  const old = connected({ access_token: "enc:stored", access_token_expires_at: inHours(0.1) });
  assert.equal((await ouraAccessToken(old.client, USER)).token, "access-1");
});

test("two syncs told the same stored token was rejected exchange once", async () => {
  const { client } = connected({ access_token: "enc:stored", access_token_expires_at: inHours(5) });
  const got = await Promise.all([
    ouraAccessToken(client, USER, "stored"),
    ouraAccessToken(client, USER, "stored"),
  ]);
  assert.deepEqual(
    got.map((g) => g.token),
    ["access-1", "access-1"],
  );
});

test("a failed turn does not block the next", async () => {
  const { client } = connected({ refresh_token_encrypted: "enc:spent" });
  await assert.rejects(ouraAccessToken(client, USER), /reconnect Oura/);
  const again = connected();
  assert.equal((await ouraAccessToken(again.client, USER)).reused, false);
});
