// One way to send a client mutation, so a failed write cannot look like a saved one (#792).
//
// The bug class (#687, then #792): `await fetch(...)` resolves on a 500, so code that never reads
// `res.ok` closes the form and reports success by omission; a dropped connection rejects instead,
// and leaves a spinner running or an unhandled rejection. `mutate` folds every outcome into one
// result that has to be inspected before the data can be used.

export type MutateResult<T> = { ok: true; data: T } | { ok: false; error: string };

export interface MutateOptions {
  method: "POST" | "PATCH" | "PUT" | "DELETE";
  /** Sent as JSON when present. */
  body?: unknown;
  /** What the user was doing, e.g. "Couldn't save that meal". Always shown; detail is appended. */
  failure: string;
}

/** Never throws. The error always says what failed, then why when that is known. */
export async function mutate<T = unknown>(
  url: string,
  { method, body, failure }: MutateOptions,
): Promise<MutateResult<T>> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      // A deferred delete is often sent as the app is being closed; this lets it finish.
      keepalive: method === "DELETE",
      ...(body === undefined
        ? {}
        : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch {
    return { ok: false, error: `${failure} — check your connection and try again.` };
  }

  // The proxy answers a signed-out request with a redirect to /login. fetch follows it, so the
  // caller would otherwise be handed the login page as if it were the result of the write.
  if (res.redirected) {
    return { ok: false, error: `${failure} — your session has expired. Sign in again.` };
  }

  if (res.status === 204) return { ok: true, data: undefined as T };

  const json: unknown = await res.json().catch(() => undefined);
  const detail =
    json && typeof json === "object" && "error" in json && typeof json.error === "string"
      ? json.error
      : "";

  if (!res.ok || detail) {
    return { ok: false, error: detail ? `${failure}: ${detail}` : `${failure} — try again.` };
  }
  if (json === undefined) {
    return { ok: false, error: `${failure} — the server sent an unexpected reply.` };
  }
  return { ok: true, data: json as T };
}

/** A DELETE in the shape the undo toast's `commit` wants. */
export async function sendDelete(
  url: string,
  failure: string,
  body?: unknown,
): Promise<{ error?: string }> {
  const res = await mutate(url, { method: "DELETE", body, failure });
  return res.ok ? {} : { error: res.error };
}
