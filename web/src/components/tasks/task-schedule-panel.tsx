"use client";

import { useState, type TransitionStartFunction } from "react";
import type { ScheduleBlock } from "@/lib/tasks/schedule-task";
import type { Task } from "@/lib/types";
import { PanelButton, PanelX, fieldStyle } from "./row-panel";
import { localParts } from "./task-dates";
import TimeSelect from "./time-select";

type Result = Promise<{ error?: string; warning?: string }>;

/** Puts a task on the calendar. Its messages show here, next to the form, not on the row. */
export function TaskSchedulePanel({
  task,
  startTransition,
  scheduleAction,
  unscheduleAction,
  onClose,
}: {
  task: Task;
  /** The row's, so the whole row dims while this saves. */
  startTransition: TransitionStartFunction;
  scheduleAction: (id: string, block: ScheduleBlock) => Result;
  unscheduleAction: (id: string) => Result;
  onClose: () => void;
}) {
  // Scheduling — seed from an existing block. All-day: date only, times blank. Timed: date + times.
  const seededStart = task.scheduled_start ? localParts(task.scheduled_start) : null;
  const seededEnd = task.scheduled_end ? localParts(task.scheduled_end) : null;
  const seededDate = task.scheduled_all_day
    ? (task.scheduled_start ?? "").slice(0, 10) // noon-UTC marker → the intended date
    : (seededStart?.date ?? "");
  const [schedDate, setSchedDate] = useState(seededDate);
  const [schedStart, setSchedStart] = useState(
    task.scheduled_all_day ? "" : (seededStart?.time ?? ""),
  );
  const [schedEnd, setSchedEnd] = useState(task.scheduled_all_day ? "" : (seededEnd?.time ?? ""));
  const [schedNote, setSchedNote] = useState<string | null>(null);

  function saveSchedule() {
    if (!schedDate) {
      setSchedNote("Pick a date.");
      return;
    }
    if (schedStart && schedEnd && schedEnd <= schedStart) {
      setSchedNote("End time must be after start time.");
      return;
    }
    // A start time → timed (blank end defaults to +30 min). No start time → all-day.
    const block: ScheduleBlock = schedStart
      ? (() => {
          const s = new Date(`${schedDate}T${schedStart}`);
          const e = schedEnd
            ? new Date(`${schedDate}T${schedEnd}`)
            : new Date(s.getTime() + 30 * 60_000);
          return { allDay: false as const, startISO: s.toISOString(), endISO: e.toISOString() };
        })()
      : { allDay: true, date: schedDate };
    setSchedNote(null);
    startTransition(async () => {
      const res = await scheduleAction(task.id, block);
      if (res.error) {
        setSchedNote(res.error);
        return;
      }
      if (res.warning) setSchedNote(res.warning);
      else onClose();
    });
  }

  function removeSchedule() {
    startTransition(async () => {
      const res = await unscheduleAction(task.id);
      if (res.error) setSchedNote(res.error);
      else {
        setSchedNote(res.warning ?? null);
        if (!res.warning) onClose();
      }
    });
  }

  return (
    <div style={{ paddingBottom: "var(--space-3)", paddingLeft: 56 }}>
      <div className="flex items-center flex-wrap" style={{ gap: "var(--space-2)" }}>
        <input
          type="date"
          aria-label="Schedule date"
          value={schedDate}
          onChange={(e) => setSchedDate(e.target.value)}
          className="focus:outline-none"
          style={fieldStyle}
        />
        <TimeSelect
          ariaLabel="Start time"
          value={schedStart}
          onChange={setSchedStart}
          placeholder="all-day"
        />
        <span style={{ color: "var(--color-text-faint)", fontSize: "var(--t-micro)" }}>–</span>
        <TimeSelect
          ariaLabel="End time"
          value={schedEnd}
          onChange={setSchedEnd}
          placeholder="end"
        />
        <span
          style={{ fontSize: "var(--t-micro)", color: "var(--color-text-faint)" }}
          title="Leave times blank for an all-day event"
        >
          {schedStart ? "" : "all-day"}
        </span>
        <PanelButton look="primary" onClick={saveSchedule}>
          {task.scheduled_start ? "Update" : "Add to calendar"}
        </PanelButton>
        {task.scheduled_start && (
          <button
            onClick={removeSchedule}
            className="transition-opacity hover:opacity-70"
            style={{ fontSize: "var(--t-micro)", color: "var(--color-danger)" }}
          >
            Remove
          </button>
        )}
        <PanelX title="Cancel" onClick={onClose} />
      </div>
      {schedNote && (
        <p style={{ fontSize: "var(--t-micro)", color: "var(--color-danger)", marginTop: 4 }}>
          {schedNote}
        </p>
      )}
    </div>
  );
}
