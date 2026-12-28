"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { InlineError } from "@/components/ui/inline-error";
import { mutate } from "@/lib/mutate";
import { ghostStyle } from "./meals-shared";
import type { KitchenPlannedMeal } from "./KitchenPanel";
import { PlannedMealDetail } from "./PlannedMealDetail";

/**
 * The week ahead, as planned.
 *
 * `meal_plans` shipped with only a today-scoped read (`.eq("date", todayString())`), so a week
 * of planned meals existed in the table with no surface to render on — you could plan Sunday
 * through Saturday and see none of it until each day arrived. This is that surface.
 *
 * Empty days are rendered, not hidden. A gap is the most useful thing on this panel: it's the
 * list of decisions still owed, and it's what the Sunday planning session exists to close.
 *
 * The row itself stays macro-free — `meal_plans` carries no macros of its own (see
 * .claude/rules/data-sources.md). But each row expands: clicking one reveals the ingredients
 * and macros read THROUGH its recipe or cook, never restated on the plan. A freeform meal with
 * no amounts expands to a form that turns it into a recipe.
 */

const MEAL_ORDER = ["breakfast", "lunch", "dinner", "snack"];

function dayLabel(dateStr: string, today: string): { label: string; isToday: boolean } {
  if (dateStr === today) return { label: "Today", isToday: true };
  const d = new Date(`${dateStr}T00:00:00`);
  const t = new Date(`${today}T00:00:00`);
  const diff = Math.round((d.getTime() - t.getTime()) / 86_400_000);
  if (diff === 1) return { label: "Tomorrow", isToday: false };
  return {
    label: d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
    isToday: false,
  };
}

