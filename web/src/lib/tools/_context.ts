import type { SupabaseClient } from "@/lib/supabase/types";

/**
 * Per-request context threaded through every tool factory.
 *
 * `supabase` is the service-role client (tools bypass RLS and scope by
 * explicit `user_id` column filters — consistent with the pre-split
 * pattern in the route).
 */
export interface ToolContext {
  supabase: SupabaseClient;
  userId: string;
}
