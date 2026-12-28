import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { planDraw } from "@/lib/nutrition/inventory-draw";
import { z } from "zod";
import { failed, readBody } from "@/lib/api/request";
import { id } from "@/lib/api/schemas";

const WHOLE = "portions must be a positive whole number";
const Body = z.object({
  recipe_id: id("recipe_id"),
  portions: z.number({ error: WHOLE }).int(WHOLE).min(1, WHOLE),
});

/**
 * "What would cooking this take out of the kitchen?" — READ ONLY.
 *
 * Backs the confirmation step on "Cooked it". Inventory has no second source of truth: if a
 * draw goes to the wrong row, nothing else in the app will ever contradict it, so the amounts
 * are shown before they are applied rather than reported after.
 *
 * The plan returned here is advisory. `POST /api/cooks` re-plans against fresh rows at apply
 * time and answers with what it actually drew — a row can change in the seconds between
 * looking and confirming, and the stored quantity must be the one that was true when written.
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
    const plan = await planDraw(db, user.id, {
      recipeId: body.recipe_id,
      portionsCooked: body.portions,
    });
    return NextResponse.json({ plan });
  } catch (err) {
    return failed("POST /api/cooks/preview", err, "Failed to plan the draw");
  }
}