export function WeekPlan({
  week,
  days,
  today,
}: {
  week: KitchenPlannedMeal[];
  days: string[];
  today: string;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const byDate = new Map<string, KitchenPlannedMeal[]>();
  for (const p of week) {
    const list = byDate.get(p.date) ?? [];
    list.push(p);
    byDate.set(p.date, list);
  }

  const plannedCount = week.filter((p) => p.status !== "skipped").length;
  const unplannedDays = days.filter((d) => !(byDate.get(d) ?? []).length).length;

  // A whole empty week is one fact, not seven. Seven "Nothing planned" rows pushed everything
  // else on the page below the fold (#761); the per-day gaps only earn their rows once at
  // least one day has something planned and the gaps are the decisions still owed.
  if (week.length === 0) {
    return (
      <section
        id="week-plan"
        style={{ marginBottom: "var(--space-6)", scrollMarginTop: "var(--space-5)" }}
      >
        <h2 className="font-heading font-semibold" style={headingStyle}>
          This week
        </h2>
        <p style={{ ...summaryStyle, marginBottom: 0 }}>Nothing planned this week</p>
      </section>
    );
  }

  return (
    <section
      id="week-plan"
      style={{ marginBottom: "var(--space-6)", scrollMarginTop: "var(--space-5)" }}
    >
      <h2 className="font-heading font-semibold" style={headingStyle}>
        This week
      </h2>
      <p style={{ ...summaryStyle, marginBottom: 0 }}>
        {weekSummary(plannedCount, days.length, unplannedDays)}
      </p>
      <Link href="/meals/groceries" style={groceriesStyle}>
        Grocery list →
      </Link>

      {days.map((date) => {
        const { label, isToday } = dayLabel(date, today);
        const meals = (byDate.get(date) ?? []).sort(
          (a, b) => MEAL_ORDER.indexOf(a.meal_type) - MEAL_ORDER.indexOf(b.meal_type),
        );
        return (
          <div key={date} style={dayBlockStyle}>
            <p
              style={{
                ...dayHeadStyle,
                color: isToday ? "var(--accent-text)" : "var(--color-text)",
              }}
            >
              {label}
            </p>
            {meals.length === 0 ? (
              <p style={emptyStyle}>Nothing planned</p>
            ) : (
              meals.map((p) => {
                const name = p.cooks?.name ?? p.recipes?.name ?? p.name ?? "Meal";
                const eaten = p.status === "eaten";
                const skipped = p.status === "skipped";
                const expanded = expandedId === p.id;
                return (
                  <div key={p.id}>
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : p.id)}
                      aria-expanded={expanded}
                      style={rowButtonStyle}
                    >
                      <span style={mealTypeStyle}>{p.meal_type}</span>
                      <span
                        style={{
                          ...nameStyle,
                          color: eaten || skipped ? "var(--color-text-muted)" : "var(--color-text)",
                          textDecoration: skipped ? "line-through" : undefined,
                        }}
                      >
                        {name}
                        {p.is_cheat && <span style={cheatStyle}>Cheat meal</span>}
                      </span>
                      <span style={statusStyle}>
                        {eaten
                          ? "eaten"
                          : skipped
                            ? "skipped"
                            : p.cooks
                              ? "ready"
                              : p.recipes
                                ? "needs cooking"
                                : "no amounts"}
                        <span style={{ marginLeft: 6, color: "var(--color-text-faint)" }}>
                          {expanded ? "▾" : "▸"}
                        </span>
                      </span>
                    </button>
                    {expanded && (
                      <>
                        <PlannedMealDetail meal={p} />
                        {!eaten && <RemoveFromPlan id={p.id} name={name} />}
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        );
      })}
    </section>
  );
}

/** Two taps, because there is no undo. */
function RemoveFromPlan({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    const res = await mutate("/api/meal-plan", {
      method: "DELETE",
      body: { id },
      failure: "Couldn't remove that meal",
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    router.refresh();
  }

  const style = { ...ghostStyle, minHeight: 44 };
  return (
    <div
      className="flex flex-wrap items-center"
      style={{ gap: "var(--space-2)", margin: "var(--space-2) 0 var(--space-3)" }}
    >
      {confirming ? (
        <>
          <button
            type="button"
            onClick={remove}
            disabled={busy}
            aria-label={`Yes, remove ${name} from the plan`}
            style={{ ...style, color: "var(--color-danger)" }}
          >
            {busy ? "Removing…" : "Yes, remove it"}
          </button>
          <button type="button" onClick={() => setConfirming(false)} disabled={busy} style={style}>
            Keep it
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} style={style}>
          Remove from plan
        </button>
      )}
      <InlineError message={error} style={{ flexBasis: "100%" }} />
    </div>
  );
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** "4 meals planned over the next 7 days · 3 days with nothing planned". */
function weekSummary(planned: number, dayCount: number, unplanned: number): string {
  const head = `${plural(planned, "meal")} planned over the next ${plural(dayCount, "day")}`;
  return unplanned > 0 ? `${head} · ${plural(unplanned, "day")} with nothing planned` : head;
}

const headingStyle: React.CSSProperties = {
  fontSize: "var(--t-h2)",
  color: "var(--color-text)",
  marginBottom: "var(--space-1)",
};

const summaryStyle: React.CSSProperties = {
  fontSize: "var(--t-micro)",
  color: "var(--color-text-muted)",
  marginBottom: "var(--space-4)",
};

const groceriesStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  minHeight: 44,
  marginBottom: "var(--space-2)",
  fontSize: "var(--t-meta)",
  color: "var(--accent-text)",
};

const dayBlockStyle: React.CSSProperties = {
  paddingBottom: "var(--space-3)",
  marginBottom: "var(--space-3)",
  borderBottom: "1px solid var(--rule-soft)",
};

const dayHeadStyle: React.CSSProperties = {
  fontSize: "var(--t-micro)",
  fontWeight: 600,
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  marginBottom: "var(--space-2)",
};

// The whole row is the expand toggle. Grid layout preserved; button reset applied so it reads
// as a row, not a control.
const rowButtonStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "72px 1fr auto",
  alignItems: "baseline",
  gap: "var(--space-3)",
  padding: "var(--space-1) 0",
  width: "100%",
  background: "none",
  border: "none",
  textAlign: "left",
  cursor: "pointer",
};

const mealTypeStyle: React.CSSProperties = {
  fontSize: "var(--t-micro)",
  color: "var(--color-text-muted)",
  textTransform: "capitalize",
};

const nameStyle: React.CSSProperties = {
  fontSize: "var(--t-body)",
  minWidth: 0,
  overflowWrap: "anywhere",
};

// A small inline tag, not a badge: the cheat meal is planned, so it is labelled, not flagged.
const cheatStyle: React.CSSProperties = {
  marginLeft: "var(--space-2)",
  fontSize: "var(--t-micro)",
  color: "var(--color-text-muted)",
  whiteSpace: "nowrap",
};

const statusStyle: React.CSSProperties = {
  fontSize: "var(--t-micro)",
  color: "var(--color-text-muted)",
  whiteSpace: "nowrap",
};

const emptyStyle: React.CSSProperties = {
  fontSize: "var(--t-micro)",
  color: "var(--color-text-muted)",
  fontStyle: "italic",
};
