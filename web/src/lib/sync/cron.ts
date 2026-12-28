import type { SupabaseClient } from "@/lib/supabase/types";
import type { syncOura } from "./oura";
import type { syncGoogleHealth } from "./google-health";
import type { syncPlex } from "./plex";
import type { lastSyncAgeSecs } from "./log";
import type { listConnectedUsers } from "../integrations/tokens";
import { logError } from "../log.ts";

/**
 * Orchestration behind `GET /api/cron/sync` — the nightly cron and `scripts/run-syncs.py`.
 *
 * Lives here rather than in the route so it can be contract-tested (#761): this module has
 * only type imports, and the route passes the real sync functions in as `deps`. The route
 * itself keeps just the HTTP edge — auth, OWNER_USER_ID, the service client.
 */

const SKIP_WINDOW_SECS = 30 * 60; // 30 minutes — same as run-syncs.py

export interface CronSyncDeps {
  lastSyncAgeSecs: typeof lastSyncAgeSecs;
  listConnectedUsers: typeof listConnectedUsers;
  syncOura: typeof syncOura;
  syncGoogleHealth: typeof syncGoogleHealth;
  syncPlex: typeof syncPlex;
}

/** Vercel-style cron auth: `Authorization: Bearer $CRON_SECRET`. No secret → nobody. */
export function isAuthorizedCron(authHeader: string | null, secret: string | undefined): boolean {
  return Boolean(secret) && authHeader === `Bearer ${secret}`;
}

/**
 * Optional ?days=N backfill, and ?force=1 to bypass the 30-minute skip window. Both exist so
 * the CLI (scripts/run-syncs.py) keeps the reach the deleted Python syncs had — they took
 * --days. Bounded at 90 so a typo cannot request a year of API calls.
 */
export function parseCronParams(params: URLSearchParams): { days: number | null; force: boolean } {
  const daysParam = Number(params.get("days"));
  const days =
    Number.isFinite(daysParam) && daysParam >= 1 ? Math.min(Math.floor(daysParam), 90) : null;
  const force = params.get("force") === "1" || days !== null;
  return { days, force };
}

export async function runCronSync(
  db: SupabaseClient,
  opts: { ownerUserId: string; days: number | null; force: boolean },
  deps: CronSyncDeps,
): Promise<Record<string, unknown>> {
  const { ownerUserId, days, force } = opts;
  const results: Record<string, unknown> = {};

  await purgeOldRows(db);

  // Fitbit and Google Fit were folded into Google Health — see #607.
  results.oura = await syncConnected(db, deps, "oura", force, (uid) =>
    days === null ? deps.syncOura(db, uid) : deps.syncOura(db, uid, days),
  );
  results.googleHealth = await syncConnected(db, deps, "google_health", force, (uid) =>
    days === null ? deps.syncGoogleHealth(db, uid) : deps.syncGoogleHealth(db, uid, days),
  );

  // Plex watch sync (#691) — owner only, since the Plex server is the owner's. Its own
  // try/catch: an unreachable Plex logs a failure and must not take the other sources
  // down with it. `days` does not apply: Plex syncs from a cursor, not a window.
  if (!process.env.PLEX_URL || !process.env.PLEX_TOKEN) {
    results.plex = { skipped: true, reason: "PLEX_URL / PLEX_TOKEN not set" };
  } else {
    try {
      results.plex =
        (await skipIfRecent(db, deps, "plex", force)) ?? (await deps.syncPlex(db, ownerUserId));
    } catch (e) {
      results.plex = { error: (e as Error).message };
    }
  }

  return results;
}

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

/**
 * Tables that only ever grow, and how long their rows are useful. `sync_log` feeds the Status page,
 * which reads each job's latest run; 90 days outlasts the rarest job by a wide margin.
 */
async function purgeOldRows(db: SupabaseClient): Promise<void> {
  const purges = await Promise.all([
    db.from("notifications").delete().lt("sent_at", daysAgo(30)),
    db.from("web_vitals").delete().lt("created_at", daysAgo(90)),
    db.from("sync_log").delete().lt("synced_at", daysAgo(90)),
  ]);
  for (const { error } of purges) if (error) logError("cron", "purge failed", error);
}

/** The "skipped" result when a source synced within the window, else null. */
async function skipIfRecent(
  db: SupabaseClient,
  deps: CronSyncDeps,
  source: string,
  force: boolean,
) {
  const age = force ? null : await deps.lastSyncAgeSecs(db, source);
  return age !== null && age < SKIP_WINDOW_SECS
    ? { skipped: true, ageSecs: Math.round(age) }
    : null;
}

/**
 * Sync one source for everyone connected to it. Never throws: whatever goes wrong, including
 * listing the users, belongs to this source's result and must not cost the others theirs (#798).
 */
async function syncConnected(
  db: SupabaseClient,
  deps: CronSyncDeps,
  source: string,
  force: boolean,
  sync: (userId: string) => Promise<unknown>,
): Promise<unknown> {
  try {
    const skipped = await skipIfRecent(db, deps, source, force);
    if (skipped) return skipped;
    const userIds = await deps.listConnectedUsers(db, source);
    const settled = await Promise.allSettled(userIds.map(sync));
    const errors = settled.flatMap((s, i) =>
      s.status === "rejected" ? [{ userId: userIds[i], error: (s.reason as Error).message }] : [],
    );
    return { usersSynced: settled.length - errors.length, usersFailed: errors.length, errors };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
