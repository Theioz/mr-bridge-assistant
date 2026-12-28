"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, RefreshCw, Loader2 } from "lucide-react";
import Link from "next/link";
import type { MacroGoals, MacroTotals } from "@/lib/nutrition/daily-macros";
import { mutate } from "@/lib/mutate";
import { InlineError } from "@/components/ui/inline-error";
import { LabelLog } from "./LabelLog";
import { MacroBars, SugarTotalRow } from "./MacroBars";
import { MealRowDisplay, MealRowEdit } from "./MealRows";
import { useMealEdit } from "./useMealEdit";
import {
  MEAL_ORDER,
  MEAL_TYPES,
  ctaStyle,
  fmtMealDate,
  inputStyle,
  type MealRow,
  type MealType,
} from "./meals-shared";

interface MacroEstimate {
  calories?: number | null;
  protein_g?: number | null;
  carbs_g?: number | null;
  fat_g?: number | null;
  meal_type_guess?: string | null;
}

/** So the page can scroll here when a past day asks for a meal. */
export const QUICK_LOG_ID = "quick-log";

// ─── Today Tab ────────────────────────────────────────────────────────────────

export function TodayTab({
  todayMeals,
  macroGoals,
  macroTotals,
  pastDays,
  logDate,
  onLogDateChange,
  onLogged,
  relog,
  onRelog,
  onDelete,
}: {
  todayMeals: MealRow[];
  macroGoals: MacroGoals;
  macroTotals: MacroTotals;
  /** Days before today that can be logged to, newest first. */
  pastDays: string[];
  /** The day quick-log writes to; null is today. */
  logDate: string | null;
  onLogDateChange: (date: string | null) => void;
  onLogged: () => void;
  /** A meal to start the form from. The parent remounts this component to apply a new one. */
  relog: MealRow | null;
  onRelog: (meal: MealRow) => void;
  onDelete: (id: string) => void;
}) {
  const router = useRouter();
  const [logMealType, setLogMealType] = useState<MealType>(
    (MEAL_TYPES as readonly string[]).includes(relog?.meal_type ?? "")
      ? (relog!.meal_type as MealType)
      : "breakfast",
  );
  const [logDesc, setLogDesc] = useState(
    relog?.cooks?.name ?? relog?.recipes?.name ?? relog?.notes ?? "",
  );
  const [macrosOpen, setMacrosOpen] = useState(
    [relog?.calories, relog?.protein_g, relog?.carbs_g, relog?.fat_g].some((v) => v != null),
  );
  const [logCal, setLogCal] = useState(String(relog?.calories ?? ""));
  const [logProtein, setLogProtein] = useState(String(relog?.protein_g ?? ""));
  const [logCarbs, setLogCarbs] = useState(String(relog?.carbs_g ?? ""));
  const [logFat, setLogFat] = useState(String(relog?.fat_g ?? ""));
  const [logging, setLogging] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);
  const edit = useMealEdit();
  const [ingredientsOpen, setIngredientsOpen] = useState(false);
  const [labelOpen, setLabelOpen] = useState(false);
  const [logIngredients, setLogIngredients] = useState("");

  async function handleReanalyze() {
    if (!logIngredients.trim() && !logDesc.trim()) return;
    setReanalyzing(true);
    setLogError(null);
    const res = await mutate<MacroEstimate>("/api/meals/estimate-macros", {
      method: "POST",
      body: {
        ingredients: logIngredients.trim(),
        dish_name: logDesc.trim(),
        current_macros: {
          calories: logCal ? Number(logCal) : undefined,
          protein_g: logProtein ? Number(logProtein) : undefined,
          carbs_g: logCarbs ? Number(logCarbs) : undefined,
          fat_g: logFat ? Number(logFat) : undefined,
        },
      },
      failure: "Couldn't estimate macros",
    });
    setReanalyzing(false);
    if (!res.ok) return setLogError(res.error);
    const est = res.data;
    if (est.calories != null) setLogCal(String(est.calories));
    if (est.protein_g != null) setLogProtein(String(est.protein_g));
    if (est.carbs_g != null) setLogCarbs(String(est.carbs_g));
    if (est.fat_g != null) setLogFat(String(est.fat_g));
    if (est.meal_type_guess && (MEAL_TYPES as readonly string[]).includes(est.meal_type_guess)) {
      setLogMealType(est.meal_type_guess as MealType);
    }
    setMacrosOpen(true);
  }

  const hasAnyGoal =
    macroGoals.calories !== null ||
    macroGoals.protein !== null ||
    macroGoals.carbs !== null ||
    macroGoals.fat !== null;

  const sortedMeals = [...todayMeals].sort(
    (a, b) => (MEAL_ORDER[a.meal_type] ?? 9) - (MEAL_ORDER[b.meal_type] ?? 9),
  );

  async function handleLog() {
    // Enter submits too, and is not covered by the button's `disabled`.
    if (!logDesc.trim() || logging) return;
    const body: Record<string, string | number> = {
      meal_type: logMealType,
      notes: logDesc.trim(),
    };
    if (logDate) body.date = logDate;
    if (logCal && !isNaN(parseInt(logCal, 10))) body.calories = parseInt(logCal, 10);
    if (logProtein && !isNaN(parseFloat(logProtein))) body.protein_g = parseFloat(logProtein);
    if (logCarbs && !isNaN(parseFloat(logCarbs))) body.carbs_g = parseFloat(logCarbs);
    if (logFat && !isNaN(parseFloat(logFat))) body.fat_g = parseFloat(logFat);

    setLogging(true);
    setLogError(null);
    const res = await mutate("/api/meals/log", {
      method: "POST",
      body,
      failure: "Couldn't log that meal",
    });
    setLogging(false);
    if (!res.ok) return setLogError(res.error);

    setLogDesc("");
    setLogCal("");
    setLogProtein("");
    setLogCarbs("");
    setLogFat("");
    setLogIngredients("");
    setIngredientsOpen(false);
    setMacrosOpen(false);
    onLogged();
    router.refresh();
  }

  return (
    <div className="flex flex-col" style={{ gap: "var(--space-7)" }}>
      {/* Macros section */}
      <section>
        <h2 className="db-section-label">Today&apos;s Macros</h2>
        {hasAnyGoal ? (
          <div>
            <MacroBars totals={macroTotals} goals={macroGoals} />
            <SugarTotalRow sugar={macroTotals.sugar} />
          </div>
        ) : (
          <p style={{ fontSize: "var(--t-body)", color: "var(--color-text-muted)" }}>
            No nutrition goals set.{" "}
            <Link
              href="/settings"
              style={{
                color: "var(--accent-text)",
                textDecoration: "underline",
                textUnderlineOffset: 2,
              }}
            >
              Configure goals in Settings
            </Link>{" "}
            to track progress here.
          </p>
        )}
      </section>

      {/* Today's logged meals */}
      <section>
        <h2 className="db-section-label">Logged Today</h2>
        {sortedMeals.length === 0 ? (
          <p style={{ fontSize: "var(--t-body)", color: "var(--color-text-faint)" }}>
            Nothing logged yet today.
          </p>
        ) : (
          <div>
            {sortedMeals.map((m, i) => (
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
        )}
      </section>

      {/* Quick log form */}
      <section id={QUICK_LOG_ID}>
        <h2 className="db-section-label">Quick log</h2>
        <div className="flex" style={{ gap: "var(--space-2)", marginBottom: "var(--space-2)" }}>
          <select
            aria-label="Day"
            value={logDate ?? ""}
            onChange={(e) => onLogDateChange(e.target.value || null)}
            style={{ ...inputStyle, flex: 1, minWidth: 0 }}
          >
            <option value="">Today</option>
            {pastDays.map((d, i) => (
              <option key={d} value={d}>
                {i === 0 ? `Yesterday, ${fmtMealDate(d)}` : fmtMealDate(d)}
              </option>
            ))}
          </select>
          <select
            aria-label="Meal type"
            value={logMealType}
            onChange={(e) => setLogMealType(e.target.value as MealType)}
            style={{ ...inputStyle, width: "auto", minWidth: 110, flexShrink: 0 }}
          >
            {MEAL_TYPES.map((t) => (
              <option key={t} value={t}>
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex" style={{ gap: "var(--space-2)", marginBottom: "var(--space-2)" }}>
          <input
            type="text"
            value={logDesc}
            onChange={(e) => setLogDesc(e.target.value)}
            placeholder="What did you eat?"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) handleLog();
            }}
            style={{ ...inputStyle, flex: 1, minWidth: 0 }}
          />
          <button
            onClick={handleLog}
            disabled={logging || !logDesc.trim()}
            className="flex items-center justify-center transition-opacity active:opacity-70 disabled:opacity-40"
            style={{ ...ctaStyle, whiteSpace: "nowrap", flexShrink: 0 }}
          >
            {logging ? <Loader2 size={14} className="animate-spin" /> : "Log"}
          </button>
        </div>
        <InlineError message={logError} style={{ marginBottom: "var(--space-2)" }} />

        <div className="flex items-center flex-wrap" style={{ gap: "var(--space-4)" }}>
          <button
            onClick={() => setMacrosOpen((v) => !v)}
            className="flex items-center transition-opacity active:opacity-70"
            style={{
              gap: "var(--space-1)",
              fontSize: "var(--t-micro)",
              color: "var(--accent-text)",
              background: "none",
              border: "none",
              cursor: "pointer",
              padding: 0,
            }}
          >
            {macrosOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            Add macros
          </button>
          <button
            onClick={() => setIngredientsOpen((v) => !v)}
            className="flex items-center transition-opacity active:opacity-70"
            style={{
              gap: "var(--space-1)",
              fontSize: "var(--t-micro)",
              color: "var(--accent-text)",
              background: "none",
              border: "none",
              cursor: "pointer",
              padding: 0,
            }}
          >
            {ingredientsOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            Ingredients
          </button>
          <button
            type="button"
            onClick={handleReanalyze}
            disabled={(!logIngredients.trim() && !logDesc.trim()) || reanalyzing}
            className="flex items-center transition-opacity active:opacity-70 disabled:opacity-40"
            title={
              logIngredients.trim()
                ? "Estimate macros from ingredients"
                : "Estimate macros from dish name"
            }
            style={{
              gap: "var(--space-1)",
              fontSize: "var(--t-micro)",
              color: "var(--accent-text)",
              background: "none",
              border: "none",
              cursor: "pointer",
              padding: 0,
            }}
          >
            {reanalyzing ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
            Estimate macros
          </button>
          <button
            onClick={() => setLabelOpen((v) => !v)}
            className="flex items-center transition-opacity active:opacity-70"
            style={{
              gap: "var(--space-1)",
              fontSize: "var(--t-micro)",
              color: "var(--accent-text)",
              background: "none",
              border: "none",
              cursor: "pointer",
              padding: 0,
            }}
          >
            {labelOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            From a label
          </button>
        </div>

        {labelOpen && (
          <div
            style={{
              marginTop: "var(--space-3)",
              paddingTop: "var(--space-3)",
              borderTop: "1px solid var(--rule-soft)",
            }}
          >
            <LabelLog mealType={logMealType} date={logDate} onLogged={onLogged} />
          </div>
        )}

        {ingredientsOpen && (
          <div
            style={{
              marginTop: "var(--space-3)",
              paddingTop: "var(--space-3)",
              borderTop: "1px solid var(--rule-soft)",
            }}
          >
            <label
              style={{
                display: "block",
                fontSize: "var(--t-micro)",
                color: "var(--color-text-muted)",
                marginBottom: "var(--space-1)",
              }}
            >
              Ingredients or modifications (optional)
            </label>
            <textarea
              value={logIngredients}
              onChange={(e) => setLogIngredients(e.target.value)}
              placeholder='e.g. "added 4oz chicken" or full list: "6oz salmon, 1 cup rice, 1 tbsp oil"'
              rows={3}
              style={{
                ...inputStyle,
                fontSize: "var(--t-meta)",
                resize: "vertical",
                fontFamily: "inherit",
              }}
            />
          </div>
        )}

        {macrosOpen && (
          <div
            className="grid grid-cols-4"
            style={{
              gap: "var(--space-2)",
              marginTop: "var(--space-3)",
              paddingTop: "var(--space-3)",
              borderTop: "1px solid var(--rule-soft)",
            }}
          >
            {[
              { label: "Cal", value: logCal, setter: setLogCal, mode: "numeric" as const },
              {
                label: "P (g)",
                value: logProtein,
                setter: setLogProtein,
                mode: "decimal" as const,
              },
              { label: "C (g)", value: logCarbs, setter: setLogCarbs, mode: "decimal" as const },
              { label: "F (g)", value: logFat, setter: setLogFat, mode: "decimal" as const },
            ].map(({ label, value, setter, mode }) => (
              <div key={label}>
                <label
                  style={{
                    display: "block",
                    fontSize: "var(--t-micro)",
                    color: "var(--color-text-muted)",
                    marginBottom: "var(--space-1)",
                  }}
                >
                  {label}
                </label>
                <input
                  type="text"
                  inputMode={mode}
                  value={value}
                  onChange={(e) => setter(e.target.value)}
                  placeholder="0"
                  style={{ ...inputStyle, padding: "var(--space-2)", fontSize: "var(--t-meta)" }}
                />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
