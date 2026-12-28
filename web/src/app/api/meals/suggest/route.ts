import { createClient } from "@/lib/supabase/server";
import { profileMap } from "@/lib/profile-map";
import { createServiceClient } from "@/lib/supabase/service";
import { suggestMeals, type SavedRecipe } from "@/lib/nutrition/suggest";
import { z } from "zod";
import { failed, readBody } from "@/lib/api/request";

/**
 * Meal suggestions. Was a single claude-sonnet call that picked the dishes AND
 * invented their calorie counts (#476).
 *
 * Now split by competence: saved recipes are matched deterministically on
 * ingredient overlap, the local model proposes new dishes (the one genuinely
 * creative part), and USDA computes the macros for both — through the same
 * pipeline used when you actually log a meal. So a suggestion's numbers now agree
 * with what you'd get after eating it, which was never guaranteed before.
 */

const goal = z.number().nullable();
const Body = z.object({
  ingredients: z
    .string({ error: "ingredients is required" })
    .trim()
    .min(1, "ingredients is required"),
  todayMacros: z.object({
    calories: z.number(),
    protein_g: z.number(),
    carbs_g: z.number(),
    fat_g: z.number(),
  }),
  goals: z.object({ calories: goal, protein_g: goal, carbs_g: goal, fat_g: goal }),
});

export async function POST(req: Request) {
  const serverClient = await createClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const userId = user.id;

  const body = await readBody(req, Body);
  if (body instanceof Response) return body;

  const supabase = createServiceClient();

  const [{ data: savedRecipes }, { data: profileRows }] = await Promise.all([
    supabase
      .from("recipes")
      .select("id, name, cuisine, ingredients, tags")
      .eq("user_id", userId)
      .order("name"),
    supabase.from("profile").select("key, value").eq("user_id", userId),
  ]);

  const profile = profileMap(profileRows);

  const dietary = [
    profile["dietary_preferences"],
    profile["dietary_restrictions"],
    profile["cuisine_preferences"],
  ]
    .filter(Boolean)
    .join("; ");

  // What's left in today's budget. A null goal means "not set" — don't invent one.
  const remaining = {
    calories:
      body.goals.calories != null
        ? Math.max(0, body.goals.calories - body.todayMacros.calories)
        : null,
    protein_g:
      body.goals.protein_g != null
        ? Math.max(0, body.goals.protein_g - body.todayMacros.protein_g)
        : null,
    carbs_g:
      body.goals.carbs_g != null
        ? Math.max(0, body.goals.carbs_g - body.todayMacros.carbs_g)
        : null,
    fat_g: body.goals.fat_g != null ? Math.max(0, body.goals.fat_g - body.todayMacros.fat_g) : null,
  };

  try {
    const suggestions = await suggestMeals({
      ingredients: body.ingredients,
      budget: remaining,
      savedRecipes: (savedRecipes ?? []) as SavedRecipe[],
      dietary,
      limit: 3,
    });

    if (suggestions.length === 0) {
      return Response.json(
        { error: "Could not build a suggestion from those ingredients. Try listing a few more." },
        { status: 422 },
      );
    }

    return Response.json({ suggestions });
  } catch (err) {
    return failed("POST /api/meals/suggest", err, "Failed to generate suggestions");
  }
}
