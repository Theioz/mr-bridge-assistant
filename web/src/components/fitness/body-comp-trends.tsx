"use client";

import Link from "next/link";
import type { FitnessLog } from "@/lib/types";
import type { WaistReading } from "./waist-log";
import type { WindowKey } from "@/lib/window";
import { formatDate } from "@/lib/chart-utils";
import { todayString } from "@/lib/timezone";
import { ChartFrame, TrendLine } from "@/components/charts/primitives";

interface Props {
  data: FitnessLog[];
  waist: WaistReading[];
  windowKey: WindowKey;
  weightGoal: number | null;
  bodyFatGoal: number | null;
  waistGoal: number | null;
}

interface Point {
  date: string;
  value: number;
}

export function BodyCompTrends({
  data,
  waist,
  windowKey,
  weightGoal,
  bodyFatGoal,
  waistGoal,
}: Props) {
  const windowLabel = windowKey.toUpperCase();
  const points = (value: (d: FitnessLog) => number | null): Point[] =>
    data.flatMap((d) => {
      const v = value(d);
      return v == null ? [] : [{ date: d.date, value: v }];
    });

  return (
    <section className="flex flex-col" style={{ gap: "var(--space-6)", minWidth: 0 }}>
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <h2
          style={{
            margin: 0,
            fontFamily: "var(--font-display), system-ui, sans-serif",
            fontSize: "var(--t-h2)",
            fontWeight: 600,
            color: "var(--color-text)",
            letterSpacing: "-0.01em",
          }}
        >
          Body composition
        </h2>
        <span
          style={{
            fontFamily: "var(--font-display), system-ui, sans-serif",
            fontSize: "var(--t-micro)",
            letterSpacing: "0.04em",
            color: "var(--color-text-faint)",
            textTransform: "uppercase",
          }}
        >
          {windowLabel}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3" style={{ gap: "var(--space-7)" }}>
        <GoalTrend
          name="Weight"
          points={points((d) => d.weight_lb)}
          goal={weightGoal}
          unit=" lb"
          windowLabel={windowLabel}
        />
        <GoalTrend
          name="Body fat"
          points={points((d) => d.body_fat_pct)}
          goal={bodyFatGoal}
          unit="%"
          windowLabel={windowLabel}
        />
        <GoalTrend
          name="Waist"
          points={waist.map((w) => ({ date: w.date, value: w.waist_in }))}
          goal={waistGoal}
          unit=" in"
          windowLabel={windowLabel}
        />
      </div>
    </section>
  );
}

/** One measure over the window, with its goal as a dashed line. */
function GoalTrend({
  name,
  points,
  goal: rawGoal,
  unit,
  windowLabel,
}: {
  name: string;
  points: Point[];
  goal: number | null;
  unit: string;
  windowLabel: string;
}) {
  const goal = rawGoal != null && rawGoal > 0 ? rawGoal : null;
  const labels = points.map((p) => formatDate(p.date));
  const latest = points[points.length - 1] ?? null;
  const isToday = latest?.date === todayString();

  let summary = "—";
  if (latest) {
    summary = `${latest.value.toFixed(1)}${unit}`;
    if (goal != null) {
      const diff = latest.value - goal;
      summary +=
        Math.abs(diff) < 0.05
          ? " · at goal"
          : ` · ${diff > 0 ? "+" : ""}${diff.toFixed(1)} vs goal`;
    }
  }

  return (
    <ChartFrame
      label={`${name} · ${windowLabel}`}
      value={summary}
      note={goal == null ? <LinkToSettings /> : undefined}
    >
      {points.length === 0 ? (
        <EmptyRow />
      ) : (
        <TrendLine
          labels={labels}
          values={points.map((p) => p.value)}
          todayIndex={isToday ? points.length - 1 : -1}
          refLines={goal != null ? [{ y: goal, label: `Goal ${goal}${unit}`, dashed: true }] : []}
          formatValue={(v) => `${v.toFixed(1)}${unit}`}
          ariaLabel={`${name} ${windowLabel}`}
          endpointRight={isToday ? "Today" : labels[labels.length - 1]}
        />
      )}
    </ChartFrame>
  );
}

function EmptyRow() {
  return (
    <div
      className="flex items-center"
      style={{
        height: 120,
        fontSize: "var(--t-micro)",
        color: "var(--color-text-faint)",
        fontStyle: "italic",
      }}
    >
      No data for this period
    </div>
  );
}

function LinkToSettings() {
  return (
    <span>
      <Link
        href="/settings"
        style={{
          color: "var(--color-text-muted)",
          textDecoration: "none",
          borderBottom: "1px solid var(--rule)",
          paddingBottom: 1,
        }}
      >
        Set your goals in Settings
      </Link>{" "}
      to see goal tracking.
    </span>
  );
}
