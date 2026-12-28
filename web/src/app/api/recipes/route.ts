import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { resolveRecipeMacros } from "@/lib/nutrition/recipe-macros";
import { parseIngredientRows, parseStepRows } from "@/lib/nutrition/recipe-structured";
import { z } from "zod";
import { failed, readBody } from "@/lib/api/request";
import { optionalText, optionalUnknown } from "@/lib/api/schemas";

const Body = z.object({
  name: z.string({ error: "name is required" }).trim().min(1, "name is required"),
  ingredients: optionalText,
  instructions: optionalText,
  // Checked row by row in lib/nutrition/recipe-structured.ts.
  ingredients_json: optionalUnknown,
  steps_json: optionalUnknown,
  tags: z.array(z.string()).nullish(),
  resolve: z.boolean().optional(),
  link_plan_id: z.string().optional(),
});

/**
 * Create a recipe — and, when asked, resolve its macros and adopt a planned meal in one call.
 *
 * This is the "turn a freeform plan into a real recipe" path. A plan like "Tilapia x2 + rice"
 * carries no amounts and no macros: it's just text, so nothing can say how much tilapia or how
 * much rice. Writing the amounts once as a recipe fixes that permanently — the recipe owns
 * USDA-derived macros, and the plan that points at it becomes one-tap loggable.
 *
 * `resolve` runs the ingredient text through the same USDA pipeline the meal logger uses
 * (local model identifies foods, USDA supplies grams). It can fail on ingredients too vague to
 * match — that is not fatal here: the recipe is still saved with its text, just without macros,
 * and the caller is told so it can ask the user to tighten the amounts.
 */
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, Body);
  if (body instanceof Response) return body;

  const { name, ingredients } = body;

  // Validated before the insert so a malformed payload is a 400 rather than a stored row that
  // silently drops ingredients out of a macro total later.
  let ingredientsJson, stepsJson;
  try {
    ingredientsJson = parseIngredientRows(body.ingredients_json);
    stepsJson = parseStepRows(body.steps_json);
  } catch (e) {
    return failed("POST /api/recipes", e, "Failed to create recipe");
  }
  // Structured counts as having something to resolve, same as ingredient text.
  const resolvable = !!ingredientsJson?.length || !!ingredients;

  try {
    const db = createServiceClient();
    const { data: recipe, error } = await db
      .from("recipes")
      .insert({
        user_id: user.id,
        name,
        ingredients,
        instructions: body.instructions,
        ingredients_json: ingredientsJson,
        steps_json: stepsJson,
        tags: body.tags ?? null,
      })
      .select("id, name")
      .single();
    if (error) throw new Error(error.message);

    // Resolve macros if asked and there is ingredient text to resolve. A failure here leaves
    // the recipe intact (text saved, macros null) rather than losing the user's input.
    let macrosResolved = false;
    let macrosError: string | null = null;
    if (body.resolve && resolvable) {
      try {
        await resolveRecipeMacros(db, user.id, recipe.id);
        macrosResolved = true;
      } catch (e) {
        macrosError = e instanceof Error ? e.message : "Could not resolve macros";
      }
    }

    // Adopt a planned meal, if one was named. Guard the one-source rule: a plan already backed
    // by a cook (leftovers) must not also point at a recipe.
    if (body.link_plan_id) {
      const { error: linkErr } = await db
        .from("meal_plans")
        .update({ recipe_id: recipe.id, updated_at: new Date().toISOString() })
        .eq("id", body.link_plan_id)
        .eq("user_id", user.id)
        .is("cook_id", null);
      if (linkErr) throw new Error(`recipe saved, but linking the plan failed: ${linkErr.message}`);
    }

    return NextResponse.json({ recipe, macrosResolved, macrosError });
  } catch (err) {
    return failed("POST /api/recipes", err, "Failed to create recipe");
  }
}
