/**
 * The day a meal is being logged to. Omitted means today. A future day is refused: a log records
 * what was eaten. Dates are YYYY-MM-DD strings, which sort in calendar order.
 */
export function parseLogDate(
  value: unknown,
  today: string,
): { ok: true; date: string } | { ok: false; error: string } {
  if (value === undefined || value === null) return { ok: true, date: today };
  const parsed =
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(`${value}T00:00:00Z`)
      : null;
  // The round trip rejects days that do not exist, such as 2026-02-30.
  if (!parsed || isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    return { ok: false, error: "date must be a real day as YYYY-MM-DD" };
  }
  if ((value as string) > today) return { ok: false, error: "date cannot be in the future" };
  return { ok: true, date: value as string };
}
