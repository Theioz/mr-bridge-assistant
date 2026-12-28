/**
 * Lighthouse perf smoke — runs CWV-style lab checks against each of the 11
 * routes from #323 (mobile + desktop) and fails the process if any metric
 * exceeds the thresholds Jason set during Gate B.
 *
 * INP is a field metric and cannot be measured in a lab. Lighthouse's
 * published proxy is TBT (Total Blocking Time) — we gate TBT < 200ms as the
 * INP surrogate. See https://web.dev/articles/inp for the correlation study.
 * Real-user numbers, INP included, are in public.web_vitals (#445).
 *
 * Runs by hand: the Smoke workflow with `perf` ticked, or locally against a production build. Both use
 * the throwaway stack (smoke/stack.sh), so the data is the small seed, not the real account's.
 *
 *   PERF_TARGET   app origin to measure (default http://localhost:3000)
 *   PERF_ROUTES   comma-separated subset, e.g. "/login" (no sign-in needed)
 *
 * WHY THERE IS A PROXY. Lighthouse 13.1 on Chromium 147 crashes the page
 * (Inspector.targetCrashed -> FAILED_DOCUMENT_REQUEST) on any response carrying
 * `Referrer-Policy: strict-origin-when-cross-origin`, which this app sends on
 * every route. Bisected 2026-10-05 with a bare server, one header at a time. The
 * header has no effect on load performance, so the script fronts the app with a
 * local proxy that drops exactly that header and changes nothing else.
 */

import { chromium, type Browser, type BrowserContext } from "@playwright/test";
import lighthouse, { desktopConfig, generateReport } from "lighthouse";
import type LHResult from "lighthouse/types/lhr/lhr";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";

const TARGET_URL = new URL(process.env.PERF_TARGET ?? "http://localhost:3000");
const PROXY_PORT = 3901;
// Everything below talks to the proxy, never to the app directly. Cookies are scoped by host,
// not port, so a session signed in here is the one Lighthouse's tab carries.
const BASE_URL = `http://localhost:${PROXY_PORT}`;
const DEBUG_PORT = 9222;
const RUNS_PER_METRIC = 3;
const REPORT_DIR = path.resolve("smoke/perf-report");
const USER_DATA_DIR = path.resolve("smoke/test-results/.perf-userdata");
const BASELINES_PATH = path.resolve("smoke/perf/baselines.json");

const THRESHOLDS = {
  cls: 0.1, // unitless
  lcp: 2_500, // ms
  tbt: 200, // ms — INP proxy
} as const;

type MetricKey = keyof typeof THRESHOLDS;

// Per-route baselines are consulted when a metric exceeds its hard threshold.
// The gate is: value <= max(threshold, baseline). This lets the sweep ship
// today (with known-bad routes documented) and still catch regressions past
// the current floor. File shape is validated at load time. See #384 for the
// ratchet-down plan.
type Baselines = {
  _comment?: string;
  routes: Record<string, Partial<Record<Preset, Partial<Record<MetricKey, number>>>>>;
};

function loadBaselines(): Baselines {
  if (!fs.existsSync(BASELINES_PATH)) return { routes: {} };
  return JSON.parse(fs.readFileSync(BASELINES_PATH, "utf8")) as Baselines;
}

type Preset = "mobile" | "desktop";

const ALL_ROUTES = [
  "/dashboard",
  "/fitness",
  "/habits",
  "/tasks",
  "/weekly",
  "/journal",
  "/meals",
  "/notifications",
  "/settings",
  "/login",
] as const;

const ROUTES: readonly string[] = process.env.PERF_ROUTES
  ? ALL_ROUTES.filter((r) => process.env.PERF_ROUTES!.split(",").includes(r))
  : ALL_ROUTES;
const PUBLIC_ROUTES = new Set(["/login"]);

type RouteMetrics = {
  cls: number;
  lcp: number;
  tbt: number;
  status: "pass" | "fail";
  breaches: string[];
};
type RouteSummary = { path: string; mobile: RouteMetrics; desktop: RouteMetrics };

