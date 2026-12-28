/** Days before today that Meals lists under the tabs, and how many more each "earlier" step adds. */
export const HISTORY_DAYS = 6;
export const HISTORY_STEP = 14;
const HISTORY_MAX = 3650;

/** The `history` search param: how many days back to list. Anything else means the default. */
export function historyDays(param: string | string[] | undefined): number {
  const n = Number(param);
  return Number.isInteger(n) && n > HISTORY_DAYS && n <= HISTORY_MAX ? n : HISTORY_DAYS;
}

/** The next step back. Reaches the latest earlier meal even across a long gap in the log. */
export function nextHistoryDays(today: string, latestEarlier: string): number {
  const gap = Math.round((Date.parse(latestEarlier) - Date.parse(today)) / -86_400_000);
  return Math.min(HISTORY_MAX, gap + HISTORY_STEP - 1);
}

/** The API returns at most 1000 rows per request (supabase/config.toml). */
const PAGE_ROWS = 1000;

/**
 * Every row of a query, page by page. A year of meals passes the API's row limit, which truncates
 * without an error. `page` must sort by something unique, or rows can repeat between pages.
 */
export async function allRows<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE_ROWS - 1);
    if (error) throw new Error(`meal_log load failed: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_ROWS) return rows;
  }
}
