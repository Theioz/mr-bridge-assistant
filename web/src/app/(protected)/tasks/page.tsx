export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import TaskItem from "@/components/tasks/task-item";

export const metadata: Metadata = {
  title: "Tasks",
  description: "Active tasks with priorities and due dates.",
};
import AddTaskForm from "@/components/tasks/add-task-form";
import CompletedTasks from "@/components/tasks/completed-tasks";
import ListTabs from "@/components/tasks/list-tabs";
import { scheduleTask, unscheduleTask, type ScheduleBlock } from "@/lib/tasks/schedule-task";
import {
  createSeries,
  deleteSeries,
  detachOccurrence,
  dismissSeriesExpiry,
  extendSeries,
  occurrenceDates,
  updateSeries,
} from "@/lib/tasks/series";
import { isSilent, SPAWN_HORIZON_DAYS, type OccurrenceRow } from "@/lib/tasks/series-health";
import SeriesSilentNotice, { type SilentSeries } from "@/components/tasks/series-silent-notice";
import { isExpiringSoon, type Freq, type SeriesDraft } from "@/lib/tasks/recurrence";
import { collapseSeriesOccurrences } from "@/lib/tasks/collapse";
import { BLOCKER_EMBED, nestBlocked, partitionBlocked } from "@/lib/tasks/blockers";
import BlockedTasks from "@/components/tasks/blocked-tasks";
import { restoreTask as restoreTaskOp } from "@/lib/tasks/restore";
import { COMPLETED_RETENTION_DAYS, retentionCutoff } from "@/lib/tasks/retention";
import SeriesExpiringBanner from "@/components/tasks/series-expiring-banner";
import { addDays, todayString, USER_TZ } from "@/lib/timezone";
import type { Task, TaskList, TaskSeries } from "@/lib/types";

async function addTask(
  title: string,
  priority: string,
  dueDate: string,
  listId: string,
  schedule: ScheduleBlock | null,
  recurrence: SeriesDraft | null,
): Promise<{ error?: string; warning?: string }> {
  "use server";
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };

    // A repeating task is a SERIES, not a task — createSeries writes the rule and materializes the
    // occurrences, so there is no standalone row to insert here. Calendar blocks are deliberately
    // not applied to a series in v1 (#468): scheduling a whole series onto Google Calendar is its
    // own problem, and silently blocking only the first occurrence would be a lie.
    if (recurrence) {
      const res = await createSeries({
        supabase,
        userId: user.id,
        title,
        freq: recurrence.freq,
        interval: recurrence.interval,
        byweekday: recurrence.byweekday,
        starts_on: recurrence.starts_on,
        ends_on: recurrence.ends_on,
        priority: (priority || "medium") as "high" | "medium" | "low",
        list_id: listId || null,
      });
      if (!res.ok) return { error: res.error };
      revalidatePath("/tasks");
      revalidatePath("/dashboard");
      return schedule
        ? { warning: "Repeating task created. Calendar blocks aren't applied to a series yet." }
        : {};
    }

    const { data: inserted, error } = await supabase
      .from("tasks")
      .insert({
        user_id: user.id,
        title,
        priority: priority || "medium",
        status: "active",
        due_date: dueDate || null,
        list_id: listId || null,
      })
      .select("id")
      .single();
    if (error) return { error: error.message };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    // Optionally drop it on the calendar in the same action.
    if (schedule && inserted?.id) {
      const res = await scheduleTask({
        supabase,
        userId: user.id,
        taskId: inserted.id,
        block: schedule,
      });
      revalidatePath("/tasks");
      if (res.ok && !res.calendar_synced) {
        return { warning: `Task added; calendar didn't sync: ${res.calendar_error ?? "unknown"}` };
      }
    }
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to add task" };
  }
}

async function completeTask(taskId: string): Promise<{ error?: string }> {
  "use server";
  try {
    const supabase = await createClient();
    // Active subtasks first: if either write fails the parent is still on the list to retry.
    const { error: subtaskError } = await supabase
      .from("tasks")
      .update({ status: "completed" })
      .eq("parent_id", taskId)
      .eq("status", "active");
    if (subtaskError) return { error: subtaskError.message };
    const { error } = await supabase.from("tasks").update({ status: "completed" }).eq("id", taskId);
    if (error) return { error: error.message };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to complete task" };
  }
}

