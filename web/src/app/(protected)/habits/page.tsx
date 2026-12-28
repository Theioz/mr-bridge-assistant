export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export const metadata: Metadata = {
  title: "Habits",
  description: "Daily habit check-ins, momentum, and streaks.",
};
import { MomentumLine } from "@/components/habits/momentum-line";
import { LongestChainBadges } from "@/components/habits/longest-chain-badges";
import { RadialCompletion } from "@/components/habits/radial-completion";
import HabitHistory from "@/components/habits/habit-history";
import HabitTodaySection from "@/components/habits/habit-today-section";
import { WindowSelector } from "@/components/ui/window-selector";
import type { HabitRegistry, HabitLog } from "@/lib/types";
import { todayString, getLastNDays, getLast7Days, daysAgoString } from "@/lib/timezone";
import { HABIT_STREAK_SELECT, habitStreaks, type HabitStreakRow } from "@/lib/streaks";
import { getWindow } from "@/lib/window";

/** Momentum plots 30 days of a 7-day rolling rate, so its first point reaches 6 days further back. */
const MOMENTUM_DAYS = 36;

async function toggleHabit(habitId: string, date: string, completed: boolean) {
  "use server";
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

async function addHabit(name: string, emoji: string, category: string, iconKey: string) {
  "use server";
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

async function archiveHabit(habitId: string) {
  "use server";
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

async function updateHabit(
  id: string,
  name: string,
  emoji: string,
  category: string,
  iconKey: string,
) {
  "use server";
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

export default async function HabitsPage() {
  const today = todayString();
  const [supabase, { key: windowKey, days }] = await Promise.all([createClient(), getWindow()]);

  // The completion week — one list of user-timezone dates, shared with /weekly (#761).
  const weekDays = getLast7Days();
  const historyDays = Math.min(days, 90);
  const historyDates = getLastNDays(historyDays);

  const [
    registryResult,
    todayLogsResult,
    historyLogsResult,
    momentumResult,
    streaksResult,
    weekLogsResult,
  ] = await Promise.all([
    supabase.from("habit_registry").select("*").eq("active", true).order("category").order("name"),
    supabase.from("habits").select("*").eq("date", today),
    supabase
      .from("habits")
      .select("*")
      .gte("date", daysAgoString(days - 1))
      .lte("date", today),
    supabase
      .from("habits")
      .select("habit_id,date")
      .eq("completed", true)
      .gte("date", daysAgoString(MOMENTUM_DAYS - 1)),
    supabase.from("habit_streaks").select(HABIT_STREAK_SELECT),
    supabase
      .from("habits")
      .select("*")
      .gte("date", weekDays[0])
      .lte("date", weekDays[weekDays.length - 1]),
  ]);

  const habits = (registryResult.data ?? []) as HabitRegistry[];
  const todayLogs = (todayLogsResult.data ?? []) as HabitLog[];
  const historyLogs = (historyLogsResult.data ?? []) as HabitLog[];
  const momentumLogs = (momentumResult.data ?? []) as { habit_id: string; date: string }[];
  const weekLogs = (weekLogsResult.data ?? []) as HabitLog[];

  const streaks = habitStreaks((streaksResult.data ?? []) as HabitStreakRow[], today);
  const completed = todayLogs.filter((l) => l.completed).length;

  return (
    <div>
      {/* Header */}
      <div
        className="flex items-start justify-between"
        style={{ gap: "var(--space-4)", marginBottom: "var(--space-6)" }}
      >
        <div>
          <h1
            className="font-heading"
            style={{ fontSize: "var(--t-h1)", fontWeight: 600, color: "var(--color-text)" }}
          >
            Habits
          </h1>
          <p
            className="tnum"
            style={{
              marginTop: "var(--space-1)",
              fontSize: "var(--t-meta)",
              color: "var(--color-text-muted)",
            }}
          >
            {completed} / {habits.length} today
          </p>
        </div>
        <WindowSelector current={windowKey} />
      </div>

      {/* Today's habits — hairline rows, no card shell */}
      <section
        style={{ paddingBottom: "var(--space-6)", borderBottom: "1px solid var(--rule-soft)" }}
      >
        <HabitTodaySection
          habits={habits}
          todayLogs={todayLogs}
          date={today}
          toggleAction={toggleHabit}
          archiveAction={archiveHabit}
          addAction={addHabit}
          updateAction={updateHabit}
        />
      </section>

      {habits.length > 0 && (
        <>
          {/* Stats 2-col: Weekly Completion + Streaks */}
          <section
            className="grid grid-cols-1 lg:grid-cols-2"
            style={{
              gap: "var(--space-7)",
              paddingTop: "var(--space-6)",
              paddingBottom: "var(--space-6)",
              borderBottom: "1px solid var(--rule-soft)",
            }}
          >
            <RadialCompletion habits={habits} weekLogs={weekLogs} days={weekDays} />
            <LongestChainBadges habits={habits} streaks={streaks} />
          </section>

          {/* Momentum — full-width */}
          <section
            style={{
              paddingTop: "var(--space-6)",
              paddingBottom: "var(--space-6)",
              borderBottom: "1px solid var(--rule-soft)",
            }}
          >
            <MomentumLine habits={habits} completed={momentumLogs} today={today} />
          </section>

          {/* History grid */}
          <section style={{ paddingTop: "var(--space-6)" }}>
            <h2 className="db-section-label">
              History
              <span className="meta">
                · {windowKey.toUpperCase()}
                {historyDays < days ? ` (showing ${historyDays}d)` : ""}
              </span>
            </h2>
            <HabitHistory
              habits={habits}
              logs={historyLogs.filter((l) => historyDates.includes(l.date))}
              dates={historyDates}
              range={historyDays as 7 | 30 | 90}
              toggleAction={toggleHabit}
            />
          </section>
        </>
      )}
    </div>
  );
}
