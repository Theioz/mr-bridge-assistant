import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import {
  audit,
  auditPins,
  pinnedFdcIds,
  resolvePinDescriptions,
  RECIPE_AUDIT_SELECT,
  type Row,
} from "@/lib/nutrition/recipe-audit";
import { getFood } from "@/lib/nutrition/fdc";
import { logSync } from "@/lib/sync/log";
import { logError } from "@/lib/log";

/**
 * Findings that are a KNOWN, ACCEPTED backlog rather than something to act on this week.
 *
 * `unpinned-fdc-id` is 43 ingredient lines whose food genuinely has no safe USDA match — broccolini
 * (the resolver once matched it to a tropical fruit), Pacific cod at a cooked weight, cabernet.
 * `20260813120000_recipe_invariants.sql` says so explicitly and declines to enforce it: *"A NOT NULL
 * rule would block editing those recipes at all. audit-recipes.ts reports them instead — visible,
 * not fatal."*
 *
 * They are still returned in the JSON. What they must NOT do is fire a push every Monday forever:
 * an alert that is always on is an alert that gets muted, and a muted alert is how #673's heat check
 * sat unread while 29 recipes drifted past it. That is the failure this whole job exists to prevent,
 * so it must not be rebuilt into the notification.
 */
const STANDING_BACKLOG = new Set(["unpinned-fdc-id"]);

/**
 * Weekly recipe-library drift report.
 *
 * WHY AN ENDPOINT AND NOT A HOST SCRIPT. `scripts/audit-recipes.ts` has existed since #673 and was
 * never run by anything — no CI job, no cron, no make target — so 29 recipes drifted past the heat
 * check it already implemented. Two constraints decided the shape of the fix:
 *
 *   * CI can't be the caller: the database is tailnet-only and unreachable from a GitHub runner.
 *   * The host can't be the caller either — **compute-core has no `node` installed**, so a
 *     TypeScript file cannot execute there at all. The app container is the only place with a
 *     runtime.
 *
 * So the crontab curls this, exactly like `/api/cron/sync` already does. Same bearer auth, same
 * log file, same host. The audit itself is shared with the CLI via `lib/nutrition/recipe-audit`;
 * two copies of a drift detector would be the very thing the detector is for.
 *
 * Read-only. It changes nothing about the recipes — it only reports and notifies.
 */
const FINGERPRINT_KEY = "recipe_audit_fingerprint";

export async function GET(request: NextRequest) {
  const auth = request.headers.get("authorization");
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ownerUserId = process.env.OWNER_USER_ID;
  if (!ownerUserId) {
    return NextResponse.json({ error: "OWNER_USER_ID not configured" }, { status: 500 });
  }

  const db = createServiceClient();
  const { data, error } = await db
    .from("recipes")
    .select(RECIPE_AUDIT_SELECT)
    .eq("user_id", ownerUserId)
    .order("name");

  if (error) {
    await logSync(db, "recipe_audit", "error", 0);
    return NextResponse.json({ error: `recipe fetch failed: ${error.message}` }, { status: 502 });
  }

  const rows = (data ?? []) as Row[];

  // The pin check costs one FDC lookup per distinct id (~74 today, cached a day by getFood). It is
  // wrapped because it is the only part of this audit that depends on a third party: if FDC is
  // down or the key is missing, the rest of the report must still arrive. A weekly report that
  // fails whole rather than partially is a report that stops being trusted.
  let pinFindings: Awaited<ReturnType<typeof auditPins>> = [];
  let pinsResolved = 0;
  let pinsTotal = 0;
  try {
    const ids = pinnedFdcIds(rows);
    pinsTotal = ids.length;
    const descriptions = await resolvePinDescriptions(ids, getFood);
    pinsResolved = descriptions.size;
    pinFindings = auditPins(rows, (id) => descriptions.get(id));
  } catch (err) {
    logError("cron/audit-recipes", "pin check skipped", err);
  }

  const findings = [...audit(rows), ...pinFindings];

  const byKind: Record<string, number> = {};
  for (const f of findings) byKind[f.kind] = (byKind[f.kind] ?? 0) + 1;

  const actionable = findings.filter((f) => !STANDING_BACKLOG.has(f.kind));
  const backlog = findings.length - actionable.length;

  // Silence is the normal case and must stay silent. Only ACTIONABLE findings notify — see
  // STANDING_BACKLOG above for why the unpinned-fdc-id pile is excluded — and only when they
  // CHANGED since the last report. The same "8 findings" every Monday trains the reader to
  // ignore the push (observed Sep 15 → Oct 5); the Status page and the JSON keep the detail.
  const fingerprint = actionable
    .map((f) => `${f.kind}:${f.recipe}`)
    .sort()
    .join("|");
  const { data: lastFp } = await db
    .from("profile")
    .select("value")
    .eq("user_id", ownerUserId)
    .eq("key", FINGERPRINT_KEY)
    .maybeSingle();
  const changed = (lastFp?.value ?? "") !== fingerprint;
  // Non-fatal: the cost of losing this is one repeated notification.
  const { error: fpError } = await db
    .from("profile")
    .upsert(
      { user_id: ownerUserId, key: FINGERPRINT_KEY, value: fingerprint },
      { onConflict: "user_id,key" },
    );
  if (fpError) logError("audit-recipes", "fingerprint not saved", fpError);

  if (actionable.length && changed) {
    const summary = Object.entries(byKind)
      .filter(([kind]) => !STANDING_BACKLOG.has(kind))
      .sort((a, b) => b[1] - a[1])
      .map(([kind, n]) => `${kind}: ${n}`)
      .join(", ");
    const title = `Recipe audit — ${actionable.length} finding${actionable.length === 1 ? "" : "s"}`;
    const body =
      `${rows.length} recipes scanned. ${summary}` +
      (backlog ? ` (plus ${backlog} known-unpinned, not counted)` : "");

    // In-app notification. Non-fatal: a failed insert must not fail the audit.
    const { error: notifyError } = await db
      .from("notifications")
      .insert({ user_id: ownerUserId, type: "recipe_audit", title, body });
    if (notifyError) logError("audit-recipes", "notification not saved", notifyError);

    const topic = process.env.NTFY_TOPIC;
    if (topic) {
      // Same server, token and retry rule as scripts/_push.py: NTFY_URL (default ntfy.sh),
      // NTFY_TOKEN as a bearer token, retry a network error, 429 or 5xx (#1059).
      const base = (process.env.NTFY_URL?.trim() || "https://ntfy.sh").replace(/\/+$/, "");
      const headers: Record<string, string> = { Title: title, "Content-Type": "text/plain" };
      const token = process.env.NTFY_TOKEN?.trim();
      if (token) headers.Authorization = `Bearer ${token}`;
      for (const delayMs of [0, 2000, 5000]) {
        if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
        try {
          const res = await fetchWithTimeout(`${base}/${topic}`, { method: "POST", headers, body });
          if (res.ok || !(res.status === 429 || res.status >= 500)) break;
        } catch {
          // Network error: try again. Push is best-effort; the JSON response and the in-app
          // row are the durable record.
        }
      }
    }
  }

  await logSync(db, "recipe_audit", "ok", findings.length);

  return NextResponse.json({
    scanned: rows.length,
    pinsChecked: pinsResolved,
    pinsTotal,
    count: findings.length,
    actionable: actionable.length,
    backlog,
    notified: actionable.length > 0 && changed,
    byKind,
    findings,
  });
}
