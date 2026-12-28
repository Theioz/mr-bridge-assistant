"use client";

import { ChartFrame, EmptyChart, TrendLine } from "@/components/charts/primitives";
import { formatDate } from "@/lib/chart-utils";
import { todayString } from "@/lib/timezone";
import type { MacroGoals } from "@/lib/nutrition/daily-macros";
import type { WindowKey } from "@/lib/window";
import { WindowSelector } from "@/components/ui/window-selector";
import type { DailyMacroTotals } from "./meals-shared";

// ─── Trends Tab ───────────────────────────────────────────────────────────────

export function TrendsTab({
  macroTrends,
  macroGoals,
  windowKey,
}: {
  macroTrends: DailyMacroTotals[];
  macroGoals: MacroGoals;
  windowKey: WindowKey;
}) {
  const today = todayString();

  const labels = macroTrends.map((d) => formatDate(d.date));
  const todayIdx =
    macroTrends[macroTrends.length - 1]?.date === today ? macroTrends.length - 1 : -1;
  const endRight = todayIdx >= 0 ? "Today" : (labels[labels.length - 1] ?? "");
  const latest = macroTrends[macroTrends.length - 1] ?? null;
  const windowLabel = windowKey.toUpperCase();

  const calRef =
    macroGoals.calories != null
      ? [{ y: macroGoals.calories, label: `Goal ${macroGoals.calories}`, dashed: true }]
      : [];
  const proteinRef =
    macroGoals.protein != null
      ? [{ y: macroGoals.protein, label: `Goal ${macroGoals.protein}g`, dashed: true }]
      : [];
  const carbsRef =
    macroGoals.carbs != null
      ? [{ y: macroGoals.carbs, label: `Goal ${macroGoals.carbs}g`, dashed: true }]
      : [];
  const fatRef =
    macroGoals.fat != null
      ? [{ y: macroGoals.fat, label: `Goal ${macroGoals.fat}g`, dashed: true }]
      : [];
  const fiberRef =
    macroGoals.fiber != null
      ? [{ y: macroGoals.fiber, label: `Goal ${macroGoals.fiber}g`, dashed: true }]
      : [];

  return (
    <div className="flex flex-col" style={{ gap: "var(--space-6)" }}>
      <div
        className="flex items-center justify-between flex-wrap"
        style={{ gap: "var(--space-3)" }}
      >
        <h2 className="db-section-label">Macro trends</h2>
        <WindowSelector current={windowKey} />
      </div>

      {macroTrends.length === 0 ? (
        <EmptyChart />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: "var(--space-7)" }}>
          <ChartFrame
            label={`Calories · ${windowLabel}`}
            value={latest ? `${latest.calories} kcal` : "—"}
          >
            <TrendLine
              labels={labels}
              values={macroTrends.map((d) => d.calories)}
              todayIndex={todayIdx}
              refLines={calRef}
              formatValue={(v) => `${Math.round(v)} kcal`}
              ariaLabel={`Calorie intake ${windowLabel}`}
              endpointRight={endRight}
              fill
            />
          </ChartFrame>

          <ChartFrame
            label={`Protein · ${windowLabel}`}
            value={latest ? `${latest.protein}g` : "—"}
          >
            <TrendLine
              labels={labels}
              values={macroTrends.map((d) => d.protein)}
              todayIndex={todayIdx}
              refLines={proteinRef}
              formatValue={(v) => `${Math.round(v)}g`}
              ariaLabel={`Protein intake ${windowLabel}`}
              endpointRight={endRight}
            />
          </ChartFrame>

          <ChartFrame label={`Carbs · ${windowLabel}`} value={latest ? `${latest.carbs}g` : "—"}>
            <TrendLine
              labels={labels}
              values={macroTrends.map((d) => d.carbs)}
              todayIndex={todayIdx}
              refLines={carbsRef}
              formatValue={(v) => `${Math.round(v)}g`}
              ariaLabel={`Carbs intake ${windowLabel}`}
              endpointRight={endRight}
            />
          </ChartFrame>

          <ChartFrame label={`Fat · ${windowLabel}`} value={latest ? `${latest.fat}g` : "—"}>
            <TrendLine
              labels={labels}
              values={macroTrends.map((d) => d.fat)}
              todayIndex={todayIdx}
              refLines={fatRef}
              formatValue={(v) => `${Math.round(v)}g`}
              ariaLabel={`Fat intake ${windowLabel}`}
              endpointRight={endRight}
            />
          </ChartFrame>

          <ChartFrame
            label={`Fiber · ${windowLabel}`}
            value={latest?.fiber != null ? `${latest.fiber}g` : "—"}
          >
            <TrendLine
              labels={labels}
              values={macroTrends.map((d) => d.fiber)}
              todayIndex={todayIdx}
              refLines={fiberRef}
              formatValue={(v) => `${v.toFixed(1)}g`}
              ariaLabel={`Fiber intake ${windowLabel}`}
              endpointRight={endRight}
            />
          </ChartFrame>

          <ChartFrame
            label={`Sugar · ${windowLabel}`}
            value={latest?.sugar != null ? `${latest.sugar}g` : "—"}
          >
            <TrendLine
              labels={labels}
              values={macroTrends.map((d) => d.sugar)}
              todayIndex={todayIdx}
              refLines={[]}
              formatValue={(v) => `${v.toFixed(1)}g`}
              ariaLabel={`Sugar intake ${windowLabel}`}
              endpointRight={endRight}
            />
          </ChartFrame>
        </div>
      )}
    </div>
  );
}
