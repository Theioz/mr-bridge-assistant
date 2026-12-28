import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/lib/supabase/types";
import { supabaseServerUrl, SUPABASE_COOKIE_NAME } from "@/lib/supabase/urls";
import { authUnavailable } from "@/lib/supabase/session-check";
import { blockedOnShareHost } from "@/lib/share-host";
import { NextResponse, type NextRequest } from "next/server";

const isDev = process.env.NODE_ENV !== "production";

// Derive the Supabase origin from config rather than hardcoding `*.supabase.co`.
// The browser talks to Supabase directly (anon-key client: auth + RLS-scoped
// queries), so its origin must be in connect-src or every request is blocked.
// Self-hosted Supabase lives on our own domain, so a hardcoded *.supabase.co
// allowlist would silently break the whole app after the migration.
const SUPABASE_ORIGIN = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").origin;
  } catch {
    return "";
  }
})();

function buildCSP(nonce: string): string {
  // 'strict-dynamic' trusts scripts loaded by nonce-bearing scripts; host allowlists
  // are ignored by CSP3 browsers when strict-dynamic is present but left for fallback.
  const scriptSrc = isDev
    ? `script-src 'nonce-${nonce}' 'strict-dynamic' 'unsafe-eval'`
    : `script-src 'nonce-${nonce}' 'strict-dynamic'`;

  // Dev: Next.js HMR injects <style> tags without nonces. We need 'unsafe-inline'
  // to allow them — but the CSP spec silently drops 'unsafe-inline' when a nonce
  // is also present. Omit the nonce from style-src-elem in dev so 'unsafe-inline'
  // actually takes effect. Production keeps the strict nonce-only policy.
  const styleSrcElem = isDev
    ? `style-src-elem 'self' 'unsafe-inline'`
    : `style-src-elem 'nonce-${nonce}' 'self'`;

  return [
    "default-src 'self'",
    scriptSrc,
    // style-src-elem governs <style> tags; style-src-attr governs style= attributes
    // (Radix UI portals set inline positioning styles that cannot carry a nonce).
    styleSrcElem,
    "style-src-attr 'unsafe-inline'",
    `img-src 'self' data: ${SUPABASE_ORIGIN} https://image.tmdb.org https://images.igdb.com https://covers.openlibrary.org https://archive.org https://*.archive.org https://books.google.com https://*.googleapis.com https://books.googleusercontent.com`,
    "font-src 'self' data:",
    // No wss:// — the only Realtime subscription was the chat, which is gone (#476),
    // so the realtime container is not deployed at all.
    `connect-src 'self' ${SUPABASE_ORIGIN}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}

/**
 * Answer when the auth server could not say who this is. Nothing protected is served, and the
 * session cookie is kept so a reload works once auth is back (#843). Token rotation may already have
 * happened, so new cookies are passed on, but the client library's deletions are not.
 */
function authUnavailableResponse(
  request: NextRequest,
  attempted: NextResponse,
  nonce: string,
): NextResponse {
  const headers = {
    "Retry-After": "10",
    "Cache-Control": "no-store",
    "Content-Security-Policy": buildCSP(nonce),
  };
  const response = request.nextUrl.pathname.startsWith("/api/")
    ? NextResponse.json({ error: "Sign-in service unavailable" }, { status: 503, headers })
    : new NextResponse(
        `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Mr. Bridge is unavailable</title><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="10"><style nonce="${nonce}">:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;max-width:28rem;margin:20vh auto;padding:0 1.25rem}a{display:inline-block;padding:.75rem 0;color:inherit}</style></head><body><main><h1>Can&#39;t check your sign-in</h1><p>The sign-in service is not responding. You are still signed in. This page tries again every 10 seconds.</p><a href="">Try now</a></main></body></html>`,
        { status: 503, headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } },
      );
  for (const cookie of attempted.cookies.getAll()) {
    if (cookie.value && cookie.maxAge !== 0) response.cookies.set(cookie);
  }
  return response;
}

export async function proxy(request: NextRequest) {
  // The public share host serves GET/HEAD /share/* and nothing else. The reverse proxy
  // enforces the same rule; this is the second layer (lib/share-host.ts).
  if (blockedOnShareHost(request.headers.get("host"), request.nextUrl.pathname, request.method)) {
    return new NextResponse(null, { status: 404 });
  }

  // Generate a per-request nonce and forward it to RSC via x-nonce request header
  // so layout.tsx can read it with headers() if needed.
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
  const requestHeadersWithNonce = new Headers(request.headers);
  requestHeadersWithNonce.set("x-nonce", nonce);

  let supabaseResponse = NextResponse.next({ request: { headers: requestHeadersWithNonce } });

  const supabase = createServerClient<Database>(
    // Middleware runs on the SERVER — same routing constraint as every other
    // server-side client. The CSP below still uses the PUBLIC origin, because that
    // is what the browser connects to.
    supabaseServerUrl(),
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      // Must match the browser's cookie name — see urls.ts.
      cookieOptions: { name: SUPABASE_COOKIE_NAME },
      cookies: {
        getAll: () => request.cookies.getAll(),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        setAll: (cookiesToSet: { name: string; value: string; options?: any }[]) => {
          // Must update both request and response cookies for token rotation to work
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          // Re-create with nonce headers so x-nonce is still forwarded after token rotation.
          supabaseResponse = NextResponse.next({ request: { headers: requestHeadersWithNonce } });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Refresh the session — do not remove this call
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  const isAuthRoute =
    request.nextUrl.pathname.startsWith("/login") ||
    request.nextUrl.pathname.startsWith("/reset-password") ||
    request.nextUrl.pathname.startsWith("/auth") ||
    request.nextUrl.pathname.startsWith("/api/auth/") ||
    request.nextUrl.pathname.startsWith("/api/cron/") ||
    request.nextUrl.pathname.startsWith("/api/internal/") ||
    request.nextUrl.pathname.startsWith("/share/"); // Public share pages (backlog items, future)

  if (!user && !isAuthRoute && authUnavailable(authError)) {
    return authUnavailableResponse(request, supabaseResponse, nonce);
  }

  if (!user && !isAuthRoute) {
    // A redirect would hand `fetch` the login page with a 200, which looks like an answer.
    if (request.nextUrl.pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  supabaseResponse.headers.set("Content-Security-Policy", buildCSP(nonce));
  return supabaseResponse;
}

// Static assets skip the proxy. They are listed BY NAME on purpose. The previous matcher
// skipped every path ending in .svg/.png/.jpg/.ico/.css/.js, which meant a request such as
// /api/anything/x.png reached its route handler with no proxy in front of it — no session
// refresh, no login redirect, no share-host scope. Each handler checks the session itself,
// so nothing was exposed, but "every handler remembers" should not be the only barrier.
// A new file in web/public or a new app icon must be added here, or it will be treated as
// a page (and redirected to /login when signed out).
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico$|icon\\.svg$|apple-icon\\.png$|icon-192\\.png$|icon-512\\.png$|icon-maskable-512\\.png$|manifest\\.json$|sw\\.js$).*)",
  ],
};
