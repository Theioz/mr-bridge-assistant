import { recordPick } from "@/lib/nutrition/pick-cache";
import type { Update } from "@/lib/supabase/types";
import { createClient } from "@/lib/supabase/server";
import { todayString } from "@/lib/timezone";
import { parseLogDate } from "@/lib/log-date";
import { parseOrigin } from "@/lib/nutrition/origin";

interface MealLogBody {
  meal_type: "breakfast" | "lunch" | "dinner" | "snack";
  notes?: string;
  user_context?: string;
  date?: string;
  calories?: number;
  protein_g?: number;
  carbs_g?: number;
  fat_g?: number;
  fiber_g?: number | null;
  sugar_g?: number | null;
  sodium_mg?: number;
  source?: string;
  /** Where the food came from (meal_log.origin). Omitted = unknown. */
  origin?: string;
  count?: number;
  /**
   * The USDA records this meal was actually priced from, as shown in the review step.
   *
   * This is the CONFIRMATION signal for the food-name memo. The estimator no longer memoises
   * its own picks: asked to match "oyster" it chose *Mushrooms, oyster, raw* — confidently —
   * and pinning that made the mushroom permanent for every later meal, with the pin then
   * skipping the model so nothing could revisit it. Logging is the point where a human has
   * seen the item and accepted it, so that is where a pin is earned.
   */
  picks?: { query: string; fdc_id: number; description?: string }[];
}

/** Cap on how many pins one log request may write. A meal is a plate, not a catalogue. */
const MAX_PICKS = 30;

/**
 * Pin the foods the user just accepted. Fire-and-forget and fully guarded: a meal is logged
 * whether or not the memo takes, and a malformed `picks` must never cost someone their meal.
 */
function rememberAcceptedPicks(picks: MealLogBody["picks"]) {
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
  let body: MealLogBody;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const validTypes = ["breakfast", "lunch", "dinner", "snack"];
  if (!body.meal_type || !validTypes.includes(body.meal_type)) {
    return Response.json(
      { error: "meal_type must be breakfast, lunch, dinner, or snack" },
      { status: 400 },
    );
  }

  if (typeof body.user_context === "string" && body.user_context.length > 500) {
    return Response.json({ error: "user_context must be ≤ 500 characters" }, { status: 400 });
  }

  const origin = parseOrigin(body.origin);
  if (!origin.ok) return Response.json({ error: origin.error }, { status: 400 });

  const logDate = parseLogDate(body.date, todayString());
  if (!logDate.ok) return Response.json({ error: logDate.error }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const count = typeof body.count === "number" && body.count > 1 ? Math.round(body.count) : 1;

  const rowBase = {
    user_id: user.id,
    meal_type: body.meal_type,
    notes: body.notes ?? null,
    user_context: body.user_context?.trim() || null,
    date: logDate.date,
    calories: body.calories ?? null,
    protein_g: body.protein_g ?? null,
    carbs_g: body.carbs_g ?? null,
    fat_g: body.fat_g ?? null,
    fiber_g: body.fiber_g ?? null,
    sugar_g: body.sugar_g ?? null,
    sodium_mg: body.sodium_mg ?? null,
    source: body.source ?? "manual",
    // Spread only when given, so a client that never sends origin writes exactly what it did before.
    ...(origin.origin ? { origin: origin.origin } : {}),
  };

  if (count === 1) {
    const { data, error } = await supabase.from("meal_log").insert(rowBase).select().single();

    if (error) {
      console.error("[meals/log] Supabase error:", error);
      return Response.json({ error: error.message }, { status: 500 });
    }

    // Only after the row actually landed — a failed log is not an accepted food.
    rememberAcceptedPicks(body.picks);

    return Response.json(data, { status: 201 });
  }

  const rows = Array.from({ length: count }, () => ({ ...rowBase }));
  const { data, error } = await supabase.from("meal_log").insert(rows).select();

  if (error) {
    console.error("[meals/log] Supabase error:", error);
    return Response.json({ error: error.message }, { status: 500 });
  }

  rememberAcceptedPicks(body.picks);

  return Response.json({ count: data?.length ?? count }, { status: 201 });
}

interface MealLogPatchBody {
  id: string;
  notes?: string;
  user_context?: string;
  meal_type?: "breakfast" | "lunch" | "dinner" | "snack";
  calories?: number | null;
  protein_g?: number | null;
  carbs_g?: number | null;
  fat_g?: number | null;
  fiber_g?: number | null;
  sugar_g?: number | null;
}

export async function PATCH(req: Request) {
  let body: MealLogPatchBody;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.id) return Response.json({ error: "id is required" }, { status: 400 });

  const validTypes = ["breakfast", "lunch", "dinner", "snack"];
  if (body.meal_type && !validTypes.includes(body.meal_type)) {
    return Response.json({ error: "Invalid meal_type" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const updates: Update<"meal_log"> = {};
  if (body.notes !== undefined) updates.notes = body.notes;
  if (body.meal_type !== undefined) updates.meal_type = body.meal_type;
  if (body.calories !== undefined) updates.calories = body.calories;
  if (body.protein_g !== undefined) updates.protein_g = body.protein_g;
  if (body.carbs_g !== undefined) updates.carbs_g = body.carbs_g;
  if (body.fat_g !== undefined) updates.fat_g = body.fat_g;
  if (body.fiber_g !== undefined) updates.fiber_g = body.fiber_g;
  if (body.sugar_g !== undefined) updates.sugar_g = body.sugar_g;

  const { data, error } = await supabase
    .from("meal_log")
    .update(updates)
    .eq("id", body.id)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json(data);
}

interface MealLogDeleteBody {
  id: string;
}

export async function DELETE(req: Request) {
  let body: MealLogDeleteBody;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.id) return Response.json({ error: "id is required" }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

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
