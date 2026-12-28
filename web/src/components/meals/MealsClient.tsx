"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { UndoToastProvider, useUndoToast } from "@/components/ui/undo-toast";
import { mutate } from "@/lib/mutate";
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

export default function MealsClient(props: Props) {
  return (
    <UndoToastProvider>
      <MealsClientInner {...props} />
    </UndoToastProvider>
  );
}

function MealsClientInner({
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
  const router = useRouter();
  const toast = useUndoToast();
  const [tab, setTab] = useTabParam(TABS);
  const [unsavedScanCount, setUnsavedScanCount] = useState(0);
  const [pendingTab, setPendingTab] = useState<Tab | null>(null);
  const [logDate, setLogDate] = useState<string | null>(null);
  const [relog, setRelog] = useState<{ meal: MealRow; key: number } | null>(null);

  // IDs of meals the user has tapped delete on but whose DELETE has not yet
  // been committed to the server (still inside the 5s undo window). Filtered
  // out of every rendered list and excluded from totals.
  const [pendingDeletes, setPendingDeletes] = useState<Set<string>>(() => new Set());
  const pendingTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const visibleTodayMeals = useMemo(
    () => todayMeals.filter((m) => !pendingDeletes.has(m.id)),
    [todayMeals, pendingDeletes],
  );
  const visiblePastMeals = useMemo(
    () => pastMeals.filter((m) => !pendingDeletes.has(m.id)),
    [pastMeals, pendingDeletes],
  );
  // SSR-computed `macroTotals` is the initial paint; once any row is pending
  // delete, recompute from the visible set so the UI updates immediately.
  const displayedMacroTotals = useMemo<MacroTotals>(
    () => (pendingDeletes.size === 0 ? macroTotals : sumMacroTotals(visibleTodayMeals)),
    [pendingDeletes.size, macroTotals, visibleTodayMeals],
  );

  const removeFromPending = useCallback((id: string) => {
    setPendingDeletes((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);

  const commitDelete = useCallback(
    async (id: string) => {
      const res = await mutate("/api/meals/log", {
        method: "DELETE",
        body: { id },
        failure: "Couldn't delete that meal, so it is back in the list",
      });
      // Either way the pending entry goes: on success router.refresh() drops the row from the
      // server data and displayedMacroTotals falls back to the SSR value; on failure the server
      // still has the row, so it reappears — and says why, or it looks like the tap was ignored.
      removeFromPending(id);
      if (res.ok) router.refresh();
      else toast.showError(res.error);
    },
    [router, removeFromPending, toast],
  );

  const handleDelete = useCallback(
    (id: string) => {
      setPendingDeletes((prev) => {
        if (prev.has(id)) return prev;
        const next = new Set(prev);
        next.add(id);
        return next;
      });

      const timer = setTimeout(() => {
        pendingTimers.current.delete(id);
        commitDelete(id);
      }, 5000);
      pendingTimers.current.set(id, timer);

      toast.show(
        "Meal deleted",
        () => {
          const t = pendingTimers.current.get(id);
          if (t) {
            clearTimeout(t);
            pendingTimers.current.delete(id);
          }
          removeFromPending(id);
        },
        5000,
      );
    },
    [toast, commitDelete, removeFromPending],
  );

  // On unmount (route change / tab close), flush any still-pending deletes so
  // the user doesn't have to babysit the toast for the delete to take effect.
  useEffect(() => {
    const timers = pendingTimers.current;
    return () => {
      for (const [id, timer] of timers) {
        clearTimeout(timer);
        // Fire-and-forget — the request leaves the browser even if the page
        // tears down before the response lands. Acceptable per #330.
        fetch("/api/meals/log", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }),
          keepalive: true,
        }).catch(() => {});
      }
      timers.clear();
    };
  }, []);

  function handleTabClick(id: Tab) {
    if (id !== "scanner" && tab === "scanner" && unsavedScanCount > 0) {
      setPendingTab(id);
      return;
    }
    // The Today tab unmounts here; without this its old "log again" values would come back with it.
    if (id !== "today") setRelog(null);
    setTab(id);
  }

  /** Bring quick-log into view, unless leaving the scanner needs confirming first. */
  function openQuickLog() {
    handleTabClick("today");
    setTimeout(() => {
      const form = document.getElementById(QUICK_LOG_ID);
      form?.scrollIntoView({ behavior: "smooth", block: "center" });
      form?.querySelector<HTMLInputElement>('input[type="text"]')?.focus({ preventScroll: true });
    }, 50);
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
    setPendingTab(null);
  }

  return (
    <div className="flex flex-col" style={{ gap: "var(--space-6)" }}>
      {/* Tab bar — pill style */}
      <div
        className="flex items-center"
        style={{
          gap: 2,
          padding: 2,
          borderRadius: "var(--r-2)",
          border: "1px solid var(--rule)",
          background: "transparent",
        }}
      >
        {TABS.map(({ id, label }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              onClick={() => handleTabClick(id)}
              className="flex-1"
              style={{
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
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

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
