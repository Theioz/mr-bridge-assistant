"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import { todayString } from "@/lib/timezone";
import { ChipDetail, ChipGroup, Input, LabelledInput, OptionChip } from "./fields";
import {
  EQUIPMENT_PRESETS,
  FITNESS_GOALS,
  FITNESS_LEVELS,
  FOCUS_OPTIONS,
  INTEGRATION_CARDS,
  PRESET_IDS,
  SEX_OPTIONS,
  WORKOUT_TYPES,
  getEquipmentLabel,
} from "./options";

/** Everything the wizard asks. Kept in one place because the last question uses earlier answers. */
export interface Answers {
  name: string;
  location: string;
  birthday: string;
  weightLb: string;
  targetWeightLb: string;
  heightFt: string;
  heightIn: string;
  biologicalSex: string;
  focus: string[];
  fitnessGoal: string;
  fitnessLevel: string;
  workoutDaysPerWeek: string;
  workoutPrefs: string[];
  equipment: string[];
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
}

export interface StepProps {
  answers: Answers;
  set: (patch: Partial<Answers>) => void;
}

const toggled = (list: string[], id: string) =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

function Stack({ gap = "var(--space-4)", children }: { gap?: string; children: ReactNode }) {
  return <div style={{ display: "flex", flexDirection: "column", gap }}>{children}</div>;
}

function TwoColumns({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-4)" }}>
      {children}
    </div>
  );
}

export function AboutYou({ answers, set }: StepProps) {
  return (
    <Stack>
      <LabelledInput
        id="onboarding-name"
        label="What should Mr. Bridge call you?"
        value={answers.name}
        onChange={(name) => set({ name })}
        placeholder="Your name"
      />
      <LabelledInput
        id="onboarding-location"
        label="Your city (for weather)"
        value={answers.location}
        onChange={(location) => set({ location })}
        placeholder="e.g. New York"
      />
    </Stack>
  );
}

function HeightInput({
  unit,
  ...props
}: {
  unit: string;
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  max: number;
}) {
  const { label, ...rest } = props;
  return (
    <>
      <Input
        type="number"
        min={0}
        aria-label={label}
        style={{ width: undefined, flex: 1, minWidth: 0 }}
        {...rest}
      />
      <span style={{ fontSize: "var(--t-micro)", color: "var(--color-text-muted)", flexShrink: 0 }}>
        {unit}
      </span>
    </>
  );
}

export function BodyStats({ answers, set }: StepProps) {
  return (
    <Stack>
      <LabelledInput
        id="onboarding-birthday"
        label="Date of birth"
        type="date"
        value={answers.birthday}
        onChange={(birthday) => set({ birthday })}
        max={todayString()}
      />
      <TwoColumns>
        <LabelledInput
          id="onboarding-weight"
          label="Weight (lbs)"
          type="number"
          min={0}
          value={answers.weightLb}
          onChange={(weightLb) => set({ weightLb })}
          placeholder="e.g. 175"
        />
        <div>
          <ChipGroup label="Height">
            <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
              <HeightInput
                id="onboarding-height-ft"
                label="Height, feet"
                unit="ft"
                value={answers.heightFt}
                onChange={(heightFt) => set({ heightFt })}
                placeholder="5"
                max={8}
              />
              <HeightInput
                id="onboarding-height-in"
                label="Height, inches"
                unit="in"
                value={answers.heightIn}
                onChange={(heightIn) => set({ heightIn })}
                placeholder="10"
                max={11}
              />
            </div>
          </ChipGroup>
        </div>
      </TwoColumns>
      <LabelledInput
        id="onboarding-target-weight"
        label="Target weight (lbs)"
        type="number"
        min={0}
        value={answers.targetWeightLb}
        onChange={(targetWeightLb) => set({ targetWeightLb })}
        placeholder="e.g. 165"
      />
      <ChipGroup label="Biological sex">
        {SEX_OPTIONS.map((o) => (
          <OptionChip
            key={o.id}
            selected={answers.biologicalSex === o.id}
            onClick={() => set({ biologicalSex: answers.biologicalSex === o.id ? "" : o.id })}
          >
            {o.label}
          </OptionChip>
        ))}
      </ChipGroup>
    </Stack>
  );
}

export function Focus({ answers, set }: StepProps) {
  return (
    <Stack gap="var(--space-3)">
      {FOCUS_OPTIONS.map((o) => (
        <OptionChip
          key={o.id}
          selected={answers.focus.includes(o.id)}
          onClick={() => set({ focus: toggled(answers.focus, o.id) })}
        >
          <span style={{ fontWeight: 600 }}>{o.label}</span>
          <ChipDetail>{o.description}</ChipDetail>
        </OptionChip>
      ))}
    </Stack>
  );
}

export function FitnessGoals({ answers, set }: StepProps) {
  return (
    <Stack gap="var(--space-6)">
      <ChipGroup label="Primary goal">
        {FITNESS_GOALS.map((g) => (
          <OptionChip
            key={g.id}
            selected={answers.fitnessGoal === g.id}
            onClick={() => set({ fitnessGoal: answers.fitnessGoal === g.id ? "" : g.id })}
          >
            {g.label}
          </OptionChip>
        ))}
      </ChipGroup>
      <ChipGroup label="Current fitness level">
        {FITNESS_LEVELS.map((l) => (
          <OptionChip
            key={l.id}
            selected={answers.fitnessLevel === l.id}
            onClick={() => set({ fitnessLevel: answers.fitnessLevel === l.id ? "" : l.id })}
          >
            <span style={{ fontWeight: 600 }}>{l.label}</span>
            <ChipDetail>{l.description}</ChipDetail>
          </OptionChip>
        ))}
      </ChipGroup>
      <ChipGroup label="Workout days per week">
        {["1", "2", "3", "4", "5", "6", "7"].map((d) => (
          <OptionChip
            key={d}
            selected={answers.workoutDaysPerWeek === d}
            onClick={() => set({ workoutDaysPerWeek: answers.workoutDaysPerWeek === d ? "" : d })}
          >
            {d}
          </OptionChip>
        ))}
      </ChipGroup>
    </Stack>
  );
}

