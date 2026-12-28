export const dynamic = "force-dynamic";

import { Suspense } from "react";
import type { Metadata } from "next";
import { BodyPanel } from "@/components/weekly/body-panel";
import { fmtDate } from "@/components/weekly/format";
import { HabitsPanel } from "@/components/weekly/habits-panel";
import { JournalPanel } from "@/components/weekly/journal-panel";
import { RecoveryPanel } from "@/components/weekly/recovery-panel";
import { ScorecardRow } from "@/components/weekly/scorecard-row";
import { TasksPanel } from "@/components/weekly/tasks-panel";
import { TrainingPanel } from "@/components/weekly/training-panel";
import { HABIT_STREAK_SELECT, type HabitStreakRow } from "@/lib/streaks";
import { createClient } from "@/lib/supabase/server";
import { getLast7Days, startOfDayRFC3339, todayString } from "@/lib/timezone";

export const metadata: Metadata = {
  title: "Weekly",
  description: "Weekly review — habits, workouts, and recovery trends.",
};

async function WeeklyGrid({
  today,
  weekStart,
  last7Days,
}: {
  today: string;
  weekStart: string;
  last7Days: string[];
}) {
  const supabase = await createClient();

  const [
    habitRegistryRes,
    weekHabitsRes,
    habitStreaksRes,
    completedTasksRes,
    activeTasksRes,
    workoutsRes,
    recoveryRes,
    fitnessLatestRes,
    fitnessWeekAgoRes,
    journalCountRes,
  ] = await Promise.all([
    supabase.from("habit_registry").select("id,name,emoji,category,icon_key").eq("active", true),
    supabase
      .from("habits")
      .select("habit_id,date,completed")
      .gte("date", weekStart)
      .lte("date", today),
    supabase.from("habit_streaks").select(HABIT_STREAK_SELECT),
    supabase
      .from("tasks")
      .select("id,title,priority,completed_at")
      .eq("status", "completed")
      .not("completed_at", "is", null)
      .gte("completed_at", startOfDayRFC3339(weekStart)),
    supabase.from("tasks").select("id,title,priority,status,due_date").eq("status", "active"),
    supabase
      .from("workout_sessions")
      .select("date,activity,duration_mins,calories")
      .gte("date", weekStart)
      .lte("date", today)
      .order("date", { ascending: true }),
    supabase
      .from("recovery_metrics")
      .select("date,readiness,sleep_score,avg_hrv")
      .eq("source", "oura")
      .gte("date", weekStart)
      .lte("date", today)
      .order("date", { ascending: true }),
    // Most recent body comp entry overall
    supabase
      .from("fitness_log")
      .select("date,weight_lb,body_fat_pct")
      .not("body_fat_pct", "is", null)
      .order("date", { ascending: false })
      .limit(1),
    // Closest entry at or before weekStart (i.e. ~7 days ago)
    supabase
      .from("fitness_log")
      .select("date,weight_lb,body_fat_pct")
      .not("body_fat_pct", "is", null)
      .lte("date", weekStart)
      .order("date", { ascending: false })
      .limit(1),
    // Journal count — head:true means we only need the count, not rows
    supabase
      .from("journal_entries")
      .select("id", { count: "exact", head: true })
      .gte("date", weekStart)
      .lte("date", today),
  ]);

  const row: React.CSSProperties = {
    gap: "var(--space-7)",
    paddingBottom: "var(--space-7)",
    borderBottom: "1px solid var(--rule-soft)",
  };

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-2" style={row}>
        <HabitsPanel
          habits={habitRegistryRes.data ?? []}
          logs={weekHabitsRes.data ?? []}
          streakRows={(habitStreaksRes.data ?? []) as HabitStreakRow[]}
          days={last7Days}
          today={today}
        />
        <TasksPanel
          completed={completedTasksRes.data ?? []}
          active={activeTasksRes.data ?? []}
          today={today}
        />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2" style={row}>
        <TrainingPanel sessions={workoutsRes.data ?? []} />
        <RecoveryPanel rows={recoveryRes.data ?? []} days={last7Days} today={today} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2" style={{ gap: "var(--space-7)" }}>
        <BodyPanel
          latest={fitnessLatestRes.data?.[0] ?? null}
          prior={fitnessWeekAgoRes.data?.[0] ?? null}
        />
        <JournalPanel entries={journalCountRes.count ?? 0} />
      </div>
    </>
  );
}

export default async function WeeklyPage() {
  const today = todayString();
  // One list of user-timezone dates drives the label, every query and the habit maths, the
  // same list /habits uses (#761).
  const last7Days = getLast7Days();
  const weekStart = last7Days[0];
  const rangeLabel = `${fmtDate(weekStart)} – ${fmtDate(today)}`;

  return (
    <div className="flex flex-col" style={{ gap: "var(--space-7)" }}>
      <header>
        <h1
          className="font-heading"
          style={{
            fontSize: "var(--t-h1)",
            fontWeight: 600,
            color: "var(--color-text)",
            letterSpacing: "-0.02em",
          }}
        >
          Weekly Review
        </h1>
        <p
          className="tnum"
          style={{
            marginTop: "var(--space-1)",
            fontSize: "var(--t-micro)",
            letterSpacing: "0.04em",
            color: "var(--color-text-muted)",
          }}
        >
          {rangeLabel}
        </p>
      </header>
      <Suspense fallback={<div style={{ minHeight: 1320 }} />}>
        <ScorecardRow today={today} />
        <WeeklyGrid today={today} weekStart={weekStart} last7Days={last7Days} />
      </Suspense>
    </div>
  );
}
