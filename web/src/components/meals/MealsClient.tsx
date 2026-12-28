"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useUndoToast } from "@/components/ui/undo-toast";
import { sendDelete } from "@/lib/mutate";
import type { WindowKey } from "@/lib/window";
import { useTabParam } from "@/lib/use-tab-param";
import { sumMacroTotals, type MacroGoals, type MacroTotals } from "@/lib/nutrition/daily-macros";
import {
  ctaStyle,
  ghostStyle,
  type DailyMacroTotals,
  type MealRow,
  type PlanSlot,
  type RecipeRow,
} from "./meals-shared";
import { QUICK_LOG_ID, TodayTab } from "./TodayTab";
import { RecipesTab } from "./RecipesTab";
import { IdeasTab } from "./IdeasTab";
import { TrendsTab } from "./TrendsTab";
import { PastMeals } from "./PastMeals";
import { TabList } from "@/components/ui/tab-list";

const FoodPhotoAnalyzer = dynamic(() => import("@/app/(protected)/meals/FoodPhotoAnalyzer"), {
  ssr: false,
});

// The row types live in meals-shared.ts since the split (#777); re-exported so the page keeps
// importing them from here.
export type { MealRow, RecipeRow, DailyMacroTotals };

// Moved to lib/nutrition/daily-macros.ts so the dashboard shares them; re-exported for the page.
export type { MacroGoals, MacroTotals };

interface Props {
  /**
   * Server-rendered content for the top of the Today tab — the kitchen and the week plan.
   * It lives inside the tab panel, under the tab bar, so the tabs are the first thing on the
   * page rather than sitting below a week of "Nothing planned" rows (#761).
   */
  todayLead?: React.ReactNode;
  todayMeals: MealRow[];
  pastMeals: MealRow[];
  pastDays: string[];
  recipes: RecipeRow[];
  /** Names of the food in the kitchen, soonest to expire first. */
  onHand: string[];
  /** The days a recipe can be planned for, today first, and what they already hold. */
  planDays: string[];
  planSlots: PlanSlot[];
  macroGoals: MacroGoals;
  macroTotals: MacroTotals;
  macroTrends: DailyMacroTotals[];
  /** The window Trends covers, shared with the other pages. */
  windowKey: WindowKey;
  /** How many days before today are listed, and how many the next step back lists. */
  historyDays: number;
  earlierHistoryDays: number | null;
}

// ─── Constants ────────────────────────────────────────────────────────────────

type Tab = "today" | "recipes" | "scanner" | "ideas" | "trends";

const TABS: { id: Tab; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "recipes", label: "Recipes" },
  { id: "scanner", label: "Scanner" },
  { id: "ideas", label: "Ideas" },
  { id: "trends", label: "Trends" },
];

// ─── Root component ───────────────────────────────────────────────────────────

