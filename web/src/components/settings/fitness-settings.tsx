"use client";

import { useState } from "react";
import { InlineError } from "@/components/ui/inline-error";
import { useOptimisticSave, useSave } from "@/components/ui/useSave";

const FITNESS_GOALS = [
  { id: "build_muscle", label: "Build muscle" },
  { id: "lose_weight", label: "Lose weight" },
  { id: "improve_endurance", label: "Improve endurance" },
  { id: "athletic_performance", label: "Athletic performance" },
  { id: "general_fitness", label: "General fitness" },
];

const GOAL_PHASES = [
  { id: "cut", label: "Cut", description: "Lose fat" },
  { id: "bulk", label: "Bulk", description: "Gain muscle" },
  { id: "maintain", label: "Maintain", description: "Hold weight" },
  { id: "recomp", label: "Recomp", description: "Lose fat & gain muscle" },
];

const FITNESS_LEVELS = [
  { id: "beginner", label: "Beginner", description: "< 1 year" },
  { id: "intermediate", label: "Intermediate", description: "1–3 years" },
  { id: "advanced", label: "Advanced", description: "3+ years" },
];

const WORKOUT_TYPES = [
  { id: "strength", label: "Strength training" },
  { id: "cardio", label: "Cardio" },
  { id: "hiit", label: "HIIT" },
  { id: "calisthenics", label: "Calisthenics" },
  { id: "yoga", label: "Yoga & Flexibility" },
  { id: "mixed", label: "Mixed" },
];

const EQUIPMENT_PRESETS = [
  { id: "barbells", label: "Barbells & free weights" },
  { id: "cables", label: "Cables & machines" },
  { id: "bands", label: "Resistance bands" },
  { id: "pullup_bar", label: "Pull-up bar" },
  { id: "cardio_machines", label: "Cardio machines" },
  { id: "bodyweight", label: "Bodyweight only" },
];

const PRESET_IDS = new Set(EQUIPMENT_PRESETS.map((p) => p.id));

function getEquipmentLabel(id: string): string {
  return EQUIPMENT_PRESETS.find((p) => p.id === id)?.label ?? id;
}

interface Props {
  restTimerEnabled: boolean;
  proactivityEnabled: boolean;
  updateAction: (key: string, value: string) => Promise<void>;
  initialFitnessGoal: string;
  initialGoalPhase: string;
  initialFitnessLevel: string;
  initialWorkoutDaysPerWeek: string;
  initialWorkoutPrefs: string[];
  initialEquipment: string[];
  initialPreferredWorkoutTimes: Record<string, string>;
  saveWorkoutPrefsAction: (prefs: string[], equip: string[]) => Promise<void>;
}

