export function fmtDate(dateStr: string): string {
  return new Date(dateStr + "T12:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function fmtDayShort(dateStr: string): string {
  return new Date(dateStr + "T12:00:00Z").toLocaleDateString("en-US", {
    weekday: "short",
  });
}

export function avg(nums: (number | null | undefined)[]): number | null {
  const valid = nums.filter((n): n is number => n != null);
  if (!valid.length) return null;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

export function fmtNum(n: number | null | undefined, decimals = 0): string {
  if (n == null) return "—";
  return decimals > 0 ? n.toFixed(decimals) : Math.round(n).toString();
}

export function deltaText(latest: number | null, prior: number | null, decimals = 1): string {
  if (latest == null || prior == null) return "—";
  const diff = latest - prior;
  const sign = diff > 0 ? "+" : "";
  return `${sign}${diff.toFixed(decimals)}`;
}

export function deltaClass(
  latest: number | null,
  prior: number | null,
  higherIsBetter: boolean,
): string {
  if (latest == null || prior == null) return "delta-flat";
  const diff = latest - prior;
  if (Math.abs(diff) < 0.0001) return "delta-flat";
  const positive = higherIsBetter ? diff > 0 : diff < 0;
  return positive ? "delta-good" : "delta-bad";
}

export function fmtDuration(mins: number): string {
  if (mins <= 0) return "—";
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}
