import type { SupabaseClient } from "@/lib/supabase/types";

function requireEncryptionKey(): string {
  const key = process.env.ENCRYPTION_KEY;
  if (!key) throw new Error("ENCRYPTION_KEY env var is required");
  return key;
}

export interface IntegrationRecord {
  refreshToken: string;
  scopes: string[];
  connectedAt: string;
  accessToken: string | null;
  accessTokenExpiresAt: string | null;
}

export async function storeIntegration(
  db: SupabaseClient,
  userId: string,
  provider: string,
  opts: { refreshToken: string; scopes: string[] },
): Promise<void> {
  const key = requireEncryptionKey();
  const { data: encrypted, error: encErr } = await db.rpc("encrypt_integration_token", {
    token: opts.refreshToken,
    key,
  });
  if (encErr) throw new Error(`Token encryption failed: ${encErr.message}`);

  const { error } = await db.from("user_integrations").upsert(
    {
      user_id: userId,
      provider,
      refresh_token_encrypted: encrypted,
      // A token from the previous authorization must not outlive it.
      access_token: null,
      access_token_expires_at: null,
      scopes: opts.scopes,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,provider" },
  );
  if (error) throw new Error(`Failed to store integration: ${error.message}`);
}

export async function loadIntegration(
  db: SupabaseClient,
  userId: string,
  provider: string,
): Promise<IntegrationRecord | null> {
  const key = requireEncryptionKey();
  const { data, error } = await db
    .from("user_integrations")
    .select("refresh_token_encrypted, scopes, connected_at, access_token, access_token_expires_at")
    .eq("user_id", userId)
    .eq("provider", provider)
    .maybeSingle();
  if (error) throw new Error(`Failed to load integration: ${error.message}`);
  if (!data) return null;

  const { data: decrypted, error: decErr } = await db.rpc("decrypt_integration_token", {
    encrypted: data.refresh_token_encrypted,
    key,
  });
  if (decErr) throw new Error(`Token decryption failed: ${decErr.message}`);

  // Stored encrypted by persistExchange. An unreadable one is no loss: the caller exchanges again.
  let accessToken: string | null = null;
  if (data.access_token) {
    const res = await db.rpc("decrypt_integration_token", { encrypted: data.access_token, key });
    if (res.error) console.warn(`[tokens] stored ${provider} access token unreadable, ignored`);
    else accessToken = res.data;
  }

  return {
    refreshToken: decrypted as string,
    scopes: data.scopes ?? [],
    connectedAt: data.connected_at,
    accessToken,
    accessTokenExpiresAt: data.access_token_expires_at,
  };
}

/** What a page may know about a connection. Never the tokens: this is sent to the browser. */
export interface IntegrationSummary {
  connectedAt: string;
  scopes: string[];
}

/**
 * The connection as Settings shows it: a summary, null when not connected, or "unavailable" when
 * it exists or might but cannot be read. Offering to connect would be wrong in that last case.
 */
export async function integrationSummary(
  db: SupabaseClient,
  userId: string,
  provider: string,
): Promise<IntegrationSummary | null | "unavailable"> {
  try {
    const found = await loadIntegration(db, userId, provider);
    return found && { connectedAt: found.connectedAt, scopes: found.scopes };
  } catch (e) {
    console.error(`[integrations] ${provider} could not be read:`, (e as Error).message);
    return "unavailable";
  }
}

export async function deleteIntegration(
  db: SupabaseClient,
  userId: string,
  provider: string,
): Promise<void> {
  const { error } = await db
    .from("user_integrations")
    .delete()
    .eq("user_id", userId)
    .eq("provider", provider);
  if (error) throw new Error(`Failed to delete integration: ${error.message}`);
}

export async function listConnectedUsers(db: SupabaseClient, provider: string): Promise<string[]> {
  const { data, error } = await db
    .from("user_integrations")
    .select("user_id")
    .eq("provider", provider);
  if (error) throw new Error(`Failed to list connected users: ${error.message}`);
  return (data ?? []).map((r: { user_id: string }) => r.user_id);
}

export async function persistRotatedToken(
  db: SupabaseClient,
  userId: string,
  provider: string,
  refreshToken: string,
): Promise<void> {
  const key = requireEncryptionKey();
  const { data: encrypted, error: encErr } = await db.rpc("encrypt_integration_token", {
    token: refreshToken,
    key,
  });
  if (encErr) throw new Error(`Token rotation encrypt failed: ${encErr.message}`);

  const { error } = await db
    .from("user_integrations")
    .update({ refresh_token_encrypted: encrypted, updated_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("provider", provider);
  if (error) throw new Error(`Failed to persist rotated token: ${error.message}`);
}

const PERSIST_RETRY_MS = [0, 500, 2000];

/**
 * Save both halves of a token exchange in one write. Retried, because the refresh token that was
 * presented is already spent: if the new one is lost, only reconnecting by hand recovers it.
 *
 * The access token is encrypted like the refresh token; the text column holds the ciphertext in
 * the `\x…` form PostgREST uses for bytea.
 */
export async function persistExchange(
  db: SupabaseClient,
  userId: string,
  provider: string,
  tokens: { refreshToken: string; accessToken: string; expiresAt: string | null },
): Promise<void> {
  const key = requireEncryptionKey();
  const encrypt = async (token: string) => {
    const { data, error } = await db.rpc("encrypt_integration_token", { token, key });
    if (error) throw new Error(`Token rotation encrypt failed: ${error.message}`);
    return data;
  };

  let failure: unknown;
  for (const delay of PERSIST_RETRY_MS) {
    if (delay) await new Promise((r) => setTimeout(r, delay));
    try {
      const { error } = await db
        .from("user_integrations")
        .update({
          refresh_token_encrypted: await encrypt(tokens.refreshToken),
          access_token: await encrypt(tokens.accessToken),
          access_token_expires_at: tokens.expiresAt,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", userId)
        .eq("provider", provider);
      if (!error) return;
      failure = new Error(`Failed to persist rotated token: ${error.message}`);
    } catch (e) {
      failure = e;
    }
    console.error(`[tokens] ${provider} token save failed:`, (failure as Error).message);
  }
  throw failure;
}
