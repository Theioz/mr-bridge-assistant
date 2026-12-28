import type { FitnessLog } from "@/lib/types";
import { deltaClass, deltaText, fmtDate, fmtNum } from "./format";
import { Panel, PanelEmpty, tdBase, tdFaint, thStyle } from "./panel";

type Reading = Pick<FitnessLog, "date" | "weight_lb" | "body_fat_pct">;

export function BodyPanel({ latest, prior }: { latest: Reading | null; prior: Reading | null }) {
  const weightDiff =
    latest?.weight_lb != null && prior?.weight_lb != null
      ? latest.weight_lb - prior.weight_lb
      : null;
  const bodyFatDiff =
    latest?.body_fat_pct != null && prior?.body_fat_pct != null
      ? latest.body_fat_pct - prior.body_fat_pct
      : null;

  return (
    <Panel title="Body composition" meta={latest ? ` · ${fmtDate(latest.date)}` : " · no data"}>
      {latest == null ? (
        <PanelEmpty>No body composition data.</PanelEmpty>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full" style={{ borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={thStyle}>Metric</th>
                  <th style={{ ...thStyle, textAlign: "right" }}>Latest</th>
                  <th style={{ ...thStyle, textAlign: "right" }}>Prior</th>
                  <th style={{ ...thStyle, textAlign: "right" }}>Δ</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ ...tdBase, fontWeight: 500 }}>Weight</td>
                  <td className="tnum" style={{ ...tdBase, textAlign: "right" }}>
                    {fmtNum(latest.weight_lb, 1)}{" "}
                    <span style={{ color: "var(--color-text-faint)" }}>lb</span>
                  </td>
                  <td className="tnum" style={{ ...tdFaint, textAlign: "right" }}>
                    {prior?.weight_lb != null ? `${fmtNum(prior.weight_lb, 1)} lb` : "—"}
                  </td>
                  <td
                    className={`tnum ${deltaClass(
                      latest.weight_lb ?? null,
                      prior?.weight_lb ?? null,
                      false,
                    )}`}
                    style={{ ...tdBase, textAlign: "right" }}
                  >
                    {deltaText(latest.weight_lb ?? null, prior?.weight_lb ?? null)}
                    {weightDiff != null ? " lb" : ""}
                  </td>
                </tr>
                <tr>
                  <td style={{ ...tdBase, fontWeight: 500 }}>Body fat</td>
                  <td className="tnum" style={{ ...tdBase, textAlign: "right" }}>
                    {fmtNum(latest.body_fat_pct, 1)}{" "}
                    <span style={{ color: "var(--color-text-faint)" }}>%</span>
                  </td>
                  <td className="tnum" style={{ ...tdFaint, textAlign: "right" }}>
                    {prior?.body_fat_pct != null ? `${fmtNum(prior.body_fat_pct, 1)}%` : "—"}
                  </td>
                  <td
                    className={`tnum ${deltaClass(
                      latest.body_fat_pct ?? null,
                      prior?.body_fat_pct ?? null,
                      false,
                    )}`}
                    style={{ ...tdBase, textAlign: "right" }}
                  >
                    {deltaText(latest.body_fat_pct ?? null, prior?.body_fat_pct ?? null)}
                    {bodyFatDiff != null ? "%" : ""}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          {prior && (
            <p
              className="tnum"
              style={{
                marginTop: "var(--space-3)",
                fontSize: "var(--t-micro)",
                color: "var(--color-text-faint)",
              }}
            >
              Prior measurement · {fmtDate(prior.date)}
            </p>
          )}
        </>
      )}
    </Panel>
  );
}
