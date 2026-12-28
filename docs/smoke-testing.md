# Smoke testing — Playwright + Playwright MCP

Automated browser smoke for UI and route changes. Replaces the manual
"start dev, sign in, click through, paste output back" loop for scenarios
covered by committed specs. Motivated by the PR #359 rollback (skipped manual
smoke) and the multi-hour #323 pre-release verification.

## What's covered today

- `smoke/specs/a11y.spec.ts`: runs axe-core on every main page and Settings tab, in light and dark.
  Fails on any Critical or Serious violation; Moderate / Minor findings surface as Playwright
  annotations in the HTML report without blocking. No axe rules are disabled.
- `smoke/specs/gate-b.spec.ts` — responsive overflow, theme persistence,
  touch targets, print styles and nav smoke across 10 routes (`/dashboard`,
  `/journal`, `/tasks`, `/habits`, `/meals`, `/meals/groceries`, `/fitness`, `/weekly`,
  `/notifications`, `/settings`, `/login`).
- `smoke/specs/dialogs.spec.ts`: the Library dialogs keep focus inside, close on Escape and give focus back;
  tab bars answer to the arrow keys; unknown addresses say so.
- `smoke/specs/touch-targets.spec.ts`: on an emulated phone, every button, tab and picker on 25 views is at
  least 44x44 and no page is wider than the screen.
- Plus targeted specs: `calendar-smoke`, `deep-links`, `undo`, `dashboard-hydration`, `export`,
  `login-smoke`, `security-headers`, `tasks-mutation-errors`,
  `mutation-errors` (meals, library, habits).
