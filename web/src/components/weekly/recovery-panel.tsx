import type { RecoveryMetrics } from "@/lib/types";
import { avg, fmtDate, fmtDayShort, fmtNum } from "./format";
import { Panel, PanelEmpty, tdBase, tdMuted, thStyle } from "./panel";

export function RecoveryPanel({
  rows,
  days,
  today,
}: {
  rows: Pick<RecoveryMetrics, "date" | "readiness" | "sleep_score" | "avg_hrv">[];
  days: string[];
  today: string;
}) {
  const avgReadiness = avg(rows.map((r) => r.readiness));
  const avgSleep = avg(rows.map((r) => r.sleep_score));
  const avgHrv = avg(rows.map((r) => r.avg_hrv));
  const byDate = new Map(rows.map((r) => [r.date, r]));

  const meta =
    rows.length === 0
      ? " · no data"
      : ` · ${rows.length} day${rows.length === 1 ? "" : "s"}${
          avgReadiness != null ? ` · readiness ${fmtNum(avgReadiness)}` : ""
        }${avgSleep != null ? ` · sleep ${fmtNum(avgSleep)}` : ""}${
          avgHrv != null ? ` · HRV ${fmtNum(avgHrv)}ms` : ""
        }`;

  return (
    <Panel title="Recovery" meta={meta}>
      {rows.length === 0 ? (
        <PanelEmpty>No recovery data for this week.</PanelEmpty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full" style={{ borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={thStyle}>Day</th>
                <th style={{ ...thStyle, textAlign: "right" }}>Readiness</th>
                <th style={{ ...thStyle, textAlign: "right" }}>Sleep</th>
                <th style={{ ...thStyle, textAlign: "right" }}>HRV</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => {
                const r = byDate.get(d);
                const isToday = d === today;
                return (
                  <tr key={d}>
                    <td
                      className="tnum"
                      style={{
                        ...tdMuted,
                        color: isToday ? "var(--color-text)" : "var(--color-text-muted)",
                        fontWeight: isToday ? 500 : 400,
                      }}
                    >
                      {fmtDayShort(d)} {fmtDate(d)}
                      {isToday && (
                        <span
                          className="tnum"
                          style={{
                            marginLeft: "var(--space-2)",
                            fontSize: "var(--t-tiny)",
                            letterSpacing: "0.08em",
                            textTransform: "uppercase",
                            color: "var(--accent-text)",
                          }}
                        >
                          Today
                        </span>
                      )}
                    </td>
                    <td
                      className="tnum"
                      style={{
                        ...tdBase,
                        textAlign: "right",
                        color:
                          r?.readiness != null ? "var(--color-text)" : "var(--color-text-faint)",
                      }}
                    >
                      {r?.readiness != null ? r.readiness : "—"}
                    </td>
                    <td
                      className="tnum"
                      style={{
                        ...tdBase,
                        textAlign: "right",
                        color:
                          r?.sleep_score != null ? "var(--color-text)" : "var(--color-text-faint)",
                      }}
                    >
                      {r?.sleep_score != null ? r.sleep_score : "—"}
                    </td>
                    <td
                      className="tnum"
                      style={{
                        ...tdBase,
                        textAlign: "right",
                        color: r?.avg_hrv != null ? "var(--color-text)" : "var(--color-text-faint)",
                      }}
                    >
                      {r?.avg_hrv != null ? Math.round(r.avg_hrv) : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
