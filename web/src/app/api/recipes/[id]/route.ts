import { NextRequest, NextResponse } from "next/server";
import type { Update } from "@/lib/supabase/types";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { resolveRecipeMacros } from "@/lib/nutrition/recipe-macros";
import { parseIngredientRows, parseStepRows } from "@/lib/nutrition/recipe-structured";
import { z } from "zod";
import { failed, readBody } from "@/lib/api/request";
import { optionalText, optionalUnknown } from "@/lib/api/schemas";

const PORTIONS = "typical_portions must be a positive integer or null";
const Body = z.object({
  name: z.string().trim().min(1, "name cannot be empty").optional(),
  cuisine: optionalText.optional(),
  ingredients: optionalText.optional(),
  instructions: optionalText.optional(),
  // Checked row by row in lib/nutrition/recipe-structured.ts.
  ingredients_json: optionalUnknown,
  steps_json: optionalUnknown,
  tags: z.array(z.string()).nullish(),
  typical_portions: z.number({ error: PORTIONS }).int(PORTIONS).min(1, PORTIONS).nullish(),
});

/**
 * Edit a recipe — the write side of the structured editor.
 *
 * Only the fields present in the body are touched, so the editor can save an ingredient list
 * without having to round-trip (and risk clobbering) the name, tags or macros.
 *
 * Editing ingredients invalidates the macros by definition: the stored totals describe the OLD
 * list. Leaving them in place would leave a plate of food wearing yesterday's numbers, which is
 * the exact failure the macro audit trail exists to prevent — so a change to either ingredient
 * column triggers a re-resolve, and if that fails the macros are cleared rather than left stale.
 */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, Body);
  if (body instanceof Response) return body;

  const patch: Update<"recipes"> = {};
  let touchedIngredients = false;

  if (body.name !== undefined) patch.name = body.name;
  if ("cuisine" in body) patch.cuisine = body.cuisine;
  if ("tags" in body) patch.tags = body.tags ?? null;
  if ("instructions" in body) patch.instructions = body.instructions;
  if ("typical_portions" in body) patch.typical_portions = body.typical_portions ?? null;

  try {
    if ("ingredients_json" in body) {
      patch.ingredients_json = parseIngredientRows(body.ingredients_json);
      touchedIngredients = true;
    }
    if ("steps_json" in body) patch.steps_json = parseStepRows(body.steps_json);
  } catch (e) {
    return failed("PATCH /api/recipes/[id]", e, "Failed to update recipe");
  }
  if ("ingredients" in body) {
    patch.ingredients = body.ingredients;
    touchedIngredients = true;
  }

  if (!Object.keys(patch).length)
    return NextResponse.json({ error: "nothing to update" }, { status: 400 });

  try {
    const db = createServiceClient();
    const { data: recipe, error } = await db
      .from("recipes")
      .update(patch)
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id, name")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!recipe) return NextResponse.json({ error: "Recipe not found" }, { status: 404 });

    let macrosResolved = false;
    let macrosError: string | null = null;
    if (touchedIngredients) {
      try {
        const resolved = await resolveRecipeMacros(db, user.id, id);
        macrosResolved = resolved !== null;
      } catch (e) {
        macrosError = e instanceof Error ? e.message : "Could not resolve macros";
        // Stale macros are worse than absent ones: absent shows "not resolved yet", stale shows a
        // confident number for food that is no longer the recipe.
        const { error: clearError } = await db
          .from("recipes")
          .update({ macros_confidence: null, macros_computed_at: null })
          .eq("id", id)
          .eq("user_id", user.id);
        if (clearError)
          macrosError += ` (and the old macros are still showing: ${clearError.message})`;
      }
    }

    return NextResponse.json({ recipe, macrosResolved, macrosError });
  } catch (err) {
    return failed("PATCH /api/recipes/[id]", err, "Failed to update recipe");
  }
}