export function WorkoutPreferences({ answers, set }: StepProps) {
  const [draft, setDraft] = useState("");
  const { equipment } = answers;
  const customEquipment = equipment.filter((t) => !PRESET_IDS.has(t));

  function removeEquipmentTag(tag: string) {
    set({ equipment: equipment.filter((t) => t !== tag) });
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const tag = draft.trim().toLowerCase();
      if (tag && !equipment.includes(tag)) set({ equipment: [...equipment, tag] });
      setDraft("");
    } else if (e.key === "Backspace" && !draft) {
      const last = customEquipment.at(-1);
      if (last) removeEquipmentTag(last);
    }
  }

  return (
    <Stack gap="var(--space-6)">
      <ChipGroup label="Types of workouts you do (select all that apply)">
        {WORKOUT_TYPES.map((w) => (
          <OptionChip
            key={w.id}
            selected={answers.workoutPrefs.includes(w.id)}
            onClick={() => set({ workoutPrefs: toggled(answers.workoutPrefs, w.id) })}
          >
            {w.label}
          </OptionChip>
        ))}
      </ChipGroup>
      <Stack gap="var(--space-3)">
        {customEquipment.length > 0 && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "var(--space-2)",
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

        <ChipGroup label="Equipment you have access to">
          {EQUIPMENT_PRESETS.map((e) => (
            <OptionChip
              key={e.id}
              selected={equipment.includes(e.id)}
              onClick={() => set({ equipment: toggled(equipment, e.id) })}
            >
              {e.label}
            </OptionChip>
          ))}
        </ChipGroup>
        <Input
          value={draft}
          onChange={setDraft}
          onKeyDown={onKeyDown}
          aria-label="Other equipment"
          placeholder="Add other equipment — press Enter to add"
        />
      </Stack>
    </Stack>
  );
}

export function NutritionTargets({
  answers,
  set,
  generate,
  generating,
  generateError,
}: StepProps & { generate: () => void; generating: boolean; generateError: string | null }) {
  const macro = (key: "calories" | "protein" | "carbs" | "fat", label: string, eg: string) => (
    <LabelledInput
      id={`onboarding-${key}`}
      label={label}
      type="number"
      min={0}
      value={answers[key]}
      onChange={(v) => set({ [key]: v })}
      placeholder={eg}
    />
  );
  return (
    <Stack>
      <TwoColumns>
        {macro("calories", "Calories", "e.g. 2400")}
        {macro("protein", "Protein (g)", "e.g. 180")}
        {macro("carbs", "Carbs (g)", "e.g. 260")}
        {macro("fat", "Fat (g)", "e.g. 70")}
      </TwoColumns>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
        <div>
          <button
            type="button"
            onClick={generate}
            disabled={generating}
            style={{
              minHeight: 44,
              padding: "0 var(--space-4)",
              borderRadius: "var(--r-1)",
              border: "1px solid var(--rule)",
              background: "transparent",
              color: "var(--color-text)",
              fontSize: "var(--t-meta)",
              fontWeight: 500,
              cursor: "pointer",
              opacity: generating ? 0.4 : 1,
              transition: "opacity var(--motion-fast) var(--ease-out-quart)",
            }}
          >
            {generating ? "Generating…" : "Generate with Mr. Bridge →"}
          </button>
        </div>
        {generateError && (
          <p
            style={{
              fontSize: "var(--t-micro)",
              color: "var(--color-text-muted)",
              margin: 0,
            }}
          >
            {generateError}
          </p>
        )}
      </div>
    </Stack>
  );
}

export function Integrations() {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {INTEGRATION_CARDS.map((card, i) => (
        <div
          key={card.id}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "var(--space-4)",
            padding: "var(--space-4) 0",
            borderBottom: i < INTEGRATION_CARDS.length - 1 ? "1px solid var(--rule-soft)" : "none",
          }}
        >
          <div>
            <p
              style={{
                fontSize: "var(--t-meta)",
                fontWeight: 600,
                color: "var(--color-text)",
                margin: 0,
              }}
            >
              {card.label}
            </p>
            <p
              style={{
                fontSize: "var(--t-micro)",
                color: "var(--color-text-muted)",
                margin: "2px 0 0",
              }}
            >
              {card.description}
            </p>
          </div>
          <a
            href="/settings?tab=integrations"
            style={{
              display: "inline-flex",
              alignItems: "center",
              minHeight: 36,
              padding: "0 var(--space-4)",
              borderRadius: "var(--r-1)",
              border: "1px solid var(--rule)",
              background: "transparent",
              color: "var(--color-text)",
              fontSize: "var(--t-micro)",
              fontWeight: 500,
              textDecoration: "none",
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            Connect ↗
          </a>
        </div>
      ))}
    </div>
  );
}
