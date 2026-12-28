"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { MealRowDisplay, MealRowEdit } from "./MealRows";
import { useMealEdit } from "./useMealEdit";
import { MEAL_ORDER, fmtMealDate, ghostStyle, type MealRow } from "./meals-shared";

// ─── Past Meals (below tabs, always visible) ──────────────────────────────────

export function PastMeals({
  pastMeals,
  onDelete,
  onRelog,
  onAddToDay,
  addableDays,
  days,
  earlierDays,
}: {
  pastMeals: MealRow[];
  onDelete: (id: string) => void;
  onRelog: (meal: MealRow) => void;
  onAddToDay: (date: string) => void;
  /** The days quick-log can write to. */
  addableDays: string[];
  /** How many days back are listed. */
  days: number;
  /** How many the next step back would list; null when nothing earlier is logged. */
  earlierDays: number | null;
}) {
  const edit = useMealEdit();
  const router = useRouter();
  const [loading, startTransition] = useTransition();
  const byDate = new Map<string, MealRow[]>();
  for (const meal of pastMeals) {
    if (!byDate.has(meal.date)) byDate.set(meal.date, []);
    byDate.get(meal.date)!.push(meal);
  }
  const dates = Array.from(byDate.keys());

  return (
    <section style={{ paddingTop: "var(--space-5)", borderTop: "1px solid var(--rule)" }}>
      <h2 className="db-section-label">Past {days} Days</h2>
      <div className="flex flex-col" style={{ gap: "var(--space-5)" }}>
        {dates.map((date) => {
          const dayMeals = (byDate.get(date) ?? []).sort(
            (a, b) => (MEAL_ORDER[a.meal_type] ?? 9) - (MEAL_ORDER[b.meal_type] ?? 9),
          );
          return (
            <div key={date}>
              <div className="flex items-center justify-between">
                <p
                  className="tnum"
                  style={{
                    fontSize: "var(--t-micro)",
                    color: "var(--color-text-muted)",
                    letterSpacing: "0.04em",
                  }}
                >
                  {fmtMealDate(date)}
                </p>
                {addableDays.includes(date) && (
                  <button
                    type="button"
                    onClick={() => onAddToDay(date)}
                    aria-label={`Add a meal to ${fmtMealDate(date)}`}
                    className="transition-opacity active:opacity-70"
                    style={{
                      minHeight: 44,
                      padding: "0 var(--space-2)",
                      fontSize: "var(--t-micro)",
                      color: "var(--accent-text)",
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                    }}
                  >
                    + Add
                  </button>
                )}
              </div>
              <div>
                {dayMeals.map((m, i) => (
                  <div key={m.id} style={i > 0 ? { borderTop: "1px solid var(--rule-soft)" } : {}}>
                    {edit.editingId === m.id ? (
                      <MealRowEdit
                        fields={edit.fields}
                        saving={edit.saving}
                        error={edit.error}
                        onChange={edit.setFields}
                        onSave={edit.save}
                        onCancel={edit.cancel}
                      />
                    ) : (
                      <MealRowDisplay
                        meal={m}
                        onClick={() => edit.start(m)}
                        onRelog={() => onRelog(m)}
                        onDelete={() => onDelete(m.id)}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {dates.length === 0 && (
        <p style={{ fontSize: "var(--t-micro)", color: "var(--color-text-muted)" }}>
          Nothing logged
        </p>
      )}
      {earlierDays !== null && (
        <button
          type="button"
          disabled={loading}
          onClick={() =>
            // In the URL, so the page reloads the same days after an edit or a delete.
            startTransition(() => {
              const params = new URLSearchParams(window.location.search);
              params.set("history", String(earlierDays));
              router.replace(`/meals?${params}`, { scroll: false });
            })
          }
          style={{ ...ghostStyle, minHeight: 44, marginTop: "var(--space-4)" }}
        >
          {loading ? "Loading…" : "Show earlier meals"}
        </button>
      )}
    </section>
  );
}
