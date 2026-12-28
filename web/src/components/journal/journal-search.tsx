"use client";

import { useEffect, useState } from "react";
import { InlineError } from "@/components/ui/inline-error";
import type { JournalEntry } from "@/lib/types";
import JournalHistory from "./journal-history";

/** A search box over the history. `children` is the normal list, shown while the box is empty. */
export default function JournalSearch({
  searchAction,
  today,
  onEdit,
  children,
}: {
  searchAction: (query: string) => Promise<{ entries: JournalEntry[] }>;
  today: string;
  onEdit: (entry: JournalEntry) => void;
  children: React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  // The query each answer belongs to, so a slow answer never shows under a newer query.
  const [result, setResult] = useState<{ query: string; entries?: JournalEntry[] } | null>(null);
  const wanted = query.trim();

  useEffect(() => {
    if (!wanted) return;
    let stale = false;
    const timer = setTimeout(() => {
      searchAction(wanted).then(
        ({ entries }) => !stale && setResult({ query: wanted, entries }),
        () => !stale && setResult({ query: wanted }),
      );
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [wanted, searchAction]);

  const current = result?.query === wanted ? result : null;
  const count = current?.entries?.length ?? 0;

  return (
    <div>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search all entries"
        aria-label="Search all journal entries"
        className="input-focus-ring print:hidden"
        style={{
          width: "100%",
          minHeight: 44,
          padding: "0 var(--space-3)",
          marginBottom: "var(--space-4)",
          fontSize: "var(--t-body)", // Under 16px, a phone zooms in when the field is tapped.
          color: "var(--color-text)",
          background: "transparent",
          border: "1px solid var(--rule)",
          borderRadius: "var(--r-1)",
        }}
      />
      {!wanted ? (
        children
      ) : !current ? (
        <p style={noteStyle}>Searching…</p>
      ) : !current.entries ? (
        <InlineError message="Couldn't search the journal — try again." />
      ) : (
        <>
          <p role="status" style={noteStyle}>
            {count === 0
              ? `No entries mention "${wanted}".`
              : `${count === 100 ? "The latest 100" : count} ${count === 1 ? "entry" : "entries"}`}
          </p>
          {count > 0 && (
            <JournalHistory
              entries={current.entries}
              today={today}
              onEdit={onEdit}
              query={wanted}
            />
          )}
        </>
      )}
    </div>
  );
}

const noteStyle: React.CSSProperties = {
  fontSize: "var(--t-meta)",
  color: "var(--color-text-muted)",
  marginBottom: "var(--space-2)",
};
