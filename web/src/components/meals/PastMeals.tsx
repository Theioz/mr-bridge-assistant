"use client";

import { MealRowDisplay, MealRowEdit } from "./MealRows";
import { useMealEdit } from "./useMealEdit";
import { MEAL_ORDER, type MealRow } from "./meals-shared";

// ─── Past Meals (below tabs, always visible) ──────────────────────────────────

function fmtDate(d: string) {
  return new Date(d + "T00:00:00").toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function PastMeals({
  pastMeals,
  onDelete,
}: {
  pastMeals: MealRow[];
  onDelete: (id: string) => void;
}) {
  const edit = useMealEdit();
  const byDate = new Map<string, MealRow[]>();
  for (const meal of pastMeals) {
    if (!byDate.has(meal.date)) byDate.set(meal.date, []);
    byDate.get(meal.date)!.push(meal);
  }
  const dates = Array.from(byDate.keys());

  return (
    <section style={{ paddingTop: "var(--space-5)", borderTop: "1px solid var(--rule)" }}>
      <h2 className="db-section-label">Past 6 Days</h2>
      <div className="flex flex-col" style={{ gap: "var(--space-5)" }}>
        {dates.map((date) => {
          const dayMeals = (byDate.get(date) ?? []).sort(
            (a, b) => (MEAL_ORDER[a.meal_type] ?? 9) - (MEAL_ORDER[b.meal_type] ?? 9),
          );
          return (
            <div key={date}>
              <p
                className="tnum"
                style={{
                  fontSize: "var(--t-micro)",
                  color: "var(--color-text-muted)",
                  letterSpacing: "0.04em",
                  marginBottom: "var(--space-2)",
                }}
              >
                {fmtDate(date)}
              </p>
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
    </section>
  );
}