export function FitnessSettings({
  restTimerEnabled,
  proactivityEnabled,
  updateAction,
  initialFitnessGoal,
  initialGoalPhase,
  initialFitnessLevel,
  initialWorkoutDaysPerWeek,
  initialWorkoutPrefs,
  initialEquipment,
  initialPreferredWorkoutTimes,
  saveWorkoutPrefsAction,
}: Props) {
  const timer = useSave();
  const proactivity = useSave();
  const goal = useOptimisticSave(initialFitnessGoal);
  const phase = useOptimisticSave(initialGoalPhase);
  const level = useOptimisticSave(initialFitnessLevel);
  const days = useOptimisticSave(initialWorkoutDaysPerWeek);
  const times = useOptimisticSave<Record<string, string>>(initialPreferredWorkoutTimes);
  // Saved together, so held together. The message is kept per section, because they sit far apart.
  const lists = useOptimisticSave({ prefs: initialWorkoutPrefs, equip: initialEquipment });
  const [lastList, setLastList] = useState<"prefs" | "equip">("prefs");
  const [equipmentDraft, setEquipmentDraft] = useState("");

  const fitnessGoal = goal.value;
  const goalPhase = phase.value;
  const fitnessLevel = level.value;
  const workoutDaysPerWeek = days.value;
  const workoutTimes = times.value;
  const { prefs: workoutPrefs, equip: equipment } = lists.value;

  function handleTimerToggle() {
    void timer.save("Couldn't change the rest timer — try again.", () =>
      updateAction("rest_timer_enabled", restTimerEnabled ? "0" : "1"),
    );
  }

  function handleProactivityToggle() {
    void proactivity.save("Couldn't change proactive signals — try again.", () =>
      updateAction("proactivity_enabled", proactivityEnabled ? "0" : "1"),
    );
  }

  function handleFitnessGoalSelect(id: string) {
    void goal.save(fitnessGoal === id ? "" : id, "Couldn't save your goal — try again.", (v) =>
      updateAction("fitness_goal", v),
    );
  }

  function handleGoalPhaseSelect(id: string) {
    void phase.save(goalPhase === id ? "" : id, "Couldn't save your phase — try again.", (v) =>
      updateAction("goal_phase", v),
    );
  }

  function handleFitnessLevelSelect(id: string) {
    void level.save(fitnessLevel === id ? "" : id, "Couldn't save your level — try again.", (v) =>
      updateAction("fitness_level", v),
    );
  }

  function handleWorkoutDaysSelect(d: string) {
    void days.save(
      workoutDaysPerWeek === d ? "" : d,
      "Couldn't save your workout days — try again.",
      (v) => updateAction("workout_days_per_week", v),
    );
  }

  function handleWorkoutTimeChange(day: string, val: string) {
    void times.save(
      { ...workoutTimes, [day]: val },
      "Couldn't save that workout time — try again.",
      (v) => updateAction("preferred_workout_times", JSON.stringify(v)),
    );
  }

  function savePrefs(prefs: string[]) {
    setLastList("prefs");
    void lists.save(
      { prefs, equip: equipment },
      "Couldn't save your workout types — try again.",
      (v) => saveWorkoutPrefsAction(v.prefs, v.equip),
    );
  }

  function saveEquipment(equip: string[]) {
    setLastList("equip");
    return lists.save(
      { prefs: workoutPrefs, equip },
      "Couldn't save your equipment — try again.",
      (v) => saveWorkoutPrefsAction(v.prefs, v.equip),
    );
  }

  function toggleWorkoutPref(id: string) {
    savePrefs(
      workoutPrefs.includes(id) ? workoutPrefs.filter((p) => p !== id) : [...workoutPrefs, id],
    );
  }

  function toggleEquipmentPreset(id: string) {
    void saveEquipment(
      equipment.includes(id) ? equipment.filter((e) => e !== id) : [...equipment, id],
    );
  }

  async function addEquipmentTag(raw: string) {
    const tag = raw.trim().toLowerCase();
    if (!tag || equipment.includes(tag)) return;
    const ok = await saveEquipment([...equipment, tag]);
    if (!ok) setEquipmentDraft((cur) => cur || raw);
  }

  function removeEquipmentTag(tag: string) {
    void saveEquipment(equipment.filter((t) => t !== tag));
  }

  function handleEquipmentKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      void addEquipmentTag(equipmentDraft);
      setEquipmentDraft("");
    } else if (e.key === "Backspace" && !equipmentDraft) {
      const custom = equipment.filter((t) => !PRESET_IDS.has(t));
      if (custom.length > 0) removeEquipmentTag(custom[custom.length - 1]);
    }
  }

  const customEquipment = equipment.filter((t) => !PRESET_IDS.has(t));

  const chipStyle = (selected: boolean): React.CSSProperties => ({
    minHeight: 36,
    padding: "0 var(--space-3)",
    borderRadius: "var(--r-1)",
    border: selected ? "1px solid var(--accent)" : "1px solid var(--rule)",
    background: selected ? "var(--accent)" : "transparent",
    color: selected ? "var(--color-text-on-cta)" : "var(--color-text)",
    fontSize: "var(--t-meta)",
    fontWeight: 500,
    cursor: "pointer",
    transition:
      "background var(--motion-fast) var(--ease-out-quart), border-color var(--motion-fast) var(--ease-out-quart)",
  });

  const sectionStyle: React.CSSProperties = {
    paddingTop: "var(--space-6)",
    paddingBottom: "var(--space-6)",
    borderBottom: "1px solid var(--rule-soft)",
  };

  const subLabelStyle: React.CSSProperties = {
    fontSize: "var(--t-micro)",
    fontWeight: 500,
    color: "var(--color-text)",
    letterSpacing: "0.02em",
    marginBottom: "var(--space-3)",
  };

  return (
    <>
      {/* Rest timer */}
      <section aria-labelledby="fitness-heading" style={sectionStyle}>
        <h2 id="fitness-heading" className="db-section-label">
          Fitness
        </h2>
        <div className="flex items-center" style={{ gap: "var(--space-4)" }}>
          <div
            className="flex items-center p-0.5"
            style={{
              background: "transparent",
              border: "1px solid var(--rule)",
              borderRadius: "var(--r-1)",
              gap: 2,
            }}
            role="radiogroup"
            aria-label="Rest timer"
          >
            {(["On", "Off"] as const).map((label) => {
              const selected = label === "On" ? restTimerEnabled : !restTimerEnabled;
              return (
                <button
                  key={label}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={handleTimerToggle}
                  style={{
                    fontFamily: "var(--font-body), system-ui, sans-serif",
                    fontSize: "var(--t-micro)",
                    fontWeight: 500,
                    letterSpacing: "0.02em",
                    padding: "0 var(--space-3)",
                    minHeight: 44,
                    minWidth: 48,
                    background: selected ? "var(--accent)" : "transparent",
                    color: selected ? "var(--color-text-on-cta)" : "var(--color-text-muted)",
                    border: "none",
                    borderRadius: "var(--r-1)",
                    cursor: "pointer",
                    transition:
                      "background var(--motion-fast) var(--ease-out-quart), color var(--motion-fast) var(--ease-out-quart)",
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <span style={{ fontSize: "var(--t-micro)", color: "var(--color-text-faint)" }}>
            {restTimerEnabled ? "Auto-starts after each logged set" : "Rest timer disabled"}
          </span>
        </div>
        <InlineError message={timer.error} style={{ marginTop: "var(--space-2)" }} />
      </section>

      {/* Proactive signals */}
      <section aria-labelledby="proactivity-heading" style={sectionStyle}>
        <h2 id="proactivity-heading" className="db-section-label">
          Proactive signals
        </h2>
        <div className="flex items-center" style={{ gap: "var(--space-4)" }}>
          <div
            className="flex items-center p-0.5"
            style={{
              background: "transparent",
              border: "1px solid var(--rule)",
              borderRadius: "var(--r-1)",
              gap: 2,
            }}
            role="radiogroup"
            aria-label="Proactive signals"
          >
            {(["On", "Off"] as const).map((label) => {
              const selected = label === "On" ? proactivityEnabled : !proactivityEnabled;
              return (
                <button
                  key={label}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={handleProactivityToggle}
                  style={{
                    fontFamily: "var(--font-body), system-ui, sans-serif",
                    fontSize: "var(--t-micro)",
                    fontWeight: 500,
                    letterSpacing: "0.02em",
                    padding: "0 var(--space-3)",
                    minHeight: 44,
                    minWidth: 48,
                    background: selected ? "var(--accent)" : "transparent",
                    color: selected ? "var(--color-text-on-cta)" : "var(--color-text-muted)",
                    border: "none",
                    borderRadius: "var(--r-1)",
                    cursor: "pointer",
                    transition:
                      "background var(--motion-fast) var(--ease-out-quart), color var(--motion-fast) var(--ease-out-quart)",
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <span style={{ fontSize: "var(--t-micro)", color: "var(--color-text-faint)" }}>
            {proactivityEnabled
              ? "Bridge surfaces HRV, RPE, streak, and task signals unprompted"
              : "Bridge responds only when asked"}
          </span>
        </div>
        <InlineError message={proactivity.error} style={{ marginTop: "var(--space-2)" }} />
      </section>

      {/* Fitness goals */}
      <section aria-labelledby="fitness-goals-heading" style={sectionStyle}>
        <h2 id="fitness-goals-heading" className="db-section-label">
          Fitness goals
        </h2>
        <p
          style={{
            fontSize: "var(--t-micro)",
            color: "var(--color-text-muted)",
            marginBottom: "var(--space-5)",
          }}
        >
          Not sure what to pick? Chat with Mr. Bridge and describe your situation — it will set
          these for you.
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
          <div>
            <p style={subLabelStyle}>Primary goal</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
              {FITNESS_GOALS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => handleFitnessGoalSelect(g.id)}
                  style={chipStyle(fitnessGoal === g.id)}
                >
                  {g.label}
                </button>
              ))}
            </div>
            <InlineError message={goal.error} style={{ marginTop: "var(--space-2)" }} />
          </div>
          <div>
            <p style={subLabelStyle}>Goal phase</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
              {GOAL_PHASES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleGoalPhaseSelect(p.id)}
                  style={chipStyle(goalPhase === p.id)}
                >
                  <span style={{ fontWeight: 600 }}>{p.label}</span>
                  <span
                    style={{
                      display: "block",
                      fontSize: "var(--t-micro)",
                      fontWeight: 400,
                      opacity: 0.8,
                      marginTop: 2,
                    }}
                  >
                    {p.description}
                  </span>
                </button>
              ))}
            </div>
            <InlineError message={phase.error} style={{ marginTop: "var(--space-2)" }} />
          </div>
          <div>
            <p style={subLabelStyle}>Fitness level</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
              {FITNESS_LEVELS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => handleFitnessLevelSelect(l.id)}
                  style={chipStyle(fitnessLevel === l.id)}
                >
                  <span style={{ fontWeight: 600 }}>{l.label}</span>
                  <span
                    style={{
                      display: "block",
                      fontSize: "var(--t-micro)",
                      fontWeight: 400,
                      opacity: 0.8,
                      marginTop: 2,
                    }}
                  >
                    {l.description}
                  </span>
                </button>
              ))}
            </div>
            <InlineError message={level.error} style={{ marginTop: "var(--space-2)" }} />
          </div>
          <div>
            <p style={subLabelStyle}>Workout days per week</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
              {["1", "2", "3", "4", "5", "6", "7"].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleWorkoutDaysSelect(d)}
                  style={chipStyle(workoutDaysPerWeek === d)}
                >
                  {d}
                </button>
              ))}
            </div>
            <InlineError message={days.error} style={{ marginTop: "var(--space-2)" }} />
          </div>
          <div>
            <p style={subLabelStyle}>Preferred workout time by day</p>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(7, 1fr)",
                gap: "var(--space-2)",
              }}
            >
              {(
                [
                  "monday",
                  "tuesday",
                  "wednesday",
                  "thursday",
                  "friday",
                  "saturday",
                  "sunday",
                ] as const
              ).map((day) => (
                <div
                  key={day}
                  style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}
                >
                  <span
                    style={{
                      fontSize: "var(--t-micro)",
                      color: "var(--color-text-muted)",
                      textAlign: "center",
                    }}
                  >
                    {day.charAt(0).toUpperCase() + day.slice(1, 3)}
                  </span>
                  <input
                    type="time"
                    aria-label={`Preferred workout time, ${day}`}
                    value={workoutTimes[day] ?? ""}
                    onChange={(e) => handleWorkoutTimeChange(day, e.target.value)}
                    className="focus:outline-none input-focus-ring"
                    style={{
                      background: "transparent",
                      border: "1px solid var(--rule)",
                      borderRadius: "var(--r-1)",
                      color: "var(--color-text)",
                      fontSize: "var(--t-micro)",
                      padding: "0 var(--space-1)",
                      minHeight: 40,
                      width: "100%",
                      textAlign: "center",
                      transition: "border-color var(--motion-fast) var(--ease-out-quart)",
                    }}
                  />
                </div>
              ))}
            </div>
            <p
              style={{
                fontSize: "var(--t-micro)",
                color: "var(--color-text-faint)",
                marginTop: "var(--space-2)",
              }}
            >
              Start time per day for Google Calendar workout events. Blank days default to 16:00.
            </p>
            <InlineError message={times.error} style={{ marginTop: "var(--space-2)" }} />
          </div>
        </div>
      </section>

      {/* Workout preferences */}
      <section aria-labelledby="workout-prefs-heading" style={sectionStyle}>
        <h2 id="workout-prefs-heading" className="db-section-label">
          Workout preferences
        </h2>
        <p style={subLabelStyle}>Types of workouts you do</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
          {WORKOUT_TYPES.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => toggleWorkoutPref(w.id)}
              style={chipStyle(workoutPrefs.includes(w.id))}
            >
              {w.label}
            </button>
          ))}
        </div>
        <InlineError
          message={lastList === "prefs" ? lists.error : null}
          style={{ marginTop: "var(--space-2)" }}
        />
      </section>

      {/* Equipment */}
      <section aria-labelledby="equipment-heading" style={sectionStyle}>
        <h2 id="equipment-heading" className="db-section-label">
          Equipment
        </h2>
        {/* Custom tags */}
        {customEquipment.length > 0 && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "var(--space-2)",
              marginBottom: "var(--space-3)",
            }}
          >
            {customEquipment.map((tag) => (
              <span
                key={tag}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "var(--space-1)",
                  padding: "var(--space-1) var(--space-3)",
                  borderRadius: "var(--r-1)",
                  border: "1px solid var(--accent)",
                  background: "var(--accent)",
                  color: "var(--color-text-on-cta)",
                  fontSize: "var(--t-micro)",
                  fontWeight: 500,
                }}
              >
                {getEquipmentLabel(tag)}
                <button
                  type="button"
                  onClick={() => removeEquipmentTag(tag)}
                  aria-label={`Remove ${getEquipmentLabel(tag)}`}
                  style={{
                    background: "none",
                    border: "none",
                    color: "inherit",
                    cursor: "pointer",
                    padding: 0,
                    lineHeight: 1,
                    fontSize: "var(--t-body)",
                    opacity: 0.7,
                    marginLeft: 2,
                    minWidth: 16,
                    minHeight: 16,
                  }}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
        {/* Preset chips */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "var(--space-2)",
            marginBottom: "var(--space-3)",
          }}
        >
          {EQUIPMENT_PRESETS.map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() => toggleEquipmentPreset(e.id)}
              style={chipStyle(equipment.includes(e.id))}
            >
              {e.label}
            </button>
          ))}
        </div>
        {/* Custom input */}
        <input
          type="text"
          value={equipmentDraft}
          onChange={(e) => setEquipmentDraft(e.target.value)}
          onKeyDown={handleEquipmentKeyDown}
          placeholder="Add other equipment — press Enter to add"
          className="focus:outline-none input-focus-ring"
          style={{
            background: "transparent",
            border: "1px solid var(--rule)",
            borderRadius: "var(--r-1)",
            color: "var(--color-text)",
            fontSize: "var(--t-meta)",
            padding: "0 var(--space-3)",
            minHeight: 44,
            width: "100%",
            transition: "border-color var(--motion-fast) var(--ease-out-quart)",
          }}
        />
        <InlineError
          message={lastList === "equip" ? lists.error : null}
          style={{ marginTop: "var(--space-2)" }}
        />
      </section>
    </>
  );
}