async function restoreTask(taskId: string): Promise<{ error?: string }> {
  "use server";
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    const res = await restoreTaskOp({ supabase, userId: user.id, taskId });
    if (!res.ok) return { error: res.error ?? "Failed to restore task" };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to restore task" };
  }
}

async function archiveTask(taskId: string): Promise<{ error?: string }> {
  "use server";
  try {
    const supabase = await createClient();
    const { error } = await supabase.from("tasks").update({ status: "archived" }).eq("id", taskId);
    if (error) return { error: error.message };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to archive task" };
  }
}

async function updateTask(
  taskId: string,
  fields: {
    title?: string;
    due_date?: string | null;
    priority?: string | null;
    list_id?: string | null;
    blocked_by?: string | null;
  },
): Promise<{ error?: string }> {
  "use server";
  try {
    const supabase = await createClient();
    const { error } = await supabase.from("tasks").update(fields).eq("id", taskId);
    if (error) return { error: error.message };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to update task" };
  }
}

async function addSubtask(parentId: string, title: string): Promise<{ error?: string }> {
  "use server";
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    const { error } = await supabase.from("tasks").insert({
      user_id: user.id,
      title,
      parent_id: parentId,
      status: "active",
      priority: null,
      due_date: null,
    });
    if (error) return { error: error.message };
    revalidatePath("/tasks");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to add subtask" };
  }
}

async function completeSubtask(id: string): Promise<{ error?: string }> {
  "use server";
  try {
    const supabase = await createClient();
    // Get parent_id before completing
    const { data: subtask } = await supabase
      .from("tasks")
      .select("parent_id")
      .eq("id", id)
      .single();
    const { error } = await supabase.from("tasks").update({ status: "completed" }).eq("id", id);
    if (error) return { error: error.message };
    // Check if all siblings are now completed — if so, complete parent
    if (subtask?.parent_id) {
      const { data: siblings } = await supabase
        .from("tasks")
        .select("status")
        .eq("parent_id", subtask.parent_id);
      const allDone = (siblings ?? []).every((s) => s.status === "completed");
      if (allDone) {
        const { error: parentError } = await supabase
          .from("tasks")
          .update({ status: "completed" })
          .eq("id", subtask.parent_id);
        if (parentError) {
          revalidatePath("/tasks");
          return {
            error: `Subtask done, but its task couldn't be completed: ${parentError.message}`,
          };
        }
      }
    }
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to complete subtask" };
  }
}

async function deleteSubtask(id: string): Promise<{ error?: string }> {
  "use server";
  try {
    const supabase = await createClient();
    const { error } = await supabase.from("tasks").delete().eq("id", id);
    if (error) return { error: error.message };
    revalidatePath("/tasks");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to delete subtask" };
  }
}

async function createList(name: string): Promise<{ error?: string; id?: string }> {
  "use server";
  try {
    const trimmed = name.trim();
    if (!trimmed) return { error: "List name cannot be empty" };
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    // A list is a folder — dedup case-insensitively so two "Groceries" can't exist.
    const { data: existing } = await supabase
      .from("task_lists")
      .select("id")
      .eq("user_id", user.id)
      .ilike("name", trimmed)
      .maybeSingle();
    if (existing) return { id: existing.id };
    const { data, error } = await supabase
      .from("task_lists")
      .insert({ user_id: user.id, name: trimmed })
      .select("id")
      .single();
    if (error) return { error: error.message };
    revalidatePath("/tasks");
    return { id: data?.id };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to create list" };
  }
}

async function renameList(id: string, name: string): Promise<{ error?: string }> {
  "use server";
  try {
    const trimmed = name.trim();
    if (!trimmed) return { error: "List name cannot be empty" };
    const supabase = await createClient();
    const { error } = await supabase.from("task_lists").update({ name: trimmed }).eq("id", id);
    if (error) return { error: error.message };
    revalidatePath("/tasks");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to rename list" };
  }
}

