"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export async function toggleHabit(habitId: string, date: string, completed: boolean) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  if (completed) {
    const { error } = await supabase
      .from("habits")
      .upsert(
        { user_id: user.id, habit_id: habitId, date, completed: true },
        { onConflict: "user_id,habit_id,date" },
      );
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from("habits")
      .delete()
      .eq("user_id", user.id)
      .eq("habit_id", habitId)
      .eq("date", date);
    if (error) throw new Error(error.message);
  }
  revalidatePath("/habits");
  revalidatePath("/dashboard");
  revalidatePath("/weekly");
}

export async function addHabit(name: string, emoji: string, category: string, iconKey: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  const { error } = await supabase.from("habit_registry").insert({
    user_id: user.id,
    name: name.trim(),
    emoji: emoji.trim() || null,
    category: category.trim() || null,
    icon_key: iconKey || null,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/habits");
}

export async function archiveHabit(habitId: string) {
  const supabase = await createClient();
  // .single() turns "matched no row" into an error; a bare update reports that as success.
  const { error } = await supabase
    .from("habit_registry")
    .update({ active: false })
    .eq("id", habitId)
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  revalidatePath("/habits");
  revalidatePath("/dashboard");
}

export async function updateHabit(
  id: string,
  name: string,
  emoji: string,
  category: string,
  iconKey: string,
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  const { error } = await supabase
    .from("habit_registry")
    .update({
      name: name.trim(),
      emoji: emoji.trim() || null,
      category: category.trim() || null,
      icon_key: iconKey || null,
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  revalidatePath("/habits");
}