export default function MealsClient({
  todayLead,
  todayMeals,
  pastMeals,
  pastDays,
  recipes,
  onHand,
  planDays,
  planSlots,
  macroGoals,
  macroTotals,
  macroTrends,
  windowKey,
  historyDays,
  earlierHistoryDays,
}: Props) {
  const { deferDelete, hidden } = useUndoToast();
  const [tab, setTab] = useTabParam(TABS);
  const [unsavedScanCount, setUnsavedScanCount] = useState(0);
  const [pendingTab, setPendingTab] = useState<Tab | null>(null);
  const [logDate, setLogDate] = useState<string | null>(null);
  const [openRequest, setOpenRequest] = useState(0);
  const openedRequest = useRef(0);
  const [relog, setRelog] = useState<{ meal: MealRow; key: number } | null>(null);

  // Meals inside their undo window are left out of every list and of the totals.
  const visibleTodayMeals = useMemo(
    () => todayMeals.filter((m) => !hidden.has(m.id)),
    [todayMeals, hidden],
  );
  const visiblePastMeals = useMemo(
    () => pastMeals.filter((m) => !hidden.has(m.id)),
    [pastMeals, hidden],
  );
  const displayedMacroTotals = useMemo<MacroTotals>(
    () =>
      visibleTodayMeals.length === todayMeals.length
        ? macroTotals
        : sumMacroTotals(visibleTodayMeals),
    [todayMeals, macroTotals, visibleTodayMeals],
  );

  function handleDelete(id: string) {
    const failure = "Couldn't delete that meal, so it is back in the list";
    deferDelete({
      id,
      message: "Meal deleted",
      failure,
      commit: () => sendDelete("/api/meals/log", failure, { id }),
    });
  }

  function handleTabClick(id: Tab) {
    if (id !== "scanner" && tab === "scanner" && unsavedScanCount > 0) {
      setPendingTab(id);
      return;
    }
    // The Today tab unmounts here; without this its old "log again" values would come back with it.
    if (id !== "today") setRelog(null);
    setTab(id);
  }

  // Runs once the Today tab is on screen, however long the switch takes.
  useEffect(() => {
    if (openRequest === openedRequest.current || tab !== "today") return;
    openedRequest.current = openRequest;
    const form = document.getElementById(QUICK_LOG_ID);
    form?.scrollIntoView({ behavior: "smooth", block: "center" });
    form?.querySelector<HTMLInputElement>('input[type="text"]')?.focus({ preventScroll: true });
  }, [openRequest, tab]);

  /** Bring quick-log into view, unless leaving the scanner needs confirming first. */
  function openQuickLog() {
    handleTabClick("today");
    setOpenRequest((n) => n + 1);
  }

  function handleAddToDay(date: string) {
    setLogDate(date);
    openQuickLog();
  }

  /** Back to today, so the next meal does not land on the old day unnoticed. */
  function handleLogged() {
    setLogDate(null);
    setRelog(null);
  }

  function handleRelog(meal: MealRow) {
    setLogDate(null);
    setRelog((prev) => ({ meal, key: (prev?.key ?? 0) + 1 }));
    openQuickLog();
  }

  function confirmLeave() {
    setUnsavedScanCount(0);
    if (pendingTab) {
      setTab(pendingTab);
      setPendingTab(null);
    }
  }

  function cancelLeave() {
    openedRequest.current = openRequest;
    setPendingTab(null);
  }

  return (
    <div className="flex flex-col" style={{ gap: "var(--space-6)" }}>
      {/* Tab bar — pill style */}
      <TabList
        label="Meals view"
        tabs={TABS.map(({ id, label }) => ({ key: id, label }))}
        value={tab}
        onChange={handleTabClick}
        className="flex items-center"
        style={{
          gap: 2,
          padding: 2,
          borderRadius: "var(--r-2)",
          border: "1px solid var(--rule)",
          background: "transparent",
        }}
        tabClassName="flex-1"
        tabStyle={(active) => ({
          padding: "var(--space-2) var(--space-3)",
          borderRadius: "var(--r-1)",
          fontSize: "var(--t-micro)",
          fontWeight: 500,
          background: active ? "var(--accent)" : "transparent",
          color: active ? "var(--color-text-on-cta)" : "var(--color-text-muted)",
          border: "none",
          cursor: "pointer",
          transition:
            "background-color var(--motion-fast) var(--ease-out-quart), color var(--motion-fast) var(--ease-out-quart)",
        })}
      />

      {/* Navigation guard banner */}
      {pendingTab && unsavedScanCount > 0 && (
        <div
          className="flex items-center"
          style={{
            gap: "var(--space-3)",
            padding: "var(--space-3) var(--space-4)",
            borderRadius: "var(--r-2)",
            background: "var(--warning-subtle)",
            border: "1px solid var(--color-warning)",
            fontSize: "var(--t-meta)",
            color: "var(--color-text)",
          }}
        >
          <span style={{ flex: 1 }}>
            You have {unsavedScanCount} unsaved scan{unsavedScanCount !== 1 ? "s" : ""}.
          </span>
          <button
            onClick={cancelLeave}
            className="transition-opacity active:opacity-70"
            style={{
              ...ctaStyle,
              fontSize: "var(--t-micro)",
              padding: "var(--space-1) var(--space-3)",
              whiteSpace: "nowrap",
            }}
          >
            Keep scanning
          </button>
          <button
            onClick={confirmLeave}
            className="transition-opacity active:opacity-70"
            style={{
              ...ghostStyle,
              fontSize: "var(--t-micro)",
              padding: "var(--space-1) var(--space-3)",
              whiteSpace: "nowrap",
            }}
          >
            Discard and leave
          </button>
        </div>
      )}

      {/* Tab panels */}
      {tab === "today" && todayLead && <div>{todayLead}</div>}
      {tab === "today" && (
        <TodayTab
          key={relog?.key ?? 0}
          relog={relog?.meal ?? null}
          onRelog={handleRelog}
          pastDays={pastDays}
          logDate={logDate}
          onLogDateChange={setLogDate}
          onLogged={handleLogged}
          todayMeals={visibleTodayMeals}
          macroGoals={macroGoals}
          macroTotals={displayedMacroTotals}
          onDelete={handleDelete}
        />
      )}
      {tab === "recipes" && (
        <RecipesTab recipes={recipes} planDays={planDays} planSlots={planSlots} />
      )}
      {tab === "scanner" && (
        <FoodPhotoAnalyzer onUnsavedItems={(count) => setUnsavedScanCount(count)} />
      )}
      {tab === "ideas" && (
        <IdeasTab macroTotals={displayedMacroTotals} macroGoals={macroGoals} onHand={onHand} />
      )}
      {tab === "trends" && (
        <TrendsTab macroTrends={macroTrends} macroGoals={macroGoals} windowKey={windowKey} />
      )}

      {/* Past meals — always visible below the tabs */}
      {(visiblePastMeals.length > 0 || earlierHistoryDays !== null) && (
        <PastMeals
          pastMeals={visiblePastMeals}
          onDelete={handleDelete}
          onRelog={handleRelog}
          onAddToDay={handleAddToDay}
          addableDays={pastDays}
          days={historyDays}
          earlierDays={earlierHistoryDays}
        />
      )}
    </div>
  );
}
