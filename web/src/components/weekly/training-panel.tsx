import type { WorkoutSession } from "@/lib/types";
import { fmtDate, fmtDuration } from "./format";
import { Panel, PanelEmpty, PanelSubhead, tdBase, tdFaint, tdMuted, thStyle } from "./panel";

export function TrainingPanel({
  sessions,
}: {
  sessions: Pick<WorkoutSession, "date" | "activity" | "duration_mins" | "calories">[];
}) {
  const workouts = sessions.filter((w) => !/walk/i.test(w.activity));
  const walks = sessions.filter((w) => /walk/i.test(w.activity));
  const totalDuration = workouts.reduce((s, w) => s + (w.duration_mins ?? 0), 0);
  const totalCalories = workouts.reduce((s, w) => s + (w.calories ?? 0), 0);
  const walkDuration = walks.reduce((s, w) => s + (w.duration_mins ?? 0), 0);

  const trainingMeta =
    sessions.length === 0
      ? " · none logged"
      : ` · ${workouts.length} session${workouts.length === 1 ? "" : "s"}${
          totalDuration > 0 ? ` · ${fmtDuration(totalDuration)}` : ""
        }${totalCalories > 0 ? ` · ${Math.round(totalCalories).toLocaleString()} kcal` : ""}`;

  return (
    <Panel title="Training" meta={trainingMeta}>
      {sessions.length === 0 ? (
        <PanelEmpty>No sessions logged this week.</PanelEmpty>
      ) : (
        <div className="flex flex-col" style={{ gap: "var(--space-5)" }}>
          {workouts.length > 0 && (
            <table className="w-full" style={{ borderCollapse: "collapse", tableLayout: "auto" }}>
              <thead>
                <tr>
                  <th style={{ ...thStyle, width: "5.5rem" }}>Date</th>
                  <th style={thStyle}>Activity</th>
                  <th style={{ ...thStyle, textAlign: "right", width: "3.5rem" }}>Dur</th>
                  <th style={{ ...thStyle, textAlign: "right", width: "4.5rem" }}>Cal</th>
                </tr>
              </thead>
              <tbody>
                {workouts.map((w, i) => (
                  <tr key={i}>
                    <td className="tnum" style={tdMuted}>
                      {fmtDate(w.date)}
                    </td>
                    <td
                      style={{
                        ...tdBase,
                        textTransform: "capitalize",
                        wordBreak: "break-word",
                      }}
                    >
                      {w.activity}
                    </td>
                    <td className="tnum" style={{ ...tdMuted, textAlign: "right" }}>
                      {w.duration_mins != null ? `${w.duration_mins}m` : "—"}
                    </td>
                    <td className="tnum" style={{ ...tdMuted, textAlign: "right" }}>
                      {w.calories != null ? Math.round(w.calories).toLocaleString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {walks.length > 0 && (
            <div>
              <PanelSubhead>
                Walks · {walks.length}
                {walkDuration > 0 ? ` · ${fmtDuration(walkDuration)}` : ""}
              </PanelSubhead>
              <table className="w-full" style={{ borderCollapse: "collapse", tableLayout: "auto" }}>
                <tbody>
                  {walks.map((w, i) => (
                    <tr key={i}>
                      <td className="tnum" style={{ ...tdFaint, width: "5.5rem" }}>
                        {fmtDate(w.date)}
                      </td>
                      <td
                        style={{
                          ...tdMuted,
                          textTransform: "capitalize",
                          wordBreak: "break-word",
                        }}
                      >
                        {w.activity}
                      </td>
                      <td
                        className="tnum"
                        style={{ ...tdFaint, textAlign: "right", width: "3.5rem" }}
                      >
                        {w.duration_mins != null ? `${w.duration_mins}m` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
