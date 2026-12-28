export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";
import TaskItem from "@/components/tasks/task-item";

export const metadata: Metadata = {
  title: "Tasks",
  description: "Active tasks with priorities and due dates.",
};
import AddTaskForm from "@/components/tasks/add-task-form";
import CompletedTasks from "@/components/tasks/completed-tasks";
import ListTabs from "@/components/tasks/list-tabs";
import { occurrenceDates } from "@/lib/tasks/series";
import { isSilent, SPAWN_HORIZON_DAYS, type OccurrenceRow } from "@/lib/tasks/series-health";
import SeriesSilentNotice, { type SilentSeries } from "@/components/tasks/series-silent-notice";
import { isExpiringSoon, type Freq } from "@/lib/tasks/recurrence";
import { collapseSeriesOccurrences } from "@/lib/tasks/collapse";
import { BLOCKER_EMBED, nestBlocked, partitionBlocked } from "@/lib/tasks/blockers";
import BlockedTasks from "@/components/tasks/blocked-tasks";
import { COMPLETED_RETENTION_DAYS, retentionCutoff } from "@/lib/tasks/retention";
import SeriesExpiringBanner from "@/components/tasks/series-expiring-banner";
import { addDays, todayString, userTz } from "@/lib/timezone";
import type { Task, TaskList, TaskSeries } from "@/lib/types";
import { logError } from "@/lib/log";
import {
  addSubtask,
  addTask,
  archiveTask,
  completeSubtask,
  completeTask,
  createList,
  deleteList,
  deleteSubtask,
  detachOccurrenceAction,
  dismissSeriesAction,
  extendSeriesAction,
  renameList,
  restoreTask,
  scheduleTaskAction,
  stopSeriesAction,
  unscheduleTaskAction,
  updateSeriesAction,
  updateTask,
} from "@/lib/tasks/actions";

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

  if (activeResult.error) logError("tasks", "active query error", activeResult.error);
  if (completedResult.error) logError("tasks", "completed query error", completedResult.error);
  if (subtasksResult.error) logError("tasks", "subtasks query error", subtasksResult.error);
  if (listsResult.error) logError("tasks", "lists query error", listsResult.error);
  if (seriesResult.error) logError("tasks", "series query error", seriesResult.error);
  if (seriesRowsResult.error)
    logError("tasks", "series occurrence query error", seriesRowsResult.error);
  if (blockerOptionsResult.error)
    logError("tasks", "blocker options query error", blockerOptionsResult.error);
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
          style={{ fontSize: "var(--t-h1)", color: "var(--color-text)" }}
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
            timeZone={userTz()}
            today={todayStr}
          />
        </div>
      )}
    </div>
  );
}
