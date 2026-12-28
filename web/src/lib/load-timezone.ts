import { logError } from "@/lib/log";
import { createServiceClient } from "@/lib/supabase/service";
import { setUserTz, TIMEZONE_KEY } from "@/lib/timezone";

const RETRY_MS = 30_000;

/**
 * Reads the owner's zone at startup. After that `saveTimezone` keeps it current. If the database is
 * not up yet the app starts on home time and tries again, rather than refusing to start.
 */
export async function loadTimezone(): Promise<void> {
  const owner = process.env.OWNER_USER_ID;
  if (!owner) return;
  try {
    const { data, error } = await createServiceClient()
      .from("profile")
      .select("value")
      .eq("user_id", owner)
      .eq("key", TIMEZONE_KEY)
      .abortSignal(AbortSignal.timeout(5_000))
      .maybeSingle();
    if (error) throw new Error(error.message);
    setUserTz(data?.value);
  } catch (err) {
    logError("timezone", "could not read the time zone; retrying", err);
    setTimeout(() => void loadTimezone(), RETRY_MS).unref();
  }
}
