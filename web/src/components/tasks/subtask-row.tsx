"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { X } from "lucide-react";
import { useUndoToast } from "@/components/ui/undo-toast";
import type { Subtask } from "@/lib/types";
import { rowErrorStyle, runAction } from "./run-action";

export function SubtaskRow({
  subtask,
  completeSubtaskAction,
  deleteSubtaskAction,
  updateAction,
}: {
  subtask: Subtask;
  completeSubtaskAction: (id: string) => Promise<{ error?: string }>;
  deleteSubtaskAction: (id: string) => Promise<{ error?: string }>;
  updateAction: (
    id: string,
    fields: { title?: string; due_date?: string | null; priority?: string | null },
  ) => Promise<{ error?: string }>;
}) {
  const { deferDelete } = useUndoToast();
  const [isPending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(subtask.title);
  const [rowError, setRowError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  function commitEdit() {
    setEditing(false);
    const trimmed = editTitle.trim();
    if (trimmed && trimmed !== subtask.title) {
      startTransition(async () => {
        const ok = await runAction(() => updateAction(subtask.id, { title: trimmed }), setRowError);
        // Put the old title back so the row never shows a value the database does not hold.
        if (!ok) setEditTitle(subtask.title);
      });
    } else {
      setEditTitle(subtask.title);
    }
  }

  const done = subtask.status === "completed";

  return (
    <>
      <div
        className="flex items-center gap-2"
        style={{
          opacity: isPending ? 0.4 : 1,
          transition: "opacity var(--motion-fast) var(--ease-out-quart)",
          borderLeft: "1px solid var(--rule-soft)",
          marginLeft: 18,
          paddingLeft: "var(--space-3)",
        }}
      >
        {/* Checkbox — 32px; 44px on touch via .tasks-ui (globals.css) */}
        <button
          onClick={() =>
            !done &&
            startTransition(async () => {
              await runAction(() => completeSubtaskAction(subtask.id), setRowError);
            })
          }
          disabled={isPending || done}
          className="flex-shrink-0 flex items-center justify-center transition-opacity hover:opacity-70"
          style={{ width: 32, height: 32 }}
          title={done ? "Completed" : "Mark complete"}
        >
          <span
            className="block flex items-center justify-center"
            style={{
              width: 14,
              height: 14,
              borderRadius: 3,
              border: "1.5px solid var(--rule)",
              background: done ? "var(--color-text-faint)" : "transparent",
              borderColor: done ? "var(--color-text-faint)" : "var(--rule)",
            }}
          />
        </button>

        {/* Title */}
        <div className="flex-1 min-w-0">
          {editing ? (
            <input
              ref={inputRef}
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              onBlur={commitEdit}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitEdit();
                if (e.key === "Escape") {
                  setEditTitle(subtask.title);
                  setEditing(false);
                }
              }}
              className="w-full bg-transparent focus:outline-none"
              style={{ color: "var(--color-text)", fontSize: "var(--t-micro)" }}
            />
          ) : (
            <span
              className="cursor-text"
              style={{
                fontSize: "var(--t-micro)",
                color: done ? "var(--color-text-faint)" : "var(--color-text)",
                textDecoration: done ? "line-through" : "none",
              }}
              onClick={() => !done && setEditing(true)}
            >
              {subtask.title}
            </span>
          )}
        </div>

        {/* Delete */}
        {!done && (
          <button
            onClick={() =>
              deferDelete({
                id: subtask.id,
                message: `"${subtask.title}" removed`,
                failure: "Couldn't remove that item",
                commit: () => deleteSubtaskAction(subtask.id),
              })
            }
            disabled={isPending}
            className="flex-shrink-0 p-1 rounded transition-opacity hover:opacity-70"
            style={{ color: "var(--color-text-faint)" }}
            title="Remove"
          >
            <X size={12} />
          </button>
        )}
      </div>
      {rowError && (
        <p role="alert" style={{ ...rowErrorStyle, paddingLeft: 8 }}>
          {rowError}
        </p>
      )}
    </>
  );
}
