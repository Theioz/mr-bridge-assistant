// Server logs, one JSON object per line, so `docker logs mr-bridge | jq 'select(.level == "error")'`
// works and a stack trace stays with the request it belongs to.

type Fields = Record<string, unknown>;

function detail(err: unknown): Fields {
  if (err instanceof Error) return { error: err.message, stack: err.stack };
  // Supabase errors are plain objects.
  if (err && typeof err === "object" && "message" in err) {
    const { message, code, details, hint } = err as Fields;
    return { error: message, code, details, hint };
  }
  return err === undefined ? {} : { error: String(err) };
}

function line(level: "warn" | "error", scope: string, msg: string, err: unknown): string {
  return JSON.stringify({ time: new Date().toISOString(), level, scope, msg, ...detail(err) });
}

/** `scope` is where it happened ("POST /api/cooks"), `msg` what failed. */
export function logError(scope: string, msg: string, err?: unknown): void {
  console.error(line("error", scope, msg, err));
}

/** Something was skipped or worked around, and the request still succeeded. */
export function logWarn(scope: string, msg: string, err?: unknown): void {
  console.warn(line("warn", scope, msg, err));
}
