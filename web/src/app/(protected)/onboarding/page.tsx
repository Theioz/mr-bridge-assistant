export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { computeNutritionTargets } from "@/lib/nutrition/targets";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import type { SportsFavorite } from "@/lib/sync/sports";

type NutritionTargets = {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
};

// Every save throws when its write fails; the wizard stays on the step and says so (#823).
// One statement per step, so a step cannot be half-saved.
async function saveRows(userId: string, rows: { key: string; value: string }[]) {
  if (rows.length === 0) return;
  const supabase = await createClient();
  const { error } = await supabase.from("profile").upsert(
    rows.map((r) => ({ user_id: userId, ...r })),
    { onConflict: "user_id,key" },
  );
  if (error) throw new Error(error.message);
}

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");
  return user;
}

async function saveNameAndLocation(name: string, city: string) {
  "use server";
  const user = await requireUser();
  const rows = [
    { key: "name", value: name },
    { key: "location_city", value: city },
  ].filter((r) => r.value.trim());
  await saveRows(user.id, rows);
  revalidatePath("/dashboard");
}

async function saveBodyStats(
  birthday: string,
  weightLb: string,
  heightCm: string,
  sex: string,
  targetWeightLb: string,
) {
  "use server";
  const user = await requireUser();
  const rows = [
    { key: "birthday", value: birthday },
    { key: "body_weight_lb", value: weightLb },
    { key: "height_cm", value: heightCm },
    { key: "biological_sex", value: sex },
    // `weight_goal_lbs` is the key every reader uses (dashboard, /fitness, settings, the
    // update_profile tool). Onboarding used to write `target_weight_lb`, which nothing read, so
    // the goal entered here never appeared anywhere else.
    { key: "weight_goal_lbs", value: targetWeightLb },
  ].filter((r) => r.value.trim());
  await saveRows(user.id, rows);
}

async function saveFocus(focus: string[]) {
  "use server";
  const user = await requireUser();
  await saveRows(user.id, [{ key: "primary_focus", value: JSON.stringify(focus) }]);
}

async function saveFitnessGoals(goal: string, level: string, workoutDaysPerWeek: string) {
  "use server";
  const user = await requireUser();
  const rows = [
    { key: "fitness_goal", value: goal },
    { key: "fitness_level", value: level },
    { key: "workout_days_per_week", value: workoutDaysPerWeek },
  ].filter((r) => r.value.trim());
  await saveRows(user.id, rows);
}

async function saveWorkoutPreferences(prefs: string[], equip: string[]) {
  "use server";
  const user = await requireUser();
  await saveRows(user.id, [
    { key: "workout_preferences", value: JSON.stringify(prefs) },
    { key: "equipment_preference", value: JSON.stringify(equip) },
  ]);
}

async function saveNutritionTargets(
  calories: string,
  proteinG: string,
  carbsG: string,
  fatG: string,
) {
  "use server";
  const user = await requireUser();
  // These MUST be the *_goal keys. Onboarding used to write calorie_target /
  // protein_target_g / carb_target_g / fat_target_g, which nothing else in the app
  // reads — every consumer (meals page, MacroSummaryCard, settings, the profile MCP
  // tool, the briefing script) reads calorie_goal / protein_goal / carbs_goal /
  // fat_goal. The Mifflin-St Jeor result computed here was therefore written to
  // dead keys and the meals page showed no targets until the user separately hit
  // "Apply" in settings, which uses a different (bodyweight-multiplier) formula.
  // Note carbs_goal is plural.
  const rows = [
    { key: "calorie_goal", value: calories },
    { key: "protein_goal", value: proteinG },
    { key: "carbs_goal", value: carbsG },
    { key: "fat_goal", value: fatG },
  ].filter((r) => r.value.trim());
  await saveRows(user.id, rows);
}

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