async function deleteList(id: string): Promise<{ error?: string }> {
  "use server";
  try {
    const supabase = await createClient();
    // FK is `on delete set null`, so a list's tasks survive as uncategorised.
    const { error } = await supabase.from("task_lists").delete().eq("id", id);
    if (error) return { error: error.message };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to delete list" };
  }
}

async function scheduleTaskAction(
  taskId: string,
  block: ScheduleBlock,
): Promise<{ error?: string; warning?: string }> {
  "use server";
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    const res = await scheduleTask({ supabase, userId: user.id, taskId, block });
    if (!res.ok) return { error: res.error ?? "Failed to schedule" };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    // The block saved even if Google didn't — surface that as a soft warning, not a failure.
    return res.calendar_synced
      ? {}
      : { warning: `Saved, but calendar didn't sync: ${res.calendar_error ?? "unknown"}` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to schedule" };
  }
}

async function unscheduleTaskAction(taskId: string): Promise<{ error?: string; warning?: string }> {
  "use server";
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    const res = await unscheduleTask({ supabase, userId: user.id, taskId });
    if (!res.ok) return { error: res.error ?? "Failed to remove from calendar" };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return res.calendar_synced
      ? {}
      : {
          warning: `Block cleared, but the calendar event may remain: ${res.calendar_error ?? "unknown"}`,
        };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to remove from calendar" };
  }
}

async function extendSeriesAction(
  seriesId: string,
  endsOn: string | null,
): Promise<{ error?: string; ends_on?: string }> {
  "use server";
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    const res = await extendSeries({
      supabase,
      userId: user.id,
      seriesId,
      newEndsOn: endsOn,
      months: 3,
    });
    if (!res.ok) return { error: res.error ?? "Failed to extend" };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return { ends_on: (res.series?.ends_on as string) ?? undefined };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to extend" };
  }
}

async function dismissSeriesAction(seriesId: string): Promise<{ error?: string }> {
  "use server";
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    const res = await dismissSeriesExpiry({ supabase, userId: user.id, seriesId });
    if (!res.ok) return { error: res.error ?? "Failed to dismiss" };
    revalidatePath("/tasks");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to dismiss" };
  }
}

async function detachOccurrenceAction(taskId: string): Promise<{ error?: string }> {
  "use server";
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    const res = await detachOccurrence({ supabase, userId: user.id, taskId });
    if (!res.ok) return { error: res.error ?? "Failed to detach" };
    revalidatePath("/tasks");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to detach" };
  }
}

async function updateSeriesAction(
  seriesId: string,
  fields: {
    title?: string;
    priority?: string | null;
    list_id?: string | null;
    ends_on?: string | null;
  },
): Promise<{ error?: string }> {
  "use server";
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    const res = await updateSeries({ supabase, userId: user.id, seriesId, fields });
    if (!res.ok) return { error: res.error ?? "Failed to update series" };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to update series" };
  }
}

async function stopSeriesAction(seriesId: string): Promise<{ error?: string }> {
  "use server";
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    const res = await deleteSeries({ supabase, userId: user.id, seriesId });
    if (!res.ok) return { error: res.error ?? "Failed to stop repeating" };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to stop repeating" };
  }
}

