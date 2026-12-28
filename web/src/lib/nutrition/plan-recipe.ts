import type { SupabaseClient } from "@/lib/supabase/types";
import { planMeals } from "../tools/meal-actions.ts";

const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"];

/** The Meals page shows today and the six days after it, so a plan can be put on any of them. */
export const PLAN_DAYS = 7;

export type PlanWriteResult<T> =
  { ok: true; data: T } | { ok: false; status: number; error: string };

const refuse = (status: number, error: string) => ({ ok: false, status, error }) as const;

/**
 * Plan a saved recipe for one day and meal, from the app.
 *
 * `plan_meals` replaces whatever holds the slot, because (user, day, meal) is unique. Here the
 * caller has to name the plan it means to replace: a page opened before the slot was filled must
 * not overwrite a plan nobody was shown.
 */
export async function planRecipe(
  db: SupabaseClient,
  userId: string,
  days: string[],
  input: { recipe_id?: unknown; date?: unknown; meal_type?: unknown; replaces?: unknown },
): Promise<PlanWriteResult<{ id: string; date: string; meal_type: string }>> {
  const { recipe_id, date, meal_type, replaces } = input;
  if (typeof recipe_id !== "string" || !recipe_id) return refuse(400, "recipe_id is required");
  if (typeof date !== "string" || !days.includes(date)) {
    return refuse(400, "pick a day from today to six days ahead");
  }
  if (typeof meal_type !== "string" || !MEAL_TYPES.includes(meal_type)) {
    return refuse(400, `meal_type must be one of: ${MEAL_TYPES.join(", ")}`);
  }

  const [recipe, slot] = await Promise.all([
    db.from("recipes").select("id").eq("user_id", userId).eq("id", recipe_id).maybeSingle(),
    db
      .from("meal_plans")
      .select("id, status, name, recipes(name), cooks(name)")
      .eq("user_id", userId)
      .eq("date", date)
      .eq("meal_type", meal_type)
      .maybeSingle(),
  ]);
  if (recipe.error) return refuse(500, recipe.error.message);
  if (slot.error) return refuse(500, slot.error.message);
  if (!recipe.data) return refuse(404, "that recipe no longer exists");

  const held = slot.data;
  if (held?.status === "eaten") return refuse(409, "that meal has already been eaten");
  if (held && held.id !== replaces) {
    const name = held.cooks?.name ?? held.recipes?.name ?? held.name ?? "another meal";
    return refuse(409, `${name} is already planned then. Reload to replace it`);
  }

  const res = await planMeals(db, userId, [{ date, meal_type, recipe_id }]);
  if ("error" in res) return refuse(500, res.error ?? "the plan was not saved");
  const meal = res.meals[0];
  return meal ? { ok: true, data: meal } : refuse(500, "the plan was not saved");
}

/** Take a meal off the plan. An eaten one stays: its meal_log row points at it. */
export async function removePlan(
  db: SupabaseClient,
  userId: string,
  id: unknown,
): Promise<PlanWriteResult<{ id: string }>> {
  if (typeof id !== "string" || !id) return refuse(400, "id is required");
  const { data, error } = await db
    .from("meal_plans")
    .delete()
    .eq("id", id)
    .eq("user_id", userId)
    .neq("status", "eaten")
    .select("id")
    .maybeSingle();
  if (error) return refuse(500, error.message);
  return data ? { ok: true, data } : refuse(404, "it is no longer on the plan, or was eaten");
}
