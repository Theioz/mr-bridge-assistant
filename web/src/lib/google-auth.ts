import { google } from "googleapis";
import type { SupabaseClient } from "@/lib/supabase/types";
import { FETCH_TIMEOUT_MS } from "@/lib/fetch-timeout";
import { loadIntegration, persistRotatedToken } from "@/lib/integrations/tokens";
import { logError } from "./log.ts";

// Applies to every calendar call made with a client from this module (#798).
// Reads retry once rather than the default three times, which would add up to a minute.
const LIMITS = { timeout: FETCH_TIMEOUT_MS, retryConfig: { retry: 1 } };
google.options(LIMITS);

export class GoogleNotConnectedError extends Error {
  constructor() {
    super("Google account not connected. Connect Google in Settings.");
    this.name = "GoogleNotConnectedError";
  }
}

/**
 * Returns an OAuth2 client authenticated with the user's stored refresh token.
 * Throws GoogleNotConnectedError only if no DB row exists for this user. Anything else that stops
 * the token loading (database down, wrong key) is thrown as itself: telling the owner to reconnect
 * Google would not fix it (#797).
 */
export async function getGoogleAuthClient({ db, userId }: { db: SupabaseClient; userId: string }) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET env vars");
  }

  const auth = new google.auth.OAuth2({
    clientId,
    clientSecret,
    transporterOptions: LIMITS,
  });

  const integration = await loadIntegration(db, userId, "google");

  if (!integration) {
    throw new GoogleNotConnectedError();
  }

  auth.setCredentials({ refresh_token: integration.refreshToken });

  // Persist rotated refresh tokens (Google occasionally rotates them)
  auth.on("tokens", async (tokens) => {
    if (tokens.refresh_token) {
      await persistRotatedToken(db, userId, "google", tokens.refresh_token).catch((e) =>
        logError("google-auth", "rotated refresh token not saved", e),
      );
    }
  });

  return auth;
}
