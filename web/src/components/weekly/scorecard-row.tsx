import type { CSSProperties, ReactNode } from "react";
import type { WaistReading } from "@/components/fitness/waist-log";
import { profileMap } from "@/lib/profile-map";
import { computeScorecard, PROJECTION_WINDOW_DAYS, type Scorecard } from "@/lib/scorecard";
import { createClient } from "@/lib/supabase/server";
import { addDays } from "@/lib/timezone";
import { deltaText, fmtDate, fmtNum } from "./format";
import { Panel } from "./panel";

/**
 * The program's week in plain numbers (lib/scorecard.ts — the same definitions as the Sunday
 * push, scripts/_scorecard.py). Its own fetch so it streams alongside the grid; every window is
 * derived from `today`, a user-timezone date string.
 */
export async function ScorecardRow({ today }: { today: string }) {
  const supabase = await createClient();
  const start = addDays(today, -6);
  // 28 days covers the landing projection and, inside it, the prior-week weight mean.
  const fitnessStart = addDays(today, -(PROJECTION_WINDOW_DAYS - 1));

  const [profileRes, fitnessRes, sessionsRes, recoveryRes, mealsRes, plansRes, waistRes] =
    await Promise.all([
      supabase.from("profile").select("key,value"),
      supabase
        .from("fitness_log")
        .select("date,weight_lb")
        .not("weight_lb", "is", null)
        .gte("date", fitnessStart)
        .lte("date", today),
      // Programmed sessions only: walk pull-ups are logged as strength_sessions with no plan id
      // and would otherwise count as lifting days.
      supabase
        .from("strength_sessions")
        .select("performed_on")
        .not("workout_plan_id", "is", null)
        .gte("performed_on", start)
        .lte("performed_on", today),
      supabase.from("recovery_metrics").select("date,steps").gte("date", start).lte("date", today),
      supabase
        .from("meal_log")
        .select("date,calories,protein_g,standard_drinks,origin")
        .gte("date", start)
        .lte("date", today),
      supabase.from("meal_plans").select("date,is_cheat").gte("date", start).lte("date", today),
      // Measured now and then, so the latest reading rather than this week's.
      supabase
        .from("body_measurements")
        .select("date,waist_in")
        .not("waist_in", "is", null)
        .lte("date", today)
        .order("date", { ascending: false })
        .limit(1),
    ]);

  const profile = profileMap(profileRes.data);

  const card = computeScorecard({
    today,
    profile,
    fitness: fitnessRes.data ?? [],
    sessions: sessionsRes.data ?? [],
    recovery: recoveryRes.data ?? [],
    meals: mealsRes.data ?? [],
    plans: plansRes.data ?? [],
  });

  const goal = Number(profile.waist_goal_in);
  return (
    <ScorecardPanels
      card={card}
      waist={(waistRes.data?.[0] ?? null) as WaistReading | null}
      waistGoal={goal > 0 ? goal : null}
    />
  );
}

function fmtLimit(value: string, limit: number | null, prefix = "/"): ReactNode {
  return (
    <>
      {value}
      {limit != null && (
        <span style={{ color: "var(--color-text-faint)" }}>
          {" "}
          {prefix} {limit}
        </span>
      )}
    </>
  );
}

const scoreLabel: CSSProperties = {
  paddingTop: "var(--space-3)",
  paddingBottom: "var(--space-3)",
  borderTop: "1px solid var(--rule-soft)",
  fontSize: "var(--t-micro)",
  color: "var(--color-text-muted)",
  verticalAlign: "baseline",
};
const scoreValue: CSSProperties = {
  ...scoreLabel,
  color: "var(--color-text)",
  textAlign: "right",
  whiteSpace: "nowrap",
};

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <tr>
      <td style={scoreLabel}>{name}</td>
      <td className="tnum" style={scoreValue}>
        {children}
      </td>
    </tr>
  );
}

