import type { SupabaseClient } from "@/lib/supabase/types";
import { fetchWithTimeout } from "../fetch-timeout.ts";
import { loadIntegration, persistExchange } from "../integrations/tokens.ts";

export const OURA_TOKEN_URL = "https://api.ouraring.com/oauth/token";

/** Stop using a stored access token this long before it expires, so it cannot lapse mid-sync. */
const EXPIRY_MARGIN_MS = 10 * 60_000;

// One queue per user, on globalThis because Next bundles the cron route and the "sync now" route
// separately and each would otherwise get its own. The app runs as a single process, so this is
// all the locking it needs.
const shared = globalThis as typeof globalThis & { __mrbOuraToken?: Map<string, Promise<unknown>> };

export interface OuraAccessToken {
  token: string;
  /** True when it was stored by an earlier sync rather than exchanged just now. */
  reused: boolean;
}

/**
 * An access token for this user, exchanged only when the stored one is missing, about to expire,
 * or is the one Oura just `rejected`.
 *
 * Oura's refresh token works once: each exchange returns the next one. Two syncs that exchanged at
 * the same time would present the same token and one would fail, possibly leaving the spent token
 * stored, which only reconnecting fixes. So callers take turns, and each reads what the one before
 * it stored (#816).
 */
export function ouraAccessToken(
  db: SupabaseClient,
  userId: string,
  rejected?: string,
): Promise<OuraAccessToken> {
  const queue = (shared.__mrbOuraToken ??= new Map());
  const turn = (queue.get(userId) ?? Promise.resolve())
    .catch(() => {})
    .then(() => currentToken(db, userId, rejected));
  queue.set(userId, turn);
  return turn;
}

async function currentToken(
  db: SupabaseClient,
  userId: string,
  rejected?: string,
): Promise<OuraAccessToken> {
  const integration = await loadIntegration(db, userId, "oura");
  if (!integration?.refreshToken) {
    throw new Error("Oura not connected — connect Oura in Settings");
  }
  const { accessToken, accessTokenExpiresAt } = integration;
  if (
    accessToken &&
    accessToken !== rejected &&
    accessTokenExpiresAt &&
    Date.parse(accessTokenExpiresAt) - Date.now() > EXPIRY_MARGIN_MS
  ) {
    return { token: accessToken, reused: true };
  }
  return { token: await exchange(db, userId, integration.refreshToken), reused: false };
}

async function exchange(db: SupabaseClient, userId: string, refreshToken: string): Promise<string> {
  const clientId = process.env.OURA_CLIENT_ID;
  const clientSecret = process.env.OURA_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("OURA_CLIENT_ID and OURA_CLIENT_SECRET must be set");
  }

  const res = await fetchWithTimeout(OURA_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    if (res.status === 400 || res.status === 401) {
      throw new Error(`Oura refresh token rejected (${res.status}) — reconnect Oura in Settings`);
    }
    throw new Error(`Oura token refresh failed ${res.status}: ${await res.text()}`);
  }

  const tokens = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };
  if (!tokens.access_token) throw new Error("Oura token refresh returned no access_token");

  // Throws if it cannot be saved: the old refresh token is already spent, and reporting success
  // would leave the next run to fail with a misleading error.
  await persistExchange(db, userId, "oura", {
    refreshToken: tokens.refresh_token ?? refreshToken,
    accessToken: tokens.access_token,
    expiresAt: tokens.expires_in
      ? new Date(Date.now() + tokens.expires_in * 1000).toISOString()
      : null,
  });
  return tokens.access_token;
}
