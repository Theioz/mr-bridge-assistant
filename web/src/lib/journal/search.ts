import type { JournalEntry } from "@/lib/types";

const words = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean);

function texts(entry: Pick<JournalEntry, "responses" | "free_write">): string[] {
  return [...Object.values(entry.responses ?? {}), entry.free_write].filter(
    (t): t is string => !!t,
  );
}

/** Entries that contain every word of the query, in any order and in any of their fields. */
export function searchEntries<T extends Pick<JournalEntry, "responses" | "free_write">>(
  entries: T[],
  query: string,
): T[] {
  const wanted = words(query);
  if (wanted.length === 0) return [];
  return entries.filter((entry) => {
    const text = texts(entry).join("\n").toLowerCase();
    return wanted.every((w) => text.includes(w));
  });
}

/** The part of an entry around the first matching word, to show why it was found. */
export function matchSnippet(
  entry: Pick<JournalEntry, "responses" | "free_write">,
  query: string,
  before = 40,
  length = 160,
): string {
  for (const word of words(query)) {
    for (const text of texts(entry)) {
      const at = text.toLowerCase().indexOf(word);
      if (at < 0) continue;
      const from = at <= before ? 0 : text.lastIndexOf(" ", at - before) + 1;
      const part = text.slice(from, from + length).trim();
      return `${from > 0 ? "… " : ""}${part}${from + length < text.length ? " …" : ""}`;
    }
  }
  return "";
}