function ScorecardPanels({
  card,
  waist,
  waistGoal,
}: {
  card: Scorecard;
  waist: WaistReading | null;
  waistGoal: number | null;
}) {
  const breached = new Set(card.breaches);
  const over = (b: Scorecard["breaches"][number]): CSSProperties | undefined =>
    breached.has(b) ? { color: "var(--accent-text)" } : undefined;

  return (
    <div
      className="grid grid-cols-1 lg:grid-cols-2"
      style={{
        gap: "var(--space-7)",
        paddingBottom: "var(--space-7)",
        borderBottom: "1px solid var(--rule-soft)",
      }}
    >
      <Panel title="Scorecard" meta=" · last 7 days">
        <table className="w-full" style={{ borderCollapse: "collapse" }}>
          <tbody>
            <Row name="Weight, 7-day mean">
              {card.weight7 != null ? `${fmtNum(card.weight7, 1)} lb` : "—"}
              {card.delta != null && (
                <span style={{ color: "var(--color-text-faint)" }}>
                  {" "}
                  · {deltaText(card.weight7, card.prev7)} vs prior
                </span>
              )}
            </Row>
            <Row name="Plan line">
              {card.expected != null ? `${fmtNum(card.expected, 1)} lb` : "—"}
            </Row>
            <Row name="Landing at 4-week trend">
              {card.goal == null
                ? "no goal set"
                : card.landing
                  ? `${fmtNum(card.goal, 0)} lb by ${fmtDate(card.landing)}`
                  : card.weight7 != null
                    ? "not trending down"
                    : "—"}
            </Row>
            <Row name={waist ? `Waist, ${fmtDate(waist.date)}` : "Waist"}>
              {waist ? fmtLimit(`${waist.waist_in} in`, waistGoal, "· goal") : "—"}
            </Row>
            <Row name="Lifting sessions">
              {fmtLimit(String(card.sessions), card.sessionsTarget)}
            </Row>
            <Row name={`Days at ${card.stepsGoal.toLocaleString()}+ steps`}>
              {fmtLimit(String(card.stepsDays), 7)}
            </Row>
            <Row name="Food days logged">{fmtLimit(String(card.daysLogged), 7)}</Row>
            <Row name="Avg intake, logged days">
              {card.avgKcal != null
                ? `${fmtNum(card.avgKcal)} kcal · ${fmtNum(card.avgProtein)} g protein`
                : "—"}
            </Row>
            <Row name="Cheat meals">{card.cheatMeals}</Row>
            <Row name="Delivery orders">
              {card.deliveryN}
              {card.deliveryN > 0 && (
                <span style={{ color: "var(--color-text-faint)" }}>
                  {" "}
                  · {card.deliveryKcal.toLocaleString()} kcal
                </span>
              )}
            </Row>
          </tbody>
        </table>
      </Panel>

      <Panel
        title="Alcohol"
        meta={card.breaches.length ? ` · over: ${card.breaches.join(", ")}` : undefined}
      >
        <table className="w-full" style={{ borderCollapse: "collapse" }}>
          <tbody>
            <Row name="Standard drinks">
              <span style={over("weekly cap")}>{fmtLimit(String(card.drinks), card.cap)}</span>
            </Row>
            <Row name="Dry days">
              <span style={over("dry days")}>
                {fmtLimit(String(card.dryDays), card.dryMin, "· min")}
              </span>
            </Row>
            <Row name="Most in one day">
              <span style={over("per occasion")}>
                {fmtLimit(String(card.maxDay), card.perOccasion, "· limit")}
              </span>
            </Row>
            <Row name="Alcohol kcal">{card.alcoholKcal.toLocaleString()}</Row>
            <Row name="Share of food deficit">
              {card.alcoholSharePct != null ? `${fmtNum(card.alcoholSharePct)}%` : "—"}
            </Row>
          </tbody>
        </table>
        <p
          style={{
            marginTop: "var(--space-3)",
            fontSize: "var(--t-micro)",
            color: "var(--color-text-faint)",
          }}
        >
          Unlogged days count as dry. Deficit share needs 5+ logged food days; standard drink = 14 g
          ethanol.
        </p>
      </Panel>
    </div>
  );
}
