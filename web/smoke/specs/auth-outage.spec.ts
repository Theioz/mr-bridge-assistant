import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { test, expect } from "../fixtures/auth";

/**
 * An auth server that errors must not look like a sign-out (#843).
 *
 * The proxy checks the session on the server, out of the browser's reach, so this starts a second
 * copy of the built app whose Supabase URL is a small relay that can be told to answer 500.
 */

const APP_PORT = 3100;
const APP = `http://localhost:${APP_PORT}`;
const BUNDLE = path.resolve(".next/standalone/web");

// The bundle exists only when Playwright built the app against the throwaway stack.
test.skip(!fs.existsSync(path.resolve(".env.smoke")), "needs the throwaway stack");

let broken = false;
let relay: http.Server;
let app: ChildProcess;

test.beforeAll(async () => {
  const upstream = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!);
  relay = http.createServer((req, res) => {
    if (broken && req.url?.startsWith("/auth/")) {
      res.writeHead(500, { "content-type": "application/json" });
      res.end('{"code":500,"msg":"smoke-induced failure"}');
      return;
    }
    const forward = http.request(
      {
        host: upstream.hostname,
        port: upstream.port,
        path: req.url,
        method: req.method,
        headers: { ...req.headers, host: upstream.host },
      },
      (answer) => {
        res.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(res);
      },
    );
    forward.on("error", () => res.writeHead(502).end());
    req.pipe(forward);
  });
  await new Promise<void>((resolve) => relay.listen(0, "127.0.0.1", resolve));
  const { port } = relay.address() as { port: number };

  app = spawn("node", ["server.js"], {
    cwd: BUNDLE,
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(APP_PORT),
      HOSTNAME: "localhost",
      SUPABASE_INTERNAL_URL: `http://127.0.0.1:${port}`,
    },
    stdio: "ignore",
  });
  await expect
    .poll(
      () =>
        fetch(`${APP}/login`).then(
          (r) => r.status,
          () => 0,
        ),
      { timeout: 30_000 },
    )
    .toBe(200);
});

test.afterAll(async () => {
  app?.kill();
  relay?.closeAllConnections();
  await new Promise((resolve) => (relay ? relay.close(resolve) : resolve(null)));
});

test.afterEach(() => {
  broken = false;
});

test("an auth outage shows a retry page and keeps the session", async ({ signedInPage: page }) => {
  // Cookies ignore the port, so the sign-in on the main copy counts here too.
  expect((await page.goto(`${APP}/habits`))?.status()).toBe(200);

  broken = true;
  const during = await page.goto(`${APP}/habits`);
  expect(during?.status()).toBe(503);
  expect(page.url()).toBe(`${APP}/habits`);
  await expect(page.getByRole("heading", { name: "Can't check your sign-in" })).toBeVisible();
  await expect(page.locator("#main-content")).toHaveCount(0);

  const api = await page.request.get(`${APP}/api/notifications/unread-count`);
  expect(api.status()).toBe(503);

  broken = false;
  expect((await page.reload())?.status()).toBe(200);
  await expect(page.locator("#main-content")).toBeVisible();
});

test("a signed-out visitor still goes to /login", async ({ page }) => {
  await page.goto(`${APP}/habits`);
  await expect(page).toHaveURL(`${APP}/login`);
});
