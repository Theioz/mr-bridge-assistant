"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { createServiceClient } from "@/lib/supabase/service";
import { deleteIntegration } from "@/lib/integrations/tokens";
import { saveMetricPreference, type MetricCategory } from "@/lib/metric-preferences";
import { isTimeZone, setUserTz, TIMEZONE_KEY } from "@/lib/timezone";
import type { EquipmentItem, EquipmentItemInput } from "@/components/settings/equipment-settings";

// Every action below throws when its write fails; the client catches it and says so (#823).
async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");
  return { supabase, user };
}

function check({ error }: { error: { message: string } | null }) {
  if (error) throw new Error(error.message);
}

export async function updateProfile(key: string, value: string) {
  const { supabase, user } = await requireUser();
  check(
    await supabase
      .from("profile")
      .upsert({ user_id: user.id, key, value }, { onConflict: "user_id,key" }),
  );
  revalidatePath("/settings");
  revalidatePath("/dashboard");
}

export async function deleteProfile(key: string) {
  const { supabase, user } = await requireUser();
  check(await supabase.from("profile").delete().eq("user_id", user.id).eq("key", key));
  revalidatePath("/settings");
  revalidatePath("/dashboard");
}

/** Where the owner is now, so "today" is their today (#805). Empty goes back to home. */
export async function saveTimezone(tz: string) {
  const { supabase, user } = await requireUser();
  if (tz && !isTimeZone(tz)) throw new Error(`Unknown time zone: ${tz}`);
  check(
    tz
      ? await supabase
          .from("profile")
          .upsert({ user_id: user.id, key: TIMEZONE_KEY, value: tz }, { onConflict: "user_id,key" })
      : await supabase.from("profile").delete().eq("user_id", user.id).eq("key", TIMEZONE_KEY),
  );
  // One zone per server, and it is the owner's.
  if (user.id === process.env.OWNER_USER_ID) setUserTz(tz);
  revalidatePath("/", "layout");
}

export async function saveWorkoutPrefs(prefs: string[], equip: string[]) {
  const { supabase, user } = await requireUser();
  // One statement, so the two lists cannot be half-saved.
  check(
    await supabase.from("profile").upsert(
      [
        { user_id: user.id, key: "workout_preferences", value: JSON.stringify(prefs) },
        { user_id: user.id, key: "equipment_preference", value: JSON.stringify(equip) },
      ],
      { onConflict: "user_id,key" },
    ),
  );
  revalidatePath("/settings");
}

export async function addEquipment(item: EquipmentItemInput): Promise<EquipmentItem> {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("user_equipment")
    .upsert(
      { user_id: user.id, ...item, updated_at: new Date().toISOString() },
      { onConflict: "user_id,equipment_type,weight_lbs,resistance_level" },
    )
    .select("id,equipment_type,weight_lbs,resistance_level,count,notes")
    .single();
  if (error) throw new Error(error.message);
  revalidatePath("/settings");
  return data;
}

export async function removeEquipment(id: string) {
  const { supabase, user } = await requireUser();
  check(await supabase.from("user_equipment").delete().eq("id", id).eq("user_id", user.id));
  revalidatePath("/settings");
}

export async function saveMetricPreferences(prefs: Record<string, string>) {
  const { user } = await requireUser();
  const db = createServiceClient();
  await Promise.all(
    Object.entries(prefs).map(([metric, source]) =>
      saveMetricPreference(db, user.id, metric as MetricCategory, source),
    ),
  );
  revalidatePath("/settings");
}

export async function disconnectGoogle() {
  const { user } = await requireUser();
  const db = createServiceClient();
  await deleteIntegration(db, user.id, "google");
  revalidatePath("/settings");
}

export async function disconnectOura() {
  const { user } = await requireUser();
  const db = createServiceClient();
  await deleteIntegration(db, user.id, "oura");
  revalidatePath("/settings");
}

export async function disconnectGoogleHealth() {
  const { user } = await requireUser();
  const db = createServiceClient();
  await deleteIntegration(db, user.id, "google_health");
  revalidatePath("/settings");
}
