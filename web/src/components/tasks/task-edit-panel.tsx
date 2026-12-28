"use client";

import { useState } from "react";
import type { Task, TaskList } from "@/lib/types";
import { PanelButton, PanelX, fieldStyle, panelStyle } from "./row-panel";

type Priority = "high" | "medium" | "low";

export interface TaskFields {
  due_date: string | null;
  priority: string | null;
  list_id: string | null;
  /** Present only when it was changed. */
  blocked_by?: string | null;
}

/** Due date, priority, list and blocker. Mounted when it opens, so it always starts from the task. */
export function TaskEditPanel({
  task,
  lists,
  blockerOptions,
  onSave,
  onClose,
}: {
  task: Task;
  lists: TaskList[];
  blockerOptions: { id: string; title: string }[];
  onSave: (fields: TaskFields) => void;
  onClose: () => void;
}) {
  const [dueDate, setDueDate] = useState(task.due_date ?? "");
  const [priority, setPriority] = useState((task.priority as Priority | null) ?? "medium");
  const [listId, setListId] = useState(task.list_id ?? "");
  const [blockedBy, setBlockedBy] = useState(task.blocked_by ?? "");

  function save() {
    onSave({
      due_date: dueDate || null,
      priority: priority || null,
      list_id: listId || null,
      // Only when changed: an untouched field should not re-run the DB's dependency checks on
      // every due-date edit.
      ...((blockedBy || null) !== (task.blocked_by ?? null)
        ? { blocked_by: blockedBy || null }
        : {}),
    });
  }

  return (
    <div className="flex items-center flex-wrap" style={{ ...panelStyle, gap: "var(--space-3)" }}>
      <input
        type="date"
        aria-label="Due date"
        value={dueDate}
        onChange={(e) => setDueDate(e.target.value)}
        className="focus:outline-none"
        style={fieldStyle}
      />
      {dueDate && <PanelX title="Clear date" onClick={() => setDueDate("")} />}
      <select
        aria-label="Priority"
        value={priority}
        onChange={(e) => setPriority(e.target.value as Priority)}
        className="focus:outline-none"
        style={fieldStyle}
      >
        <option value="high">High</option>
        <option value="medium">Medium</option>
        <option value="low">Low</option>
      </select>
      {lists.length > 0 && (
        <select
          aria-label="List"
          value={listId}
          onChange={(e) => setListId(e.target.value)}
          className="focus:outline-none"
          style={fieldStyle}
        >
          <option value="">No list</option>
          {lists.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      )}
      {/* A series occurrence cannot be blocked (DB trigger); detach it first. */}
      {!task.series_id && (
        <select
          aria-label="Blocked by"
          value={blockedBy}
          onChange={(e) => setBlockedBy(e.target.value)}
          className="focus:outline-none"
          style={{
            ...fieldStyle,
            color: blockedBy ? "var(--color-text)" : "var(--color-text-faint)",
            maxWidth: 200,
          }}
        >
          <option value="">Not blocked</option>
          {/* The current blocker stays selectable even once it is no longer active, so
                  opening the panel never silently changes the value. */}
          {task.blocker && !blockerOptions.some((o) => o.id === task.blocker!.id) && (
            <option value={task.blocker.id}>Blocked by: {task.blocker.title}</option>
          )}
          {blockerOptions
            .filter((o) => o.id !== task.id)
            .map((o) => (
              <option key={o.id} value={o.id}>
                Blocked by: {o.title}
              </option>
            ))}
        </select>
      )}
      <PanelButton look="primary" onClick={save}>
        Save
      </PanelButton>
      <PanelX title="Cancel" onClick={onClose} />
    </div>
  );
}