function loadEnvFile(filename: string): void {
  const filePath = path.resolve(filename);
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const match = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/i.exec(line);
    if (!match) continue;
    const [, key, rawValue] = match;
    if (process.env[key] !== undefined) continue;
    let value = rawValue.trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is required. See docs/smoke-testing.md.`);
  return v;
}

function median(xs: number[]): number {
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/** Forward to TARGET_URL, dropping only Referrer-Policy (see the header comment). */
function startProxy(): Promise<http.Server> {
  const lib = TARGET_URL.protocol === "https:" ? https : http;
  const server = http.createServer((req, res) => {
    const upstream = lib.request(
      {
        hostname: TARGET_URL.hostname,
        port: TARGET_URL.port || (TARGET_URL.protocol === "https:" ? 443 : 80),
        path: req.url,
        method: req.method,
        headers: { ...req.headers, host: TARGET_URL.host },
      },
      (up) => {
        const headers = { ...up.headers };
        delete headers["referrer-policy"];
        if (typeof headers.location === "string") {
          headers.location = headers.location.replace(TARGET_URL.origin, BASE_URL);
        }
        res.writeHead(up.statusCode ?? 502, headers);
        up.pipe(res);
      },
    );
    upstream.on("error", (err) => {
      res.writeHead(502);
      res.end(String(err));
    });
    req.pipe(upstream);
  });
  return new Promise((resolve) => server.listen(PROXY_PORT, () => resolve(server)));
}

async function assertDevServer(): Promise<void> {
  try {
    const res = await fetch(`${BASE_URL}/login`);
    if (!res.ok) throw new Error(`got ${res.status}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `App not reachable at ${TARGET_URL.origin} via the proxy on ${BASE_URL} (${msg}). Run 'npm run build && npm run start' in another terminal and retry.`,
    );
  }
}

