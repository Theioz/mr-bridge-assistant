import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { eatFromCook, eatFromRecipe } from "@/lib/nutrition/cooks";
import { z } from "zod";
import { failed, readBody } from "@/lib/api/request";
import { logDate, mealType, origin } from "@/lib/api/schemas";

const Body = z
  .object({
    cook_id: z.string().nullish(),
    recipe_id: z.string().nullish(),
    portions: z.number().optional(),
    meal_type: mealType.optional(),
    date: logDate.optional(),
    meal_plan_id: z.string().nullish(),
    notes: z.string().optional(),
    origin,
  })
  .refine((b) => b.cook_id || b.recipe_id, "cook_id or recipe_id is required");

/**
 * "I ate this." One tap: the macros are already known, so there is no photo, no local model
 * and no USDA round trip. Writes meal_log, draws the portion down off the cook, and marks
 * the plan satisfied if one was given.
 *
 * This route is the entire reason the cooks model exists. Every prepped meal previously cost
 * a photo -> parse -> USDA cycle; three of those a day is what made meal logging stop.
 *
 * Two ways in, both landing in meal_log with USDA-derived macros:
 *   cook_id    — eat a portion of food that already exists (leftovers). No cooking.
 *   recipe_id  — eat a recipe-backed planned meal: cook it (one tap), then eat a portion,
 *                the surplus becoming leftovers. This is what lets a recipe-backed plan log
 *                macros at all; before it, "Ate it" on such a plan recorded a status and no
 *                numbers, so eating to plan and eating nothing looked the same in the totals.
 */
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, Body);
  if (body instanceof Response) return body;

  try {
    const db = createServiceClient();
    const result = body.cook_id
      ? await eatFromCook(db, user.id, {
          cookId: body.cook_id,
          portions: body.portions,
          mealType: body.meal_type,
          date: body.date,
          mealPlanId: body.meal_plan_id ?? null,
          notes: body.notes,
          origin: body.origin ?? null,
        })
      : await eatFromRecipe(db, user.id, {
          recipeId: body.recipe_id!,
          portionsEaten: body.portions,
          mealType: body.meal_type,
          date: body.date,
          mealPlanId: body.meal_plan_id ?? null,
          notes: body.notes,
          origin: body.origin ?? null,
        });
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    // "Only 1 portion left" and "resolve macros first" are InputErrors: normal, not faults.
    return failed("POST /api/meals/eat", err, "Failed to log meal");
  }
}
