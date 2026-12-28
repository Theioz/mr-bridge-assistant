"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import type { ThemePreference } from "@/lib/theme";

export async function setThemePreference(pref: ThemePreference) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { error } =
    pref === "system"
      ? await supabase.from("profile").delete().eq("user_id", user.id).eq("key", "theme_preference")
      : await supabase
          .from("profile")
          .upsert(
            { user_id: user.id, key: "theme_preference", value: pref },
            { onConflict: "user_id,key" },
          );
  // Thrown, not returned: both callers catch it and say the change stayed on this device (#823).
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}
