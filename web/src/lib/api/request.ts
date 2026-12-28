import { z } from "zod";
import { InputError } from "@/lib/input-error";
import { logError } from "@/lib/log";

/**
 * The request's JSON body, checked against `schema`. Returns the 400 to send when it does not
 * match, so a route reads:
 *
 *   const body = await readBody(req, Body);
 *   if (body instanceof Response) return body;
 *
 * Call it after the session check: a signed-out caller gets a 401, not advice about the body.
 */
export async function readBody<S extends z.ZodType>(
  req: Request,
  schema: S,
): Promise<z.output<S> | Response> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = schema.safeParse(raw);
  return parsed.success
    ? parsed.data
    : Response.json({ error: explain(parsed.error) }, { status: 400 });
}

/** The first problem. zod's own messages do not name the field, so those get it in front. */
function explain(error: z.ZodError): string {
  const { path, message } = error.issues[0];
  return path.length && /^(Invalid|Too|Unrecognized)\b/.test(message)
    ? `${path.join(".")}: ${message}`
    : message;
}

/**
 * Turns whatever a route caught into its response: an InputError is the caller's to fix and is
 * passed on as it is; anything else is logged and answered with a 500.
 */
export function failed(scope: string, err: unknown, fallback: string): Response {
  if (err instanceof InputError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  logError(scope, fallback, err);
  // Supabase reports errors as plain objects.
  const { message } = (err ?? {}) as { message?: unknown };
  return Response.json(
    { error: typeof message === "string" && message ? message : fallback },
    { status: 500 },
  );
}
