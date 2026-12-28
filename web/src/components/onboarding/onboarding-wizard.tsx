"use client";

import { useState, type ReactNode } from "react";
import { InlineError } from "@/components/ui/inline-error";
import { useSave } from "@/components/ui/useSave";
import { cmToFtIn, ftInToCm } from "./options";
import { StepButtons } from "./step-buttons";
import {
  AboutYou,
  BodyStats,
  FitnessGoals,
  Focus,
  Integrations,
  NutritionTargets,
  WorkoutPreferences,
  type Answers,
} from "./steps";

type NutritionSuggestion = {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
};

type NutritionOverrides = {
  birthday?: string;
  weightLb?: string;
  heightCm?: string;
  biologicalSex?: string;
  fitnessGoal?: string;
  fitnessLevel?: string;
  workoutPrefs?: string[];
  targetWeightLb?: string;
  workoutDaysPerWeek?: string;
};

interface Props {
  /** What the profile already holds. Height comes in cm; the wizard asks in feet and inches. */
  initial: Omit<Answers, "heightFt" | "heightIn"> & { heightCm: string };
  saveNameAndLocationAction: (name: string, city: string) => Promise<void>;
  saveBodyStatsAction: (
    birthday: string,
    weightLb: string,
    heightCm: string,
    sex: string,
    targetWeightLb: string,
  ) => Promise<void>;
  saveFocusAction: (focus: string[]) => Promise<void>;
  saveFitnessGoalsAction: (
    goal: string,
    level: string,
    workoutDaysPerWeek: string,
  ) => Promise<void>;
  saveWorkoutPreferencesAction: (prefs: string[], equip: string[]) => Promise<void>;
  saveNutritionTargetsAction: (
    calories: string,
    proteinG: string,
    carbsG: string,
    fatG: string,
  ) => Promise<void>;
  suggestNutritionTargetsAction: (
    overrides?: NutritionOverrides,
  ) => Promise<NutritionSuggestion | null>;
  completeAction: () => Promise<void>;
}

interface Step {
  title: string;
  intro?: string;
  fields: ReactNode;
  /** Left out for the last step, which finishes the wizard. */
  save?: () => Promise<void>;
}

