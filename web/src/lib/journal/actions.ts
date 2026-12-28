"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import type { JournalEntry, JournalResponses } from "@/lib/types";
import { allRows } from "@/lib/nutrition/meal-history";
import { searchEntries } from "@/lib/journal/search";

export async function saveJournalEntry(
  date: string,
  responses: JournalResponses,
  freeWrite: string,
): Promise<{ error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };
  const { error } = await supabase.from("journal_entries").upsert(
    {
      date,
      user_id: user.id,
      responses,
      free_write: freeWrite.trim() || null,
    },
    { onConflict: "date,user_id" },
  );
  if (error) return { error: error.message };
  revalidatePath("/journal");
  return {};
}

export async function searchJournal(query: string): Promise<{ entries: JournalEntry[] }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");
  const all = await allRows((from, to) =>
    supabase
      .from("journal_entries")
      .select("*")
      .eq("user_id", user.id)
      .order("date", { ascending: false })
      .range(from, to),
  );
  return { entries: searchEntries(all as JournalEntry[], query).slice(0, 100) };
}