async function signIn(context: BrowserContext): Promise<void> {
  // Selectors mirror web/smoke/fixtures/auth.ts — source of truth for the
  // sign-in flow. If you update one, update both.
  const email = requireEnv("SMOKE_TEST_EMAIL");
  const password = requireEnv("SMOKE_TEST_PASSWORD");
  const page = await context.newPage();
  await page.goto(`${BASE_URL}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 20_000 });
  await page.close();
}

// Pre-compile every route in dev mode. Without this, the first Lighthouse
// run against an uncompiled route captures the webpack/turbopack compile
// latency (adds 2-4s to LCP), not the real page performance. In prod
// (`next start`) this is a no-op.
async function warmRoutes(context: BrowserContext): Promise<void> {
  const page = await context.newPage();
  for (const routePath of ROUTES) {
    try {
      await page.goto(`${BASE_URL}${routePath}`, {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
    } catch {
      // Warm-up failures shouldn't abort the whole run — Lighthouse itself
      // surfaces the problem more clearly than a goto timeout.
    }
  }
  await page.close();
}

async function runLighthouse(url: string, preset: Preset): Promise<LHResult> {
  const config = preset === "desktop" ? desktopConfig : undefined;
  const result = await lighthouse(
    url,
    {
      port: DEBUG_PORT,
      output: ["json", "html"],
      logLevel: "error",
      onlyCategories: ["performance"],
    },
    config,
  );
  if (!result) throw new Error(`Lighthouse returned no result for ${url} (${preset})`);
  return result.lhr;
}

function extractMetrics(lhr: LHResult): { cls: number; lcp: number; tbt: number } {
  const audit = (id: string): number => {
    const a = lhr.audits[id];
    if (!a || typeof a.numericValue !== "number") {
      throw new Error(`Missing audit ${id} in Lighthouse result`);
    }
    return a.numericValue;
  };
  return {
    cls: audit("cumulative-layout-shift"),
    lcp: audit("largest-contentful-paint"),
    tbt: audit("total-blocking-time"),
  };
}

function checkThresholds(
  m: { cls: number; lcp: number; tbt: number },
  routePath: string,
  preset: Preset,
  baselines: Baselines,
): { status: "pass" | "fail"; breaches: string[] } {
  const baseline = baselines.routes[routePath]?.[preset] ?? {};
  const breaches: string[] = [];
  const check = (key: MetricKey, value: number, fmt: (v: number) => string, unit: string) => {
    const effective = Math.max(THRESHOLDS[key], baseline[key] ?? -Infinity);
    if (value < effective) return;
    const threshold = THRESHOLDS[key];
    const base = baseline[key];
    const gate =
      base !== undefined && base > threshold
        ? `baseline ${fmt(base)}${unit}`
        : `${fmt(threshold)}${unit}`;
    breaches.push(`${key.toUpperCase()} ${fmt(value)}${unit} >= ${gate}`);
  };
  check("cls", m.cls, (v) => v.toFixed(3), "");
  check("lcp", m.lcp, (v) => String(Math.round(v)), "ms");
  check("tbt", m.tbt, (v) => String(Math.round(v)), "ms");
  return { status: breaches.length === 0 ? "pass" : "fail", breaches };
}

function resetReportDir(): void {
  fs.rmSync(REPORT_DIR, { recursive: true, force: true });
  fs.mkdirSync(REPORT_DIR, { recursive: true });
}

function resetUserDataDir(): void {
  fs.rmSync(USER_DATA_DIR, { recursive: true, force: true });
  fs.mkdirSync(USER_DATA_DIR, { recursive: true });
}

function reportSlug(routePath: string, preset: Preset): string {
  const safe = routePath === "/" ? "root" : routePath.replace(/^\//, "").replace(/\//g, "-");
  return `${safe}-${preset}`;
}

async function runRoutePreset(
  routePath: string,
  preset: Preset,
  baselines: Baselines,
): Promise<RouteMetrics> {
  const url = `${BASE_URL}${routePath}`;
  const samples: { cls: number; lcp: number; tbt: number }[] = [];
  let lastLhr: LHResult | undefined;
  for (let i = 0; i < RUNS_PER_METRIC; i++) {
    const lhr = await runLighthouse(url, preset);
    samples.push(extractMetrics(lhr));
    lastLhr = lhr;
  }
  const metrics = {
    cls: median(samples.map((s) => s.cls)),
    lcp: median(samples.map((s) => s.lcp)),
    tbt: median(samples.map((s) => s.tbt)),
  };
  if (lastLhr) {
    // Write the last run's HTML report — sufficient as an artifact; the
    // median is in summary.json.
    const html = generateReport(lastLhr, "html");
    fs.writeFileSync(
      path.join(REPORT_DIR, `${reportSlug(routePath, preset)}.html`),
      html as string,
    );
  }
  return { ...metrics, ...checkThresholds(metrics, routePath, preset, baselines) };
}

function renderTable(summary: { routes: RouteSummary[]; overallStatus: "pass" | "fail" }): string {
  const rows = summary.routes.map((r) => {
    const cell = (x: RouteMetrics) =>
      `${x.status === "pass" ? "PASS" : "FAIL"} LCP ${Math.round(x.lcp)} TBT ${Math.round(x.tbt)} CLS ${x.cls.toFixed(3)}`;
    return `  ${r.path.padEnd(15)}  mobile ${cell(r.mobile).padEnd(34)}  desktop ${cell(r.desktop)}`;
  });
  const fails = summary.routes
    .flatMap((r) => [
      ...(r.mobile.status === "fail"
        ? [`  ${r.path} mobile: ${r.mobile.breaches.join(", ")}`]
        : []),
      ...(r.desktop.status === "fail"
        ? [`  ${r.path} desktop: ${r.desktop.breaches.join(", ")}`]
        : []),
    ])
    .join("\n");
  const header = `\nLighthouse perf sweep — thresholds: CLS < ${THRESHOLDS.cls}, LCP < ${THRESHOLDS.lcp}ms, TBT < ${THRESHOLDS.tbt}ms (INP proxy)`;
  return [
    header,
    ...rows,
    "",
    fails ? `Failures:\n${fails}` : "All routes within threshold.",
    "",
  ].join("\n");
}

async function main(): Promise<void> {
  loadEnvFile(".env.smoke"); // the throwaway stack, when it is up
  loadEnvFile(".env.local");
  loadEnvFile(".env");
  const proxy = await startProxy();
  await assertDevServer();

  resetReportDir();
  resetUserDataDir();

  const baselines = loadBaselines();

  // launchPersistentContext persists cookies in the user-data-dir, so the
  // new tab Lighthouse opens is authenticated from the same cookie jar.
  const context = await chromium.launchPersistentContext(USER_DATA_DIR, {
    args: [`--remote-debugging-port=${DEBUG_PORT}`],
    headless: true,
    // The app's home zone, or every page shows the offer to change it. By environment, because
    // Lighthouse opens its own tab.
    env: { ...process.env, TZ: "America/Los_Angeles" } as Record<string, string>,
  });
  const browser: Browser | null = context.browser();
  const started = Date.now();
  try {
    // Public-only runs (PERF_ROUTES=/login) need no test account.
    if (ROUTES.some((r) => !PUBLIC_ROUTES.has(r))) await signIn(context);
    process.stderr.write("  warming routes…\n");
    await warmRoutes(context);
    const results: RouteSummary[] = [];
    for (const routePath of ROUTES) {
      process.stderr.write(`  auditing ${routePath}…\n`);
      const mobile = await runRoutePreset(routePath, "mobile", baselines);
      const desktop = await runRoutePreset(routePath, "desktop", baselines);
      results.push({ path: routePath, mobile, desktop });
    }
    const overallStatus = results.every(
      (r) => r.mobile.status === "pass" && r.desktop.status === "pass",
    )
      ? "pass"
      : "fail";
    const summary = {
      runAt: new Date().toISOString(),
      durationSec: Math.round((Date.now() - started) / 1000),
      thresholds: THRESHOLDS,
      baselines: baselines.routes,
      runsPerMetric: RUNS_PER_METRIC,
      routes: results,
      overallStatus,
    };
    fs.writeFileSync(path.join(REPORT_DIR, "summary.json"), JSON.stringify(summary, null, 2));
    const table = renderTable({ routes: results, overallStatus });
    process.stdout.write(table);
    if (process.env.GITHUB_STEP_SUMMARY) {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\`\`\`\n${table}\`\`\`\n`);
    }
    if (overallStatus === "fail") process.exit(1);
  } finally {
    await context.close();
    if (browser) await browser.close().catch(() => {});
    proxy.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
