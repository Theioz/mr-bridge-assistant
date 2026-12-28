// Unit tests for outbound request limits (#798).
// Run with: node --experimental-strip-types --test src/__tests__/fetch-timeout.test.ts

import assert from "node:assert/strict";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { fetchWithTimeout } from "../lib/fetch-timeout.ts";

async function serving(handler: RequestListener, run: (url: string) => Promise<void>) {
  const server = createServer(handler).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}/?apikey=hidden`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

test("a server that never answers is given up on, naming the host and not the key", async () => {
  await serving(
    () => {},
    async (url) => {
      await assert.rejects(fetchWithTimeout(url, {}, 50), (e: Error) => {
        assert.match(e.message, /^127\.0\.0\.1:\d+ did not answer within 0\.05 s$/);
        return true;
      });
    },
  );
});

test("a body that stops half way is given up on too", async () => {
  await serving(
    (_req, res) => void res.writeHead(200).write("half"),
    async (url) => {
      const res = await fetchWithTimeout(url, {}, 100);
      await assert.rejects(res.text());
    },
  );
});

test("a normal answer passes through", async () => {
  await serving(
    (_req, res) => void res.end("ok"),
    async (url) => assert.equal(await (await fetchWithTimeout(url)).text(), "ok"),
  );
});
