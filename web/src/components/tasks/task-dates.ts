import { todayString } from "@/lib/timezone";

export function relativeDue(dateStr: string): { label: string; urgent: boolean } {
  const today = todayString();
  const diff = Math.round(
    (new Date(dateStr + "T00:00:00").getTime() - new Date(today + "T00:00:00").getTime()) /
      86_400_000,
  );
  if (diff < 0) return { label: `${Math.abs(diff)}d overdue`, urgent: true };
  if (diff === 0) return { label: "Today", urgent: true };
  if (diff === 1) return { label: "Tomorrow", urgent: false };
  if (diff <= 7) return { label: `${diff}d`, urgent: false };
  return { label: dateStr.slice(5).replace("-", "/"), urgent: false };
}

/** Local YYYY-MM-DD / HH:MM parts of an ISO instant, for the date/time inputs. */
export function localParts(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

/** All-day date label ("Aug 20") from the noon-UTC marker, without a tz shift. */
export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** Timed label, e.g. "Aug 20, 2:00 PM". */
export function formatScheduled(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}
