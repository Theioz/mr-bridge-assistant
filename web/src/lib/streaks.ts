export interface StreakData {
  current: number;
  best: number;
}

export type HabitStreaks = Record<string, StreakData>;

/** A row of the habit_streaks view: runs of consecutive completed days, found in the database. */
export interface HabitStreakRow {
  habit_id: string;
  best: number;
  last_run: number;
  /** Last day of the latest run, YYYY-MM-DD. */
  last_date: string;
}

export const HABIT_STREAK_SELECT = "habit_id,best,last_run,last_date";

/** Convert YYYY-MM-DD to integer day number (days since Unix epoch at noon UTC, DST-safe) */
function dateToDayNum(dateStr: string): number {
  return Math.floor(new Date(dateStr + "T12:00:00Z").getTime() / 86400000);
}

/**
 * Current and best streak per habit. The latest run is current while it reaches today or
 * yesterday: a habit not yet done today keeps its streak until the day ends.
 */
export function habitStreaks(rows: HabitStreakRow[], today: string): HabitStreaks {
  const yesterday = dateToDayNum(today) - 1;
  return Object.fromEntries(
    rows.map((r) => [
      r.habit_id,
      { current: dateToDayNum(r.last_date) >= yesterday ? r.last_run : 0, best: r.best },
    ]),
  );
}