- `smoke/perf/lighthouse.mts` — Lighthouse Core Web Vitals sweep across
  10 routes (`/dashboard`, `/fitness`, `/habits`, `/tasks`, `/weekly`,
  `/journal`, `/meals`, `/notifications`, `/settings`, `/login`), mobile + desktop presets, median of 3 runs per
  (route × preset). Thresholds from #323 Gate B: **CLS < 0.1**,
  **LCP < 2.5s**, **TBT < 200ms** as the INP proxy (INP is a field metric
  and can't be measured in a lab run — TBT is the published surrogate —
  see https://web.dev/articles/inp). Writes per-route HTML reports +
  `summary.json` under `web/smoke/perf-report/` (gitignored); exits
  non-zero on any breach. Expensive (~6 min for 60 Lighthouse runs
  against a prod build), so it is run by hand, not per PR.

## What's still manual

- **iOS Safari on a real device** — visit the deployed app from the phone over
  the tailnet.
- **VoiceOver / screen-reader pass** — macOS, one-off per release.
- **Subjective design quality** — Impeccable `/critique`, `/polish`.
- **MCP tool flows** — the MCP server (`web/mcp/`) is not driven by these
  specs; exercise mutating tools by hand from a Claude Code session.

## Prerequisites

Docker, the [Supabase CLI](https://supabase.com/docs/guides/cli), and Playwright's browser (once per
machine, ~150 MB):

```
cd web
npm run smoke:install
```

## Running locally

From `web/`:

```
npm run smoke:up        # start the throwaway database (~1 min; needs Docker running)
npm run smoke           # the full suite (~2 min; builds and serves the app itself on port 3000)
npm run smoke:a11y      # only the axe sweep
npm run types           # after a schema change: regenerate the database types from it
npm run smoke:down      # stop the database and delete its data
```

`smoke:up` ([`smoke/stack.sh`](../web/smoke/stack.sh)) starts a real Postgres, GoTrue and PostgREST,
applies every file in `supabase/migrations/`, and creates one made-up user with the made-up data in
[`smoke/seed.sql`](../web/smoke/seed.sql). It writes the connection settings to `web/.env.smoke`
(gitignored). While that file exists the suite uses that database, builds the app in production mode,
and refuses to reuse a server that is already on port 3000, because that one could be using real data.

A page can only fail a check on something it renders. When a feature adds a new kind of row or badge,
add an example to `seed.sql`. Never copy real data into it: this repository is public.

**Never point smoke at your real account.** Several specs change data (tasks, theme, sign-out). Without
`.env.smoke` the suite falls back to `npm run dev` and the `SMOKE_TEST_EMAIL` / `SMOKE_TEST_PASSWORD`
in `web/.env.local`; use that only with a dedicated test account.

`smoke:perf` is the exception — Lighthouse runs expect a Next server on
`localhost:3000` that they drive via CDP, and mobile preset throttling
makes dev-mode numbers meaningless (4× CPU throttle + slow-3G on top of
unminified, source-mapped bundles = guaranteed 6–10s LCP regardless of
real perf). Always run against a production build:

```
bash smoke/serve.sh    # in one terminal, after smoke:up
npm run smoke:perf     # in another
```

Useful variants (#445):

```
PERF_ROUTES=/login npm run smoke:perf                              # public route only, no test account needed
PERF_TARGET=https://mr-bridge.<your-domain> npm run smoke:perf       # measure the live deployment instead
```

The script fronts the app with a local proxy that drops one response header,
`Referrer-Policy`: Lighthouse 13.1 on Chromium 147 crashes the page on it (`TARGET_CRASHED` →
`FAILED_DOCUMENT_REQUEST`), and the app sends it on every route. Nothing else is altered.

Lab numbers are a simulated mid-range phone on slow 4G. For what the app is like on the device it
is actually used from, see the real-user metrics: `python3 scripts/web_vitals_report.py`.

`web/smoke/perf-report/<route>-<preset>.html` is the full Lighthouse
UI; `web/smoke/perf-report/summary.json` is the structured breakdown.

Per-route baselines live in
[web/smoke/perf/baselines.json](../web/smoke/perf/baselines.json) —
the gate is `value <= max(threshold, baseline)`. Only `/dashboard` on a phone has one: its largest
element is the weather line, which waits for a request the test stack cannot answer. The rest pass the
hard thresholds. The numbers come from a small seed on GitHub's runner; compare them with earlier
sweeps, not with the live app.

On failure, Playwright writes a trace + screenshot to
`web/smoke/test-results/` and an HTML report to
`web/smoke/playwright-report/`. Open the report with
`npx playwright show-report smoke/playwright-report`.

## Playwright MCP — interactive browser control

`@playwright/mcp` (Microsoft's official Playwright MCP server) is registered
in [.mcp.json](../.mcp.json) at the repo root. When Claude Code opens a
session in this repo, the Playwright MCP tools surface — `browser_navigate`,
`browser_type`, `browser_click`, `browser_snapshot`, etc. — so Claude can
drive a real browser during authoring, debugging, and verification without
the user pasting output back.

First-time approval: the Claude Code launch dialog asks to approve project
MCP servers. Approve `playwright`. Subsequent sessions reuse the approval.

The MCP and the committed `smoke/` suite are independent:

- **MCP** — interactive authoring. Claude drives Chrome during a session.
- **Committed specs** — durable regression checks, run on every PR that touches the app or the
  schema (see [CI](#ci)). Survive across sessions.

## Authoring a new smoke

1. Add a new file under `web/smoke/specs/` — e.g. `auth.spec.ts`.
2. Import the signed-in fixture:

   ```ts
   import { test, expect } from "../fixtures/auth";

   test("describes the user-visible outcome", async ({ signedInPage, consoleErrors }) => {
     const page = signedInPage;
     await page.goto("/some-route");
     // ...
     expect(consoleErrors).toHaveLength(0);
   });
   ```

3. Prefer stable selectors in this order: `data-*` attributes, accessible name /
   label (`getByRole`, `getByLabel`), text content with a regex. Avoid
   class-based selectors.
4. Wait on semantic markers, not fixed timeouts — `waitForResponse`,
   `toBeVisible`, `toHaveURL`.
5. If the spec mutates shared state (DB rows), scope it per
   session where possible and document any residual data-accumulation.

## CI

[`.github/workflows/smoke.yml`](../.github/workflows/smoke.yml) runs the whole suite on every PR that
touches `web/**` or `supabase/**`, with the same `smoke:up` and `smoke` commands as above. The live app
and database are tailnet-only and are never contacted, and the job needs no secrets. The suite is split
over two parallel jobs, each with its own database; `smoke` is the check that sums them up. Because it builds
the database from `supabase/migrations/`, it also proves that those files still work from empty, and
[`supabase/invariants.sql`](../supabase/invariants.sql) then checks the result against the schema's
security rules.

The Lighthouse sweep runs only when the workflow is started by hand with `perf` ticked
(`gh workflow run smoke.yml -f perf=true`). The table is on the run's summary page, and the full reports
are in its `lighthouse` artifact.

On failure the job uploads `smoke/test-results/` and `smoke/playwright-report/`
as an artifact per half, kept for 14 days.

## Troubleshooting

- **`SMOKE_TEST_EMAIL is required for smoke tests`**: run `npm run smoke:up` first.
- **`migration failed: <file>`**: the message above it is Postgres's own. Migrations run as `postgres`,
  or as `supabase_admin` when the file's header gives that command.
- **`schema invariants broken`**: the lines under it name each table, view or function and the rule it
  breaks. Fix it in the migration that caused it.
- **Tests land on `/login` for no reason**: look for errors in
  `docker logs supabase_auth_mr-bridge-smoke`. An auth-server error on a page load shows a 503 retry page
  instead; `/login` means the auth server said there is no session.
- **`http://localhost:3000/login is already used`**: stop whatever is on port 3000.
