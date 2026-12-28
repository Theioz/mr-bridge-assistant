import { getHabitIcon } from "@/lib/habit-icons";
import { weeklyCompletion } from "@/lib/habits/weekly-completion";
import { habitStreaks, type HabitStreakRow } from "@/lib/streaks";
import type { HabitRegistry } from "@/lib/types";
import { fmtDate } from "./format";
import { Panel, PanelEmpty, tdBase, tdFaint, tdMuted, thStyle } from "./panel";

export function HabitsPanel({
  habits,
  logs,
  streakRows,
  days,
  today,
}: {
  habits: Pick<HabitRegistry, "id" | "name" | "emoji" | "category" | "icon_key">[];
  logs: { habit_id: string; date: string; completed: boolean }[];
  streakRows: HabitStreakRow[];
  days: string[];
  today: string;
}) {
  const streaks = habitStreaks(streakRows, today);
  // Shared with the /habits Weekly Completion ring — same window, same counting rule (#761).
  const week = weeklyCompletion(
    habits.map((h) => h.id),
    logs,
    days,
  );
  const completedDates = new Map(week.perHabit.map((h) => [h.habitId, h.dates]));
  const summaries = habits
    .map((habit) => ({
      habit,
      hits: completedDates.get(habit.id)?.size ?? 0,
      streak: streaks[habit.id]?.current ?? 0,
    }))
    .sort((a, b) => b.hits - a.hits || a.habit.name.localeCompare(b.habit.name));

  return (
    <Panel
      title="Habits"
      meta={
        habits.length === 0
          ? " · none active"
          : ` · ${week.completed}/${week.possible} · ${week.pct}%`
      }
    >
      {habits.length === 0 ? (
        <PanelEmpty>No active habits.</PanelEmpty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full" style={{ borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={thStyle}>Habit</th>
                <th style={{ ...thStyle, textAlign: "center" }}>Mon–Sun</th>
                <th style={{ ...thStyle, textAlign: "right" }}>Hits</th>
                <th style={{ ...thStyle, textAlign: "right" }}>Streak</th>
              </tr>
            </thead>
            <tbody>
              {summaries.map(({ habit, hits, streak }) => {
                const completed = completedDates.get(habit.id) ?? new Set<string>();
                const Icon = getHabitIcon(habit);
                return (
                  <tr key={habit.id}>
                    <td style={{ ...tdBase, fontWeight: 500 }}>
                      <span className="inline-flex items-center" style={{ gap: "var(--space-2)" }}>
                        <Icon
                          className="w-3.5 h-3.5"
                          style={{ color: "var(--color-text-faint)" }}
                          aria-hidden
                        />
                        <span className="truncate">{habit.name}</span>
                      </span>
                    </td>
                    <td style={{ ...tdBase, textAlign: "center" }}>
                      <span
                        className="inline-flex"
                        style={{ gap: 4 }}
                        aria-label={`${hits} of 7 days completed`}
                      >
                        {days.map((d) => {
                          const hit = completed.has(d);
                          const isToday = d === today;
                          return (
                            <span
                              key={d}
                              title={`${fmtDate(d)}: ${hit ? "done" : "missed"}`}
                              style={{
                                width: 14,
                                height: 14,
                                borderRadius: 3,
                                background: hit ? "var(--color-text)" : "var(--rule)",
                                opacity: hit ? 0.85 : 1,
                                outline: isToday ? "1.5px solid var(--accent)" : "none",
                                outlineOffset: isToday ? 2 : 0,
                                display: "inline-block",
                              }}
                            />
                          );
                        })}
                      </span>
                    </td>
                    <td
                      className="tnum"
                      style={{ ...tdMuted, textAlign: "right", whiteSpace: "nowrap" }}
                    >
                      {hits}/7
                    </td>
                    <td
                      className="tnum"
                      style={{ ...tdFaint, textAlign: "right", whiteSpace: "nowrap" }}
                    >
                      {streak > 0 ? `${streak}d` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
