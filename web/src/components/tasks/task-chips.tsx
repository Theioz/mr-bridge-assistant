import { CalendarClock, Lock, Repeat } from "lucide-react";
import { isBlocked } from "@/lib/tasks/blockers";
import { cadenceLabel, type Freq } from "@/lib/tasks/recurrence";
import type { Task, TaskList, TaskSeries } from "@/lib/types";
import { formatDay, formatScheduled, relativeDue } from "./task-dates";

/** List, or the category older tasks have. Beside the title on wide screens, below it on phones. */
export function ListChip({
  task,
  taskList,
  maxWidth,
}: {
  task: Task;
  taskList: TaskList | null | undefined;
  maxWidth: string;
}) {
  return taskList ? (
    <span
      className="flex items-center min-w-0"
      style={{
        gap: 4,
        fontSize: "var(--t-micro)",
        color: "var(--color-text-faint)",
        // Metadata yields to the title: truncate rather than squeeze it out.
        flexShrink: 1,
        maxWidth,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
      }}
    >
      <span
        className="rounded-full block"
        style={{
          width: 6,
          height: 6,
          background: taskList.color ?? "var(--color-text-faint)",
        }}
        aria-hidden
      />
      {taskList.name}
    </span>
  ) : (
    task.category && (
      <span
        className="min-w-0"
        style={{
          fontSize: "var(--t-micro)",
          color: "var(--color-text-faint)",
          // Same rule as the list chip: the title outranks the category.
          flexShrink: 1,
          maxWidth,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {task.category}
      </span>
    )
  );
}

/** Due date, repeat rule, missed count, calendar block and blocker. */
export function TaskChips({
  task,
  series,
  missedCount,
  nestedUnderBlocker,
}: {
  task: Task;
  series: TaskSeries | null;
  missedCount: number;
  nestedUnderBlocker: boolean;
}) {
  const due = task.due_date ? relativeDue(task.due_date) : null;
  const blocked = isBlocked(task);

  return (
    <>
      {/* Due date */}
      {due && (
        <span
          className="flex-shrink-0 tnum"
          style={{
            fontSize: "var(--t-micro)",
            color: due.urgent ? "var(--color-danger)" : "var(--color-text-faint)",
          }}
        >
          {due.label}
        </span>
      )}

      {/* Recurring-series chip */}
      {task.series_id && series && (
        <span
          className="flex items-center flex-shrink-0"
          style={{ gap: 3, fontSize: "var(--t-micro)", color: "var(--color-text-muted)" }}
          title={`Repeats ${cadenceLabel({ freq: series.freq as Freq, interval: series.interval, byweekday: series.byweekday })}${series.ends_on ? ` until ${series.ends_on}` : ""}`}
        >
          <Repeat size={11} />
          {cadenceLabel({
            freq: series.freq as Freq,
            interval: series.interval,
            byweekday: series.byweekday,
          })}
        </span>
      )}

      {missedCount > 0 && (
        <span
          className="flex-shrink-0 tnum"
          style={{ fontSize: "var(--t-micro)", color: "var(--color-danger)" }}
          title={`${missedCount} earlier occurrence${missedCount === 1 ? "" : "s"} of this series were due and not done`}
        >
          +{missedCount} missed
        </span>
      )}

      {/* Scheduled block chip */}
      {task.scheduled_start && (
        <span
          className="flex items-center flex-shrink-0 tnum"
          style={{ gap: 3, fontSize: "var(--t-micro)", color: "var(--accent-text)" }}
          title="On your calendar"
        >
          <CalendarClock size={11} />
          {task.scheduled_all_day
            ? `${formatDay(task.scheduled_start)} · all day`
            : formatScheduled(task.scheduled_start)}
        </span>
      )}
      {/* Blocked-by chip (#470) — only while the blocker is still active */}
      {blocked && task.blocker && (
        <span
          // On one line (sm+) the row has no width to spare: a long blocker title would push
          // the action buttons onto a stray line. Cap it there; the title attribute has it all.
          className="flex items-center min-w-0 max-w-full sm:max-w-40"
          style={{
            gap: 3,
            fontSize: "var(--t-micro)",
            color: "var(--color-text-muted)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
          title={`Waiting on: ${task.blocker.title}`}
        >
          <Lock size={11} className="flex-shrink-0" aria-hidden />
          <span className="truncate">
            {nestedUnderBlocker ? "Waiting" : `Blocked by ${task.blocker.title}`}
          </span>
        </span>
      )}
    </>
  );
}
