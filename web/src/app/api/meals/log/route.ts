import { recordPick } from "@/lib/nutrition/pick-cache";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";
import { failed, readBody } from "@/lib/api/request";
import {
  amount,
  id,
  logDate,
  mealType,
  optionalText,
  optionalUnknown,
  origin,
} from "@/lib/api/schemas";

const macros = {
  calories: amount,
  protein_g: amount,
  carbs_g: amount,
  fat_g: amount,
  fiber_g: amount,
  sugar_g: amount,
};

const NewMeal = z.object({
  meal_type: mealType,
  notes: z.string().nullish(),
  user_context: optionalText.pipe(
    z.string().max(500, "user_context must be ≤ 500 characters").nullable(),
  ),
  date: logDate,
  ...macros,
  sodium_mg: amount,
  source: z.string().default("manual"),
  /** Where the food came from (meal_log.origin). Omitted = unknown. */
  origin,
  count: z.number().optional(),
  /**
   * The USDA records this meal was actually priced from, as shown in the review step.
   *
   * This is the CONFIRMATION signal for the food-name memo. The estimator no longer memoises
   * its own picks: asked to match "oyster" it chose *Mushrooms, oyster, raw* — confidently —
   * and pinning that made the mushroom permanent for every later meal, with the pin then
   * skipping the model so nothing could revisit it. Logging is the point where a human has
   * seen the item and accepted it, so that is where a pin is earned.
   *
   * Not checked here: a malformed pick must never cost someone their meal.
   */
  picks: optionalUnknown,
});

const MealEdit = z.object({
  id: id(),
  notes: z.string().nullish(),
  meal_type: mealType.optional(),
  ...macros,
});

const MealRef = z.object({ id: id() });

/** Cap on how many pins one log request may write. A meal is a plate, not a catalogue. */
const MAX_PICKS = 30;

/**
 * Pin the foods the user just accepted. Fire-and-forget and fully guarded: a meal is logged
 * whether or not the memo takes, and a malformed `picks` must never cost someone their meal.
 */
function rememberAcceptedPicks(picks: unknown) {
  if (!Array.isArray(picks)) return;

  const seen = new Set<string>();
  for (const p of picks.slice(0, MAX_PICKS)) {
    const query = typeof p?.query === "string" ? p.query.trim() : "";
    const fdcId = Number(p?.fdc_id);
    if (!query || !Number.isInteger(fdcId) || fdcId <= 0) continue;
    if (seen.has(query)) continue;
    seen.add(query);
    void recordPick(query, fdcId, typeof p.description === "string" ? p.description : query);
  }
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, NewMeal);
  if (body instanceof Response) return body;

  const count = body.count && body.count > 1 ? Math.round(body.count) : 1;

  const rowBase = {
    user_id: user.id,
    meal_type: body.meal_type,
    notes: body.notes ?? null,
    user_context: body.user_context,
    date: body.date,
    calories: body.calories ?? null,
    protein_g: body.protein_g ?? null,
    carbs_g: body.carbs_g ?? null,
    fat_g: body.fat_g ?? null,
    fiber_g: body.fiber_g ?? null,
    sugar_g: body.sugar_g ?? null,
    sodium_mg: body.sodium_mg ?? null,
    source: body.source,
    // Spread only when given, so a client that never sends origin writes exactly what it did before.
    ...(body.origin ? { origin: body.origin } : {}),
  };

  if (count === 1) {
    const { data, error } = await supabase.from("meal_log").insert(rowBase).select().single();

    if (error) {
      return failed("POST /api/meals/log", error, "Failed to log that meal");
    }

    // Only after the row actually landed — a failed log is not an accepted food.
    rememberAcceptedPicks(body.picks);

    return Response.json(data, { status: 201 });
  }

  const rows = Array.from({ length: count }, () => ({ ...rowBase }));
  const { data, error } = await supabase.from("meal_log").insert(rows).select();

  if (error) {
    return failed("POST /api/meals/log", error, "Failed to log that meal");
  }

  rememberAcceptedPicks(body.picks);

  return Response.json({ count: data?.length ?? count }, { status: 201 });
}

export async function PATCH(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, MealEdit);
  if (body instanceof Response) return body;

  const { id: mealId, ...updates } = body;
  const { data, error } = await supabase
    .from("meal_log")
    .update(updates)
    .eq("id", mealId)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json(data);
}

export async function DELETE(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, MealRef);
  if (body instanceof Response) return body;

  const { data, error } = await supabase
    .from("meal_log")
    .delete()
    .eq("id", body.id)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!data) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ ok: true });
}
