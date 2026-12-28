export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { profileMap } from "@/lib/profile-map";
import { createClient } from "@/lib/supabase/server";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import {
  saveNameAndLocation,
  saveBodyStats,
  saveFocus,
  saveFitnessGoals,
  saveWorkoutPreferences,
  saveNutritionTargets,
  suggestNutritionTargets,
  completeOnboarding,
} from "@/lib/onboarding/actions";

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: rows } = await supabase.from("profile").select("key,value").eq("user_id", user.id);
  const v = profileMap(rows);

  if (v["onboarding_completed"] === "true") redirect("/dashboard");

  return (
    <div className="max-w-2xl">
      <OnboardingWizard
        initial={{
          name: v["name"] ?? "",
          location: v["location_city"] ?? "",
          birthday: v["birthday"] ?? "",
          weightLb: v["body_weight_lb"] ?? "",
          targetWeightLb: v["weight_goal_lbs"] ?? v["target_weight_lb"] ?? "",
          heightCm: v["height_cm"] ?? "",
          biologicalSex: v["biological_sex"] ?? "",
          focus: JSON.parse(v["primary_focus"] ?? "[]") as string[],
          fitnessGoal: v["fitness_goal"] ?? "",
          fitnessLevel: v["fitness_level"] ?? "",
          workoutDaysPerWeek: v["workout_days_per_week"] ?? "",
          workoutPrefs: JSON.parse(v["workout_preferences"] ?? "[]") as string[],
          equipment: JSON.parse(v["equipment_preference"] ?? "[]") as string[],
          calories: v["calorie_goal"] ?? "",
          protein: v["protein_goal"] ?? "",
          carbs: v["carbs_goal"] ?? "",
          fat: v["fat_goal"] ?? "",
        }}
        saveNameAndLocationAction={saveNameAndLocation}
        saveBodyStatsAction={saveBodyStats}
        saveFocusAction={saveFocus}
        saveFitnessGoalsAction={saveFitnessGoals}
        saveWorkoutPreferencesAction={saveWorkoutPreferences}
        saveNutritionTargetsAction={saveNutritionTargets}
        suggestNutritionTargetsAction={suggestNutritionTargets}
        completeAction={completeOnboarding}
      />
    </div>
  );
}
