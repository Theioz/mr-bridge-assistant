"use client";

import { useState, useTransition, useRef, useEffect } from "react";
import {
  Archive,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
  CircleSlash,
} from "lucide-react";
import type { Task, TaskList, TaskSeries } from "@/lib/types";
import type { ScheduleBlock } from "@/lib/tasks/schedule-task";
import OverflowMenu, { type OverflowMenuItem } from "@/components/ui/overflow-menu";
import { useUndoToast } from "@/components/ui/undo-toast";
import { PanelX } from "./row-panel";
import { rowErrorStyle, runAction } from "./run-action";
import { SubtaskRow } from "./subtask-row";
import { ListChip, TaskChips } from "./task-chips";
import { TaskEditPanel, type TaskFields } from "./task-edit-panel";
import { TaskSchedulePanel } from "./task-schedule-panel";
import { EditScopePrompt, StopSeriesPrompt } from "./task-series-prompts";

interface Props {
  task: Task;
  lists: TaskList[];
  /** Tasks this one may be blocked by (#470): top-level, active, not series occurrences. */
  blockerOptions?: { id: string; title: string }[];
  /** Rendered indented under its blocker, so the chip need not repeat the blocker's name. */
  nestedUnderBlocker?: boolean;
  completeAction: (id: string) => Promise<{ error?: string }>;
  archiveAction: (id: string) => Promise<{ error?: string }>;
  updateAction: (
    id: string,
    fields: {
      title?: string;
      due_date?: string | null;
      priority?: string | null;
      list_id?: string | null;
      blocked_by?: string | null;
    },
  ) => Promise<{ error?: string }>;
  addSubtaskAction: (parentId: string, title: string) => Promise<{ error?: string }>;
  completeSubtaskAction: (id: string) => Promise<{ error?: string }>;
  deleteSubtaskAction: (id: string) => Promise<{ error?: string }>;
  scheduleAction: (
    id: string,
    block: ScheduleBlock,
  ) => Promise<{ error?: string; warning?: string }>;
  unscheduleAction: (id: string) => Promise<{ error?: string; warning?: string }>;
  /** The rule behind this occurrence, when the task carries a series_id (#468). */
  series?: TaskSeries | null;
  /** Occurrences of this series already due and not done, behind the one shown. */
  missedCount?: number;
  /** "Stop repeating" — removes the rule and its future unfinished occurrences. */
  stopSeriesAction?: (seriesId: string) => Promise<{ error?: string }>;
  /** "This occurrence only" — split the row out of its series so a series edit won't overwrite it. */
  detachAction?: (taskId: string) => Promise<{ error?: string }>;
  /** "Whole series" — edit the rule; future unfinished occurrences are regenerated from it. */
  updateSeriesAction?: (
    seriesId: string,
    fields: {
      title?: string;
      priority?: string | null;
      list_id?: string | null;
      ends_on?: string | null;
    },
  ) => Promise<{ error?: string }>;
}