async function suggestNutritionTargets(
  overrides?: NutritionOverrides,
): Promise<NutritionTargets | null> {
  "use server";
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: rows } = await supabase.from("profile").select("key,value").eq("user_id", user.id);
  const v: Record<string, string> = {};
  for (const r of rows ?? []) v[r.key] = r.value;

  // Prefer live fitness_log weight over onboarding baseline
  const { data: latestWeightRow } = await supabase
    .from("fitness_log")
    .select("weight_lb")
    .eq("user_id", user.id)
    .not("weight_lb", "is", null)
    .order("date", { ascending: false })
    .limit(1)
    .maybeSingle();

  // Overrides (unsaved wizard state) take priority over persisted profile values
  const rawWeightLb = overrides?.weightLb ?? v["body_weight_lb"];
  const weightLb = latestWeightRow?.weight_lb ?? (rawWeightLb ? parseFloat(rawWeightLb) : null);
  const rawHeightCm = overrides?.heightCm ?? v["height_cm"];
  const heightCm = rawHeightCm ? parseFloat(rawHeightCm) : null;
  const birthday = overrides?.birthday ?? v["birthday"];
  const age = birthday
    ? Math.floor((Date.now() - new Date(birthday).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
    : null;
  const sex = overrides?.biologicalSex ?? v["biological_sex"] ?? null;
  const goal = overrides?.fitnessGoal ?? v["fitness_goal"] ?? null;
  // `target_weight_lb` is read only as a fallback for rows written before the key was fixed.
  const rawTargetWeightLb =
    overrides?.targetWeightLb ?? v["weight_goal_lbs"] ?? v["target_weight_lb"];
  const targetWeightLb = rawTargetWeightLb ? parseFloat(rawTargetWeightLb) : null;
  const workoutDaysPerWeek = overrides?.workoutDaysPerWeek ?? v["workout_days_per_week"] ?? null;

  // Computed with Mifflin-St Jeor rather than asked of an LLM (issue 476). The model
  // was being handed exactly the inputs to the equation and asked to approximate
  // its output — deterministic beats plausible here. Returns null when the inputs
  // are insufficient, so the wizard leaves the fields blank instead of inventing
  // numbers (the LLM path would happily hallucinate targets from a partial profile).
  return computeNutritionTargets({
    ageYears: age,
    biologicalSex: sex,
    weightLb,
    targetWeightLb,
    heightCm,
    goal,
    workoutDaysPerWeek: workoutDaysPerWeek ? Number(workoutDaysPerWeek) : null,
  });
}

async function saveWatchlist(tickers: string[]) {
  "use server";
  const user = await requireUser();
  await saveRows(user.id, [{ key: "stock_watchlist", value: JSON.stringify(tickers) }]);
}

async function saveSportsFavorites(favorites: SportsFavorite[]) {
  "use server";
  const user = await requireUser();
  await saveRows(user.id, [{ key: "sports_favorites", value: JSON.stringify(favorites) }]);
}

async function completeOnboarding() {
  "use server";
  const user = await requireUser();
  await saveRows(user.id, [{ key: "onboarding_completed", value: "true" }]);
  redirect("/dashboard");
}

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: rows } = await supabase.from("profile").select("key,value").eq("user_id", user.id);
  const v: Record<string, string> = {};
  for (const row of rows ?? []) v[row.key] = row.value;

  if (v["onboarding_completed"] === "true") redirect("/dashboard");

  return (
    <div className="max-w-2xl">
      <OnboardingWizard
        initialName={v["name"] ?? ""}
        initialLocation={v["location_city"] ?? ""}
        initialBirthday={v["birthday"] ?? ""}
        initialWeightLb={v["body_weight_lb"] ?? ""}
        initialTargetWeightLb={v["weight_goal_lbs"] ?? v["target_weight_lb"] ?? ""}
        initialHeightCm={v["height_cm"] ?? ""}
        initialBiologicalSex={v["biological_sex"] ?? ""}
        initialFocus={JSON.parse(v["primary_focus"] ?? "[]") as string[]}
        initialFitnessGoal={v["fitness_goal"] ?? ""}
        initialFitnessLevel={v["fitness_level"] ?? ""}
        initialWorkoutDaysPerWeek={v["workout_days_per_week"] ?? ""}
        initialWorkoutPrefs={JSON.parse(v["workout_preferences"] ?? "[]") as string[]}
        initialEquipment={JSON.parse(v["equipment_preference"] ?? "[]") as string[]}
        initialCalorieTarget={v["calorie_goal"] ?? ""}
        initialProteinTarget={v["protein_goal"] ?? ""}
        initialCarbTarget={v["carbs_goal"] ?? ""}
        initialFatTarget={v["fat_goal"] ?? ""}
        initialWatchlist={JSON.parse(v["stock_watchlist"] ?? "[]") as string[]}
        initialSportsFavorites={JSON.parse(v["sports_favorites"] ?? "[]") as SportsFavorite[]}
        saveNameAndLocationAction={saveNameAndLocation}
        saveBodyStatsAction={saveBodyStats}
        saveFocusAction={saveFocus}
        saveFitnessGoalsAction={saveFitnessGoals}
        saveWorkoutPreferencesAction={saveWorkoutPreferences}
        saveNutritionTargetsAction={saveNutritionTargets}
        suggestNutritionTargetsAction={suggestNutritionTargets}
        saveWatchlistAction={saveWatchlist}
        saveSportsFavoritesAction={saveSportsFavorites}
        completeAction={completeOnboarding}
      />
    </div>
  );
}
