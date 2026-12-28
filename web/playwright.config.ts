import { defineConfig, devices } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// Load .env files from the package root so `npm run smoke`
// works without the user having to `source` or use `node --env-file`. Shell
// env always wins (we only set keys that aren't already defined). Next.js's
// webServer gets env the same way it would under `next dev`.
function loadEnvFile(filename: string): void {
  const filePath = path.resolve(process.cwd(), filename);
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

// `smoke/stack.sh up` writes .env.smoke: a throwaway database and a made-up user. When it exists the
// database and account it uses are always those, whatever .env.local says.
const throwaway = fs.existsSync(path.resolve(process.cwd(), ".env.smoke"));
if (throwaway) loadEnvFile(".env.smoke");
loadEnvFile(".env.local");
loadEnvFile(".env");

// Smoke suite lives under ./smoke. Run with `npm run smoke`.
// Required env: SMOKE_TEST_EMAIL, SMOKE_TEST_PASSWORD, NEXT_PUBLIC_SUPABASE_URL. The throwaway stack
// supplies all three. See docs/smoke-testing.md.
export default defineConfig({
  testDir: "./smoke/specs",
  // The slowest test takes about 9 s in CI. A broken one should not take minutes to say so.
  timeout: 40_000,
  expect: { timeout: 10_000 },
  // The specs share one account: they save its theme, and signing out ends every session it has.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // Past this it is one cause, not many.
  maxFailures: process.env.CI ? 5 : 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "smoke/playwright-report" }]],
  outputDir: "smoke/test-results",
  use: {
    baseURL: "http://localhost:3000",
    // The app's home zone, or every page offers to change it.
    timezoneId: "America/Los_Angeles",
    actionTimeout: 10_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: throwaway ? "bash smoke/serve.sh" : "npm run dev",
    url: "http://localhost:3000/login",
    // Never reuse a server with the throwaway stack: it could be one pointed at real data.
    reuseExistingServer: !process.env.CI && !throwaway,
    timeout: 300_000,
  },
});
