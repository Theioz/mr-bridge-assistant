/**
 * What has been ticked off the grocery list, kept in the browser that ticked it: it is a shopping
 * aid, not stock. What was bought enters the kitchen on the Inventory page. A tick lasts the day,
 * so next week's rice does not arrive already ticked.
 */
export const TICKS_KEY = "bridge:grocery-ticks";

export function parseTicks(raw: string | null, today: string): Set<string> {
  try {
    const saved = JSON.parse(raw ?? "") as { date?: unknown; items?: unknown };
    if (saved?.date !== today || !Array.isArray(saved.items)) return new Set();
    return new Set(saved.items.filter((i): i is string => typeof i === "string"));
  } catch {
    return new Set();
  }
}

export function serializeTicks(ticks: Set<string>, today: string): string {
  return JSON.stringify({ date: today, items: [...ticks] });
}
