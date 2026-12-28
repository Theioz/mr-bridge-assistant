"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { cancelWorkout } from "@/lib/fitness/cancel-workout";
import { createServiceClient } from "@/lib/supabase/service";

export async function cancelWorkoutPlan(date: string, reason?: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  const db = createServiceClient();
  await cancelWorkout({ supabase: db, userId: user.id, date, reason });
  revalidatePath("/fitness");
}