const priorityOrder = { high: 0, medium: 1, low: 2 };

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ list?: string }>;
}) {
  const supabase = await createClient();
  const selected = (await searchParams).list ?? "all"; // "all" | "none" | <listId>

  let activeQuery = supabase
    .from("tasks")
    .select(`*, ${BLOCKER_EMBED}`)
    .is("parent_id", null)
    .eq("status", "active")
    .order("created_at", { ascending: false });
  let completedQuery = supabase
    .from("tasks")
    .select("*")
    .is("parent_id", null)
    .eq("status", "completed")
    // The whole retention window, not the latest 10 (#684). Older rows are purged nightly, so this
    // is bounded by what the user completes in 90 days; the limit is a backstop, not a page size.
    .gte("completed_at", retentionCutoff())
    .order("completed_at", { ascending: false })
    .limit(500);
  if (selected === "none") {
    activeQuery = activeQuery.is("list_id", null);
    completedQuery = completedQuery.is("list_id", null);
  } else if (selected !== "all") {
    activeQuery = activeQuery.eq("list_id", selected);
    completedQuery = completedQuery.eq("list_id", selected);
  }

  const [
    listsResult,
    countRowsResult,
    activeResult,
    completedResult,
    subtasksResult,
    seriesResult,
    seriesRowsResult,
    blockerOptionsResult,
  ] = await Promise.all([
    supabase
      .from("task_lists")
      .select("id, name, color, sort_order")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    // Only list_id, across all lists — used to badge each tab with its active count.
    supabase.from("tasks").select("list_id").is("parent_id", null).eq("status", "active"),
    activeQuery,
    completedQuery,
    supabase
      .from("tasks")
      .select("id, title, status, created_at, parent_id")
      .not("parent_id", "is", null)
      .eq("status", "active"),
    supabase
      .from("task_series")
      .select(
        "id, list_id, title, priority, freq, interval, byweekday, starts_on, ends_on, last_spawned, expiry_dismissed_at, created_at, updated_at",
      ),
    // Occurrences for the silent-series check (#703), across ALL lists: active at any date, and
    // completed from today on. Not derivable from activeQuery, which is filtered to the open tab.
    supabase
      .from("tasks")
      .select("series_id, status, occurrence_date")
      .not("series_id", "is", null)
      .in("status", ["active", "completed"])
      .or(`status.eq.active,occurrence_date.gte.${todayString()}`),
    // Candidates for "Blocked by" (#470), across ALL lists: a task can wait on one in another list.
    // Same eligibility the DB trigger enforces — top-level, active, not a series occurrence.
    supabase
      .from("tasks")
      .select("id, title")
      .is("parent_id", null)
      .is("series_id", null)
      .eq("status", "active")
      .order("title", { ascending: true }),
  ]);

  if (activeResult.error) console.error("[tasks] active query error:", activeResult.error.message);
  if (completedResult.error)
    console.error("[tasks] completed query error:", completedResult.error.message);
  if (subtasksResult.error)
    console.error("[tasks] subtasks query error:", subtasksResult.error.message);
  if (listsResult.error) console.error("[tasks] lists query error:", listsResult.error.message);
  if (seriesResult.error) console.error("[tasks] series query error:", seriesResult.error.message);
  if (seriesRowsResult.error)
    console.error("[tasks] series occurrence query error:", seriesRowsResult.error.message);
  if (blockerOptionsResult.error)
    console.error("[tasks] blocker options query error:", blockerOptionsResult.error.message);
  const blockerOptions = (blockerOptionsResult.data ?? []) as { id: string; title: string }[];

  const lists = (listsResult.data ?? []) as TaskList[];

  // Series are looked up by id when rendering an occurrence's repeat chip, and scanned for the
  // #689 expiry warning. Small set — one row per repeating chore, not per occurrence.
  const series = (seriesResult.data ?? []) as TaskSeries[];
  const seriesById = new Map(series.map((sr) => [sr.id, sr]));
  const todayStr = todayString();
  const expiring = series.filter((sr) =>
    isExpiringSoon(
      {
        freq: sr.freq as Freq,
        interval: sr.interval,
        ends_on: sr.ends_on,
        expiry_dismissed_at: sr.expiry_dismissed_at,
      },
      todayStr,
    ),
  );

  // #703: live series that should have something on the list right now and do not — every date in
  // the spawn window skipped or never created. Without this the chore simply has no row, which is
  // also what "you're on top of it" looks like. Scoped to the open tab like the list itself.
  const rowsBySeries = new Map<string, OccurrenceRow[]>();
  for (const r of (seriesRowsResult.data ?? []) as (OccurrenceRow & { series_id: string })[]) {
    const list = rowsBySeries.get(r.series_id);
    if (list) list.push(r);
    else rowsBySeries.set(r.series_id, [r]);
  }
  const windowEnd = addDays(todayStr, SPAWN_HORIZON_DAYS);
  const silent: SilentSeries[] = [];
  for (const sr of series) {
    if (sr.ends_on && sr.ends_on < todayStr) continue;
    if (selected === "none" ? sr.list_id !== null : selected !== "all" && sr.list_id !== selected)
      continue;
    const rule = {
      freq: sr.freq as Freq,
      interval: sr.interval,
      byweekday: sr.byweekday,
      startsOn: sr.starts_on,
    };
    const end = (d: string) => (sr.ends_on && sr.ends_on < d ? sr.ends_on : d);
    const inWindow = occurrenceDates({ ...rule, windowStart: todayStr, windowEnd: end(windowEnd) });
    if (!isSilent(inWindow, rowsBySeries.get(sr.id) ?? [])) continue;
    const next = occurrenceDates({
      ...rule,
      windowStart: addDays(windowEnd, 1),
      windowEnd: end(addDays(windowEnd, 366)),
    })[0];
    silent.push({ id: sr.id, title: sr.title, next: next ?? null, endsOn: sr.ends_on });
  }

  // Per-tab active counts. "none" = uncategorised; totals feed the "All" tab.
  const counts: Record<string, number> = { all: 0, none: 0 };
  for (const row of (countRowsResult.data ?? []) as { list_id: string | null }[]) {
    counts.all += 1;
    const key = row.list_id ?? "none";
    counts[key] = (counts[key] ?? 0) + 1;
  }

  const subtasksByParent = new Map<string, Task[]>();
  for (const s of (subtasksResult.data ?? []) as Task[]) {
    if (!s.parent_id) continue;
    const arr = subtasksByParent.get(s.parent_id) ?? [];
    arr.push(s);
    subtasksByParent.set(s.parent_id, arr);
  }

  // Collapse each recurring series to its oldest outstanding occurrence BEFORE sorting, so the
  // list shows one row per chore rather than one per generated date (#468 rendered all of them,
  // which read as N separate tasks and hid the recurrence itself).
  const allActive = collapseSeriesOccurrences((activeResult.data ?? []) as Task[], todayStr)
    .map((t) => ({ ...t, subtasks: subtasksByParent.get(t.id) ?? [] }))
    .sort(
      (a, b) =>
        (priorityOrder[a.priority ?? "low"] ?? 2) - (priorityOrder[b.priority ?? "low"] ?? 2),
    );
  // #470: a task waiting on another active task is not actionable yet, so it leaves the priority
  // groups for a collapsed "Blocked" section. Completing (or archiving) its blocker brings it back.
  const { ready: tasks, blocked } = partitionBlocked(allActive);
  // A blocked task shows UNDER the task it waits on, so it stays in context instead of vanishing
  // into a section at the bottom. Only one whose blocker is not in this view (another list tab)
  // falls back to the collapsed Blocked section, which names the blocker.
  const { childrenOf, orphans } = nestBlocked(allActive);
  const completedTasks = (completedResult.data ?? []) as Task[];

  const high = tasks.filter((t) => t.priority === "high");
  const medium = tasks.filter((t) => t.priority === "medium");
  const low = tasks.filter((t) => t.priority === "low" || !t.priority);

  const renderTask = (task: (typeof allActive)[number], nested = false) => (
    <TaskItem
      task={task}
      nestedUnderBlocker={nested}
      lists={lists}
      blockerOptions={blockerOptions}
      completeAction={completeTask}
      archiveAction={archiveTask}
      updateAction={updateTask}
      addSubtaskAction={addSubtask}
      completeSubtaskAction={completeSubtask}
      deleteSubtaskAction={deleteSubtask}
      scheduleAction={scheduleTaskAction}
      unscheduleAction={unscheduleTaskAction}
      series={task.series_id ? (seriesById.get(task.series_id) ?? null) : null}
      missedCount={task.missedCount}
      stopSeriesAction={stopSeriesAction}
      detachAction={detachOccurrenceAction}
      updateSeriesAction={updateSeriesAction}
    />
  );

  // A task, then the tasks waiting on it, indented under a hairline like subtasks. Chains recurse.
  const renderTree = (task: (typeof allActive)[number], nested = false): ReactNode => (
    <>
      {renderTask(task, nested)}
      {(childrenOf.get(task.id) ?? []).map((child) => (
        <div
          key={child.id}
          style={{
            marginLeft: 22,
            paddingLeft: "var(--space-2)",
            borderLeft: "1px solid var(--rule-soft)",
          }}
        >
          {renderTree(child, true)}
        </div>
      ))}
    </>
  );

  // New tasks default into the list you're viewing ("all"/"none" → uncategorised).
  const defaultListId = selected === "all" || selected === "none" ? "" : selected;

  return (
    <div className="tasks-ui max-w-2xl">
      {/* Header */}
      <div style={{ marginBottom: "var(--space-5)" }}>
        <h1
          className="font-heading font-semibold"
          style={{ fontSize: 24, color: "var(--color-text)" }}
        >
          Tasks
        </h1>
        <p
          className="mt-1"
          style={{ fontSize: "var(--t-micro)", color: "var(--color-text-muted)" }}
        >
          {tasks.length} active
          {blocked.length > 0 ? ` · ${blocked.length} blocked` : ""}
          {completedTasks.length > 0
            ? ` · ${completedTasks.length} completed in ${COMPLETED_RETENTION_DAYS} days`
            : ""}
        </p>
      </div>

      {/* List tabs — TickTick-style folders (All · lists · +) */}
      <ListTabs
        lists={lists}
        selected={selected}
        counts={counts}
        createAction={createList}
        renameAction={renameList}
        deleteAction={deleteList}
      />

      {/* Always-visible add form — inline, hairline bottom rule, transparent */}
      {expiring.length > 0 && (
        <SeriesExpiringBanner
          series={expiring}
          today={todayStr}
          extendAction={extendSeriesAction}
          dismissAction={dismissSeriesAction}
        />
      )}

      <AddTaskForm addAction={addTask} lists={lists} defaultListId={defaultListId} />

      {/* Priority groups — hairline-separated rows, no card shell */}
      {tasks.length > 0 && (
        <div>
          {[
            { label: "High", items: high },
            { label: "Medium", items: medium },
            { label: "Low", items: low },
          ].map(({ label, items }) =>
            items.length > 0 ? (
              <section
                key={label}
                style={{ paddingTop: "var(--space-6)", paddingBottom: "var(--space-2)" }}
              >
                <h2 className="db-section-label">
                  {label}
                  <span className="meta">· {items.length}</span>
                </h2>
                <div>
                  {items.map((task, i) => (
                    <div
                      key={task.id}
                      style={i > 0 ? { borderTop: "1px solid var(--rule-soft)" } : {}}
                    >
                      {renderTree(task)}
                    </div>
                  ))}
                </div>
              </section>
            ) : null,
          )}
        </div>
      )}

      {orphans.length > 0 && (
        <BlockedTasks count={orphans.length}>
          {orphans.map((task, i) => (
            <div key={task.id} style={i > 0 ? { borderTop: "1px solid var(--rule-soft)" } : {}}>
              {renderTree(task)}
            </div>
          ))}
        </BlockedTasks>
      )}

      {tasks.length === 0 && blocked.length === 0 && completedTasks.length === 0 && (
        <p
          style={{
            fontSize: "var(--t-body)",
            color: "var(--color-text-faint)",
            paddingTop: "var(--space-6)",
          }}
        >
          {selected === "all" ? "No tasks. Add one above." : "No tasks in this list yet."}
        </p>
      )}

      {silent.length > 0 && <SeriesSilentNotice series={silent} horizonDays={SPAWN_HORIZON_DAYS} />}

      {/* Completed section — low-emphasis, faint, collapsed by default */}
      {completedTasks.length > 0 && (
        <div style={{ marginTop: "var(--space-7)" }}>
          <CompletedTasks
            tasks={completedTasks}
            restoreAction={restoreTask}
            retentionDays={COMPLETED_RETENTION_DAYS}
            timeZone={USER_TZ}
            today={todayStr}
          />
        </div>
      )}
    </div>
  );
}