export function OnboardingWizard({
  initial: { heightCm: initialHeightCm, ...initial },
  saveNameAndLocationAction,
  saveBodyStatsAction,
  saveFocusAction,
  saveFitnessGoalsAction,
  saveWorkoutPreferencesAction,
  saveNutritionTargetsAction,
  suggestNutritionTargetsAction,
  completeAction,
}: Props) {
  const [stepIndex, setStepIndex] = useState(0);
  const { isPending, error: saveError, setError: setSaveError, save } = useSave();
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Answers>(() => {
    const { ft, inches } = cmToFtIn(initialHeightCm);
    return { ...initial, heightFt: ft, heightIn: inches };
  });
  const set = (patch: Partial<Answers>) => setAnswers((a) => ({ ...a, ...patch }));

  const a = answers;
  const birthday = a.birthday.trim();
  const weightLb = a.weightLb.trim();
  const targetWeightLb = a.targetWeightLb.trim();
  const heightCm = ftInToCm(a.heightFt, a.heightIn);

  async function generateTargets() {
    setGenerating(true);
    setGenerateError(null);
    try {
      const result = await suggestNutritionTargetsAction({
        birthday: birthday || undefined,
        weightLb: weightLb || undefined,
        targetWeightLb: targetWeightLb || undefined,
        heightCm: heightCm || undefined,
        biologicalSex: a.biologicalSex || undefined,
        fitnessGoal: a.fitnessGoal || undefined,
        fitnessLevel: a.fitnessLevel || undefined,
        workoutDaysPerWeek: a.workoutDaysPerWeek || undefined,
        workoutPrefs: a.workoutPrefs.length > 0 ? a.workoutPrefs : undefined,
      });
      if (result) {
        set({
          calories: String(result.calories),
          protein: String(result.protein_g),
          carbs: String(result.carbs_g),
          fat: String(result.fat_g),
        });
      } else {
        setGenerateError(
          "Fill in your body stats and fitness goal on earlier steps to generate personalized targets.",
        );
      }
    } catch {
      setGenerateError("Something went wrong. Enter targets manually.");
    } finally {
      setGenerating(false);
    }
  }

  // Each save writes only when something was entered.
  const steps: Step[] = [
    {
      title: "About you",
      fields: <AboutYou answers={a} set={set} />,
      save: () => saveNameAndLocationAction(a.name.trim(), a.location.trim()),
    },
    {
      title: "Body stats",
      intro:
        "Used as a baseline for nutrition targets and workout programming. Connect integrations later to keep these updated automatically.",
      fields: <BodyStats answers={a} set={set} />,
      save: async () => {
        if (birthday || weightLb || targetWeightLb || heightCm || a.biologicalSex)
          await saveBodyStatsAction(birthday, weightLb, heightCm, a.biologicalSex, targetWeightLb);
      },
    },
    {
      title: "What brings you to Mr. Bridge?",
      intro: "Select all that apply. This helps Mr. Bridge prioritize your daily briefing.",
      fields: <Focus answers={a} set={set} />,
      save: async () => {
        if (a.focus.length > 0) await saveFocusAction(a.focus);
      },
    },
    {
      title: "Fitness goals",
      fields: <FitnessGoals answers={a} set={set} />,
      save: async () => {
        if (a.fitnessGoal || a.fitnessLevel || a.workoutDaysPerWeek)
          await saveFitnessGoalsAction(a.fitnessGoal, a.fitnessLevel, a.workoutDaysPerWeek);
      },
    },
    {
      title: "Workout preferences",
      fields: <WorkoutPreferences answers={a} set={set} />,
      save: async () => {
        if (a.workoutPrefs.length > 0 || a.equipment.length > 0)
          await saveWorkoutPreferencesAction(a.workoutPrefs, a.equipment);
      },
    },
    {
      title: "Nutrition targets",
      intro:
        "Set your daily macro targets, or let Mr. Bridge estimate them from your body stats and goals.",
      fields: (
        <NutritionTargets
          answers={a}
          set={set}
          generate={generateTargets}
          generating={generating || isPending}
          generateError={generateError}
        />
      ),
      save: async () => {
        const macros = [a.calories, a.protein, a.carbs, a.fat].map((m) => m.trim());
        const [calories, protein, carbs, fat] = macros;
        if (macros.some(Boolean)) await saveNutritionTargetsAction(calories, protein, carbs, fat);
      },
    },
    {
      title: "Connect your data sources",
      intro:
        "Each integration continuously syncs your health, fitness, and calendar data so Mr. Bridge improves over time — no manual entry needed. Connect anytime in Settings.",
      fields: <Integrations />,
    },
  ];
  const step = steps[stepIndex];

  function advance() {
    setSaveError(null);
    setStepIndex((i) => i + 1);
  }

  /** Move on only once the step is saved, so what was entered is never silently lost. */
  async function saveThenAdvance(action: () => Promise<void>) {
    if (await save("Couldn't save this step — try again, or skip it for now.", action)) advance();
  }

  const finish = () => void save("Couldn't finish setup — try again.", completeAction);

  return (
    <div>
      <p
        style={{
          fontSize: "var(--t-micro)",
          color: "var(--color-text-muted)",
          marginBottom: "var(--space-5)",
          letterSpacing: "0.04em",
        }}
      >
        Step {stepIndex + 1} of {steps.length}
      </p>
      <section key={stepIndex} aria-labelledby="onboarding-step">
        <h2
          id="onboarding-step"
          className="db-section-label"
          style={{ marginBottom: step.intro ? "var(--space-2)" : "var(--space-5)" }}
        >
          {step.title}
        </h2>
        {step.intro && (
          <p
            style={{
              fontSize: "var(--t-micro)",
              color: "var(--color-text-muted)",
              marginBottom: "var(--space-5)",
            }}
          >
            {step.intro}
          </p>
        )}
        {step.fields}
        {step.save ? (
          <StepButtons
            skipLabel="Skip"
            continueLabel={isPending ? "Saving…" : "Continue"}
            disabled={isPending || generating}
            onSkip={advance}
            onContinue={() => void saveThenAdvance(step.save!)}
          />
        ) : (
          <StepButtons
            skipLabel="Skip for now"
            continueLabel={isPending ? "Finishing…" : "Finish setup"}
            disabled={isPending}
            onSkip={finish}
            onContinue={finish}
          />
        )}
      </section>
      <InlineError
        message={saveError}
        style={{ marginTop: "var(--space-3)", textAlign: "right" }}
      />
    </div>
  );
}
