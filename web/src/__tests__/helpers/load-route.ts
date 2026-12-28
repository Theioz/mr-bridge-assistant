// Loads the real route handlers under `node --test`, which knows neither the "@/" alias nor
// extensionless imports. Only the Supabase clients are replaced: the session client reports
// whoever `session.user` says, and both talk to `session.db`.
//
// Not a test file: the runner glob is src/__tests__/*.test.ts, so helpers/ is never run.

import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { FakeSupabase } from "./fake-supabase.ts";

const SRC = new URL("../../", import.meta.url);

/** `db: null` makes any query throw, which is how a test sees that a handler got that far. */
export const session: { user: { id: string } | null; db: FakeSupabase | null } = {
  user: null,
  db: null,
};

const from = (table: string) => {
  if (!session.db) throw new Error(`queried ${table}`);
  return session.db.client.from(table as never);
};

(globalThis as Record<string, unknown>).__routeTest = {
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: session.user }, error: null }) },
    from,
  }),
  createServiceClient: () => ({ from }),
};

const STUBS: Record<string, string> = {
  "@/lib/supabase/server": "export const { createClient } = globalThis.__routeTest;",
  "@/lib/supabase/service": "export const { createServiceClient } = globalThis.__routeTest;",
};

function withExtension(url: URL): string | null {
  for (const end of ["", ".ts", ".tsx", "/index.ts"]) {
    const candidate = new URL(url.href + end);
    if (/\.(tsx?|json)$/.test(candidate.pathname) && existsSync(candidate)) return candidate.href;
  }
  return null;
}

registerHooks({
  resolve(specifier, context, next) {
    if (specifier in STUBS) {
      return {
        url: `data:text/javascript,${encodeURIComponent(STUBS[specifier])}`,
        shortCircuit: true,
      };
    }
    if (/^next\/(server|headers|navigation|cache)$/.test(specifier)) {
      return next(`${specifier}.js`, context);
    }
    const local = specifier.startsWith("@/")
      ? new URL(specifier.slice(2), SRC)
      : specifier.startsWith(".") && context.parentURL?.startsWith(SRC.href)
        ? new URL(specifier, context.parentURL)
        : null;
    const url = local && withExtension(local);
    return url ? { url, shortCircuit: true } : next(specifier, context);
  },
});

type Handler = (
  req: Request,
  ctx: { params: Promise<Record<string, string>> },
) => Promise<Response>;

/** The handlers a route file exports, by method. */
export async function loadRoute(file: string): Promise<Map<string, Handler>> {
  const mod = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
  const methods = ["GET", "POST", "PUT", "PATCH", "DELETE"];
  return new Map(methods.flatMap((m) => (mod[m] ? [[m, mod[m] as Handler] as const] : [])));
}

export const API_DIR = fileURLToPath(new URL("app/api/", SRC));
