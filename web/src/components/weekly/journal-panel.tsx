import { Panel } from "./panel";

export function JournalPanel({ entries }: { entries: number }) {
  const missed = Math.max(0, 7 - entries);

  return (
    <Panel
      title="Journal"
      meta={` · ${entries} entr${entries === 1 ? "y" : "ies"}${
        missed > 0 ? ` · ${missed} missed` : ""
      }`}
    >
      <div className="flex items-baseline" style={{ gap: "var(--space-4)" }}>
        <span
          className="tnum font-heading"
          style={{
            fontSize: "var(--t-display)",
            lineHeight: 1,
            fontWeight: 600,
            color: entries > 0 ? "var(--color-text)" : "var(--color-text-faint)",
            letterSpacing: "-0.02em",
          }}
        >
          {entries}
        </span>
        <div className="flex flex-col" style={{ gap: "var(--space-1)" }}>
          <p
            style={{
              fontSize: "var(--t-micro)",
              color: "var(--color-text-muted)",
            }}
          >
            {entries === 7
              ? "Full week of entries."
              : entries >= 5
                ? "Strong consistency."
                : entries >= 3
                  ? "Halfway there."
                  : entries > 0
                    ? "Room to build."
                    : "Nothing logged."}
          </p>
          <p
            className="tnum"
            style={{
              fontSize: "var(--t-micro)",
              color: "var(--color-text-faint)",
            }}
          >
            {missed} day{missed !== 1 ? "s" : ""} without a note
          </p>
        </div>
      </div>
    </Panel>
  );
}
