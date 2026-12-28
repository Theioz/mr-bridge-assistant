"use client";

import { useId, useState, type FormEvent } from "react";
import type { StrengthSessionSet } from "@/lib/types";
import type { WeightUnit } from "@/lib/units";
import { InlineSetLogger } from "./inline-set-logger";

/**
 * Exercises done today that no plan lists: the whole session on a day without one, or extras on a
 * day with one. An exercise is listed once it has a set, or while it waits for its first.
 */
export function UnplannedExercises({
  date,
  workoutPlanId,
  sets,
  firstOrder,
  suggestions,
  unit,
  restTimerEnabled,
  openLabel,
}: {
  date: string;
  workoutPlanId: string | null;
  /** Today's sets, minus those of planned exercises. */
  sets: StrengthSessionSet[];
  /** The lowest exercise_order free for use here. */
  firstOrder: number;
  suggestions: string[];
  unit: WeightUnit;
  restTimerEnabled: boolean;
  openLabel: string;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [added, setAdded] = useState<string[]>([]);

  const byName = new Map<string, { name: string; order: number; sets: StrengthSessionSet[] }>();
  for (const s of [...sets].sort((a, b) => a.set_number - b.set_number)) {
    const key = s.exercise_name.toLowerCase();
    const entry = byName.get(key);
    if (entry) entry.sets.push(s);
    else byName.set(key, { name: s.exercise_name, order: s.exercise_order, sets: [s] });
  }
  let nextOrder = Math.max(firstOrder, ...[...byName.values()].map((e) => e.order + 1));
  for (const n of added) {
    const key = n.toLowerCase();
    if (!byName.has(key)) byName.set(key, { name: n, order: nextOrder++, sets: [] });
  }
  const exercises = [...byName.values()].sort((a, b) => a.order - b.order);

  function add(e: FormEvent) {
    e.preventDefault();
    const typed = name.trim().replace(/\s+/g, " ");
    if (!typed) return;
    // Records are kept by name, so use the spelling already in use.
    const known = suggestions.find((s) => s.toLowerCase() === typed.toLowerCase()) ?? typed;
    setAdded((prev) => [...prev, known]);
    setName("");
  }

  if (!open && exercises.length === 0) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="dash-action"
        style={{ minHeight: 44 }}
      >
        {openLabel}
      </button>
    );
  }

  return (
    <div>
      {exercises.map((ex) => (
        <div key={ex.name.toLowerCase()} style={{ padding: "var(--space-1) 0" }}>
          <span style={{ fontSize: "var(--t-body)", fontWeight: 500, color: "var(--color-text)" }}>
            {ex.name}
          </span>
          <InlineSetLogger
            date={date}
            workoutPlanId={workoutPlanId}
            exerciseName={ex.name}
            exerciseOrder={ex.order}
            existingSets={ex.sets}
            unit={unit}
            restTimerEnabled={restTimerEnabled}
          />
        </div>
      ))}
      <form
        onSubmit={add}
        className="flex flex-wrap items-center"
        style={{ gap: "var(--space-2)", marginTop: "var(--space-2)" }}
      >
        <input
          type="text"
          aria-label="Exercise"
          placeholder="Exercise"
          autoComplete="off"
          list={listId}
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          style={{
            flex: "1 1 160px",
            minWidth: 0,
            minHeight: 44,
            padding: "0 var(--space-3)",
            fontSize: "var(--t-body)", // Prevents iOS auto-zoom on focus
            color: "var(--color-text)",
            background: "transparent",
            border: "1px solid var(--rule)",
            borderRadius: "var(--r-2)",
          }}
        />
        <datalist id={listId}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <button
          type="submit"
          disabled={!name.trim()}
          className="dash-action"
          style={{ minHeight: 44 }}
        >
          Add exercise
        </button>
      </form>
    </div>
  );
}
