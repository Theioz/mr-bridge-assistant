import { fmtDate } from "./format";
import { Panel, PanelEmpty, PanelSubhead } from "./panel";

export function TasksPanel({
  completed,
  active,
  today,
}: {
  completed: { id: string; title: string }[];
  active: { id: string; title: string; due_date: string | null }[];
  today: string;
}) {
  const overdueCount = active.filter((t) => t.due_date != null && t.due_date < today).length;

  return (
    <Panel
      title="Tasks"
      meta={` · ${completed.length} done · ${active.length} active${
        overdueCount > 0 ? ` · ${overdueCount} overdue` : ""
      }`}
    >
      {completed.length === 0 && active.length === 0 ? (
        <PanelEmpty>Inbox clear.</PanelEmpty>
      ) : (
        <div className="flex flex-col" style={{ gap: "var(--space-5)" }}>
          {completed.length > 0 && (
            <div>
              <PanelSubhead>Closed this week</PanelSubhead>
              <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {completed.map((t) => (
                  <li
                    key={t.id}
                    className="flex items-baseline"
                    style={{
                      gap: "var(--space-3)",
                      padding: "var(--space-3) 0",
                      borderTop: "1px solid var(--rule-soft)",
                      fontSize: "var(--t-micro)",
                    }}
                  >
                    <span style={{ color: "var(--color-positive)", flexShrink: 0 }} aria-hidden>
                      ✓
                    </span>
                    <span className="flex-1 truncate" style={{ color: "var(--color-text-muted)" }}>
                      {t.title}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {active.length > 0 && (
            <div>
              <PanelSubhead>Still active</PanelSubhead>
              <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {active.map((t) => {
                  const overdue = t.due_date != null && t.due_date < today;
                  return (
                    <li
                      key={t.id}
                      className="flex items-baseline"
                      style={{
                        gap: "var(--space-3)",
                        padding: "var(--space-3) 0",
                        borderTop: "1px solid var(--rule-soft)",
                        fontSize: "var(--t-micro)",
                      }}
                    >
                      <span
                        aria-hidden
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: 999,
                          background: overdue ? "var(--accent)" : "var(--rule)",
                          flexShrink: 0,
                          marginTop: 6,
                        }}
                      />
                      <span
                        className="flex-1 truncate"
                        style={{
                          color: overdue ? "var(--color-text)" : "var(--color-text-muted)",
                        }}
                      >
                        {t.title}
                      </span>
                      {t.due_date && (
                        <span
                          className="tnum"
                          style={{
                            fontSize: "var(--t-micro)",
                            color: overdue ? "var(--accent-text)" : "var(--color-text-faint)",
                            whiteSpace: "nowrap",
                            flexShrink: 0,
                          }}
                        >
                          {fmtDate(t.due_date)}
                          {overdue ? " · overdue" : ""}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