export default function TaskItem({
  task,
  lists,
  blockerOptions = [],
  nestedUnderBlocker = false,
  completeAction,
  archiveAction,
  updateAction,
  addSubtaskAction,
  completeSubtaskAction,
  deleteSubtaskAction,
  scheduleAction,
  unscheduleAction,
  series = null,
  missedCount = 0,
  stopSeriesAction,
  detachAction,
  updateSeriesAction,
}: Props) {
  const { deferDelete, hidden } = useUndoToast();
  // Two-step so "stop repeating" can't be a single misclick — it removes future occurrences.
  const [confirmStop, setConfirmStop] = useState(false);
  const [isPending, startTransition] = useTransition();
  // Which edit a pending change should apply to. Null = no prompt showing. This is the part that
  // gets skipped and then hurts: silently editing one occurrence when the user meant the rule
  // (or vice versa) is the classic recurring-task bug.
  const [scopePrompt, setScopePrompt] = useState<null | { title: string } | { fields: TaskFields }>(
    null,
  );
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);
  const inputRef = useRef<HTMLInputElement>(null);

  const subtasks = (task.subtasks ?? []).filter((s) => !hidden.has(s.id));
  const defaultExpanded = subtasks.length <= 3;
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [addInput, setAddInput] = useState("");
  // Set when "Add item" is picked from the overflow menu, so the add row stays put even after
  // the pointer leaves the row (#761). Touch has no hover, so this is its route to the field.
  const [addOpen, setAddOpen] = useState(false);
  const addInputRef = useRef<HTMLInputElement>(null);

  const [showEditPanel, setShowEditPanel] = useState(false);
  const taskList = task.list_id ? lists.find((l) => l.id === task.list_id) : null;

  const [showSchedule, setShowSchedule] = useState(false);
  // ONE slot for the whole row (#687), not one per mutation. The schedule panel keeps its own.
  const [rowError, setRowError] = useState<string | null>(null);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const markerColor = task.priority === "high" ? "var(--accent)" : "var(--color-text-faint)";

  const completedCount = subtasks.filter((s) => s.status === "completed").length;
  const totalCount = subtasks.length;
  const allDone = totalCount > 0 && completedCount === totalCount;

  function handleComplete() {
    startTransition(async () => {
      await runAction(() => completeAction(task.id), setRowError);
    });
  }

  function handleArchive() {
    deferDelete({
      id: task.id,
      message: `"${task.title}" archived`,
      failure: "Couldn't archive that task",
      commit: () => archiveAction(task.id),
      restorable: true,
    });
  }

  function commitEdit() {
    setEditing(false);
    const trimmed = editTitle.trim();
    if (!trimmed || trimmed === task.title) {
      setEditTitle(task.title);
      return;
    }
    // A recurring occurrence must not silently pick a scope for the user.
    if (task.series_id && series && detachAction && updateSeriesAction) {
      setScopePrompt({ title: trimmed });
      return;
    }
    startTransition(async () => {
      const ok = await runAction(() => updateAction(task.id, { title: trimmed }), setRowError);
      // Restore the old title on failure so the row never displays a value the database rejected.
      if (!ok) setEditTitle(task.title);
    });
  }

  /** Apply the pending edit to just this row, detaching it from the series first. */
  function applyToOccurrence() {
    const prompt = scopePrompt;
    setScopePrompt(null);
    if (!prompt || !detachAction) return;
    startTransition(async () => {
      const detached = await runAction(() => detachAction(task.id), setRowError);
      if (!detached) {
        setEditTitle(task.title);
        return;
      }
      const change =
        "title" in prompt
          ? prompt
          : {
              due_date: prompt.fields.due_date,
              priority: prompt.fields.priority,
              list_id: prompt.fields.list_id,
            };
      const ok = await runAction(() => updateAction(task.id, change), setRowError);
      if (!ok) setEditTitle(task.title);
    });
  }

  /** Apply the pending edit to the rule, so future occurrences follow it. */
  function applyToSeries() {
    const prompt = scopePrompt;
    setScopePrompt(null);
    if (!prompt || !series || !updateSeriesAction) return;
    startTransition(async () => {
      const change =
        "title" in prompt
          ? prompt
          : { priority: prompt.fields.priority, list_id: prompt.fields.list_id };
      const ok = await runAction(() => updateSeriesAction(series.id, change), setRowError);
      if (!ok) setEditTitle(task.title);
    });
  }

  function saveFields(fields: TaskFields) {
    setShowEditPanel(false);
    if (task.series_id && series && detachAction && updateSeriesAction) {
      setScopePrompt({ fields });
      return;
    }
    startTransition(async () => {
      await runAction(() => updateAction(task.id, fields), setRowError);
    });
  }

  function handleAddSubtask(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    const trimmed = addInput.trim();
    if (!trimmed) return;
    setAddInput("");
    startTransition(async () => {
      await runAction(() => addSubtaskAction(task.id, trimmed), setRowError);
    });
    setTimeout(() => addInputRef.current?.focus(), 50);
  }

  function openAddItem() {
    setAddOpen(true);
    setExpanded(true);
    setTimeout(() => addInputRef.current?.focus(), 0);
  }

  const menuItems: OverflowMenuItem[] = [
    {
      key: "add-item",
      label: "Add item",
      icon: <Plus size={13} />,
      onSelect: openAddItem,
    },
    {
      key: "schedule",
      label: task.scheduled_start ? "Edit calendar block" : "Add to calendar",
      icon: <CalendarClock size={13} />,
      onSelect: () => setShowSchedule((v) => !v),
    },
    ...(task.series_id && series && stopSeriesAction
      ? [
          {
            key: "stop-series",
            label: "Stop repeating…",
            icon: <CircleSlash size={13} />,
            hint: "Keeps completed history, removes future occurrences",
            danger: true,
            onSelect: () => setConfirmStop(true),
          },
        ]
      : []),
    {
      key: "archive",
      label: "Archive",
      icon: <Archive size={13} />,
      onSelect: handleArchive,
    },
  ];

  if (hidden.has(task.id)) return null;

  return (
    <div
      className="task-row"
      style={{
        opacity: isPending ? 0.4 : 1,
        transition: "opacity var(--motion-fast) var(--ease-out-quart)",
      }}
    >
      {/* Parent row — hairline-separated, flush left, 44px touch target drives height.
          flex-wrap is load-bearing: every chip and button below is flex-shrink-0, so on a
          narrow screen the title group is the only thing that can give, and without a wrap it
          gives everything. See the minWidth floor on the title group. */}
      <div
        className="flex items-center flex-wrap"
        style={{ columnGap: "var(--space-3)", rowGap: "var(--space-1)" }}
      >
        {/* Completion circle — 44px touch target, neutral hairline border */}
        <button
          onClick={handleComplete}
          disabled={isPending}
          className="flex-shrink-0 flex items-center justify-center transition-opacity hover:opacity-70"
          style={{ width: 44, height: 44 }}
          title="Mark complete"
        >
          <span
            className="rounded-full block"
            style={{
              width: 18,
              height: 18,
              border: "2px solid var(--color-text-faint)",
              background: "transparent",
            }}
          />
        </button>

        {/* Priority marker dot — amber for high, faint otherwise */}
        <span
          className="flex-shrink-0 rounded-full"
          style={{ width: 6, height: 6, background: markerColor }}
          aria-hidden
        />

        {/* Title + subtask progress */}
        <div
          className="flex-1 min-w-0 flex items-center"
          style={{
            gap: "var(--space-2)",
            // The floor that makes flex-wrap fire. Chips and buttons are all flex-shrink-0, so
            // the row's entire shortfall lands here; with no floor this collapsed to ~30px and
            // the title wrapped one character per line. At the floor the metadata no longer
            // fits beside it and wraps to a second line instead, which is the readable outcome.
            // On a wide screen everything fits on one line and the floor never binds, so
            // desktop is unchanged.
            minWidth: "min(60%, 14rem)",
          }}
        >
          {editing ? (
            <input
              ref={inputRef}
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              onBlur={commitEdit}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitEdit();
                if (e.key === "Escape") {
                  setEditTitle(task.title);
                  setEditing(false);
                }
              }}
              className="flex-1 bg-transparent focus:outline-none"
              style={{ color: "var(--color-text)", fontSize: "var(--t-body)" }}
            />
          ) : (
            <span
              className="cursor-text"
              style={{
                color: "var(--color-text)",
                fontSize: "var(--t-body)",
                // The title is the row's primary content and must win the fight for width.
                // Without `flex: 1` it has no flex-basis of its own, so every pixel the row
                // is short comes out of it — down to one character per line on a phone.
                flex: "1 1 auto",
                minWidth: 0,
                overflowWrap: "break-word",
              }}
              onClick={() => setEditing(true)}
            >
              {task.title}
            </span>
          )}
          <span className="hidden sm:contents">
            <ListChip task={task} taskList={taskList} maxWidth="40%" />
          </span>
          {totalCount > 0 && (
            <span
              className="tnum flex-shrink-0"
              style={{
                fontSize: "var(--t-micro)",
                color: allDone ? "var(--color-positive)" : "var(--color-text-faint)",
              }}
            >
              {completedCount}/{totalCount}
            </span>
          )}
        </div>

        {/* Metadata + actions. On a phone this is its own line under the title (indented to
            line up with it), chips left and actions right; from sm up it is display:contents,
            so its children sit in the parent row exactly as before. */}
        <div
          className="flex w-full items-center flex-wrap sm:contents"
          style={{ paddingLeft: 74, columnGap: "var(--space-3)", rowGap: "var(--space-1)" }}
        >
          <span className="contents sm:hidden">
            <ListChip task={task} taskList={taskList} maxWidth="60%" />
          </span>
          <TaskChips
            task={task}
            series={series}
            missedCount={missedCount}
            nestedUnderBlocker={nestedUnderBlocker}
          />
          <div className="flex items-center ml-auto sm:contents">
            {/* Expand/collapse chevron */}
            {totalCount > 0 && (
              <button
                onClick={() => setExpanded((v) => !v)}
                className="flex-shrink-0 flex items-center justify-center transition-opacity hover:opacity-70"
                style={{ width: 32, height: 32, color: "var(--color-text-faint)" }}
                title={expanded ? "Collapse" : "Expand"}
                aria-label={expanded ? "Collapse items" : "Expand items"}
                aria-expanded={expanded}
              >
                {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </button>
            )}

            {/* Edit due date / priority — the one action kept visible; the rest live in the
                overflow menu so a row carries two controls, not five (issue 761). */}
            <button
              onClick={() => setShowEditPanel((v) => !v)}
              className="flex-shrink-0 flex items-center justify-center transition-opacity hover:opacity-70"
              style={{ width: 32, height: 32, color: "var(--color-text-faint)" }}
              title="Edit due date / priority"
              aria-label={`Edit due date and priority for ${task.title}`}
              aria-expanded={showEditPanel}
            >
              <Pencil size={13} />
            </button>

            <OverflowMenu
              label={`More actions for ${task.title}`}
              disabled={isPending}
              iconSize={14}
              items={menuItems}
            />
          </div>
        </div>
      </div>

      {/* Row-level mutation error (#687). Persists until the next successful mutation on this row
          or an explicit dismiss — never cleared on a timer, or the failure goes invisible again,
          which is the whole bug. */}
      {rowError && (
        <div
          className="flex items-start"
          style={{ gap: "var(--space-2)", ...rowErrorStyle }}
          role="alert"
        >
          <span style={{ flex: 1, minWidth: 0 }}>{rowError}</span>
          <PanelX title="Dismiss" label="Dismiss error" onClick={() => setRowError(null)} />
        </div>
      )}

      {confirmStop && series && stopSeriesAction && (
        <StopSeriesPrompt
          disabled={isPending}
          onStop={() => {
            setConfirmStop(false);
            startTransition(async () => {
              await runAction(() => stopSeriesAction(series.id), setRowError);
            });
          }}
          onCancel={() => setConfirmStop(false)}
        />
      )}

      {scopePrompt && (
        <EditScopePrompt
          onOccurrence={applyToOccurrence}
          onSeries={applyToSeries}
          onCancel={() => {
            setScopePrompt(null);
            setEditTitle(task.title);
          }}
        />
      )}

      {showEditPanel && (
        <TaskEditPanel
          task={task}
          lists={lists}
          blockerOptions={blockerOptions}
          onSave={saveFields}
          onClose={() => setShowEditPanel(false)}
        />
      )}

      {showSchedule && (
        <TaskSchedulePanel
          task={task}
          startTransition={startTransition}
          scheduleAction={scheduleAction}
          unscheduleAction={unscheduleAction}
          onClose={() => setShowSchedule(false)}
        />
      )}

      {/* Subtask list + add input. A task with items shows them while expanded. A task with
          none used to render an "Add item…" field under every row; now that field appears only
          while the row is hovered or focused (.task-add-reveal, globals.css), or once the user
          has asked for it from the overflow menu or started typing in it (issue 761). */}
      {(totalCount > 0 ? expanded : true) && (
        <div className={totalCount === 0 && !addOpen && !addInput ? "task-add-reveal" : undefined}>
          <div
            style={{
              paddingLeft: 56,
              paddingBottom: "var(--space-2)",
              display: "flex",
              flexDirection: "column",
              gap: 2,
            }}
          >
            {subtasks.map((sub) => (
              <SubtaskRow
                key={sub.id}
                subtask={sub}
                completeSubtaskAction={completeSubtaskAction}
                deleteSubtaskAction={deleteSubtaskAction}
                updateAction={updateAction}
              />
            ))}

            <div
              className="flex items-center gap-2"
              style={{
                borderLeft: "1px solid var(--rule-soft)",
                marginLeft: 18,
                paddingLeft: "var(--space-3)",
                paddingTop: 2,
                paddingBottom: 2,
              }}
            >
              <input
                ref={addInputRef}
                value={addInput}
                onChange={(e) => setAddInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && !addInput) {
                    setAddOpen(false);
                    (e.target as HTMLInputElement).blur();
                    return;
                  }
                  handleAddSubtask(e);
                }}
                onBlur={() => {
                  if (!addInput.trim()) setAddOpen(false);
                }}
                placeholder="Add item…"
                aria-label={`Add item to ${task.title}`}
                className="flex-1 bg-transparent focus:outline-none"
                style={{
                  fontSize: "var(--t-micro)",
                  color: "var(--color-text)",
                  caretColor: "var(--accent)",
                  paddingTop: 4,
                  paddingBottom: 4,
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
