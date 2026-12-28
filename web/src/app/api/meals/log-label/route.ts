import { createClient } from "@/lib/supabase/server";
import { findPackagedFoodsByIds, priceLabelServing } from "@/lib/nutrition/packaged-foods";
import { z } from "zod";
import { failed, readBody } from "@/lib/api/request";
import { id, logDate, mealType, optionalText } from "@/lib/api/schemas";

/**
 * Log an amount of a catalog product (#722).
 *
 * The client sends WHAT and HOW MUCH; the server prices it off the stored label. It never accepts
 * macros from the client, for the same reason the USDA path takes numbers only from data: the
 * total in the log should be reproducible from the row and the label, not from whatever a form
 * happened to hold.
 */
const Body = z.object({
  packaged_food_id: id("packaged_food_id"),
  qty: z.coerce.number({ error: "qty must be a number > 0" }).positive("qty must be a number > 0"),
  unit: optionalText.transform((u) => u ?? "g"),
  meal_type: mealType,
  date: logDate,
  confirmed_state: z.string().nullish(),
});

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, Body);
  if (body instanceof Response) return body;

  const { qty, unit } = body;

  let row;
  try {
    row = (await findPackagedFoodsByIds(supabase, user.id, [body.packaged_food_id])).get(
      body.packaged_food_id,
    );
  } catch (err) {
    return failed("POST /api/meals/log-label", err, "Failed to read the catalog");
  }
  if (!row) return Response.json({ error: "product not found in the catalog" }, { status: 404 });

  const priced = priceLabelServing(row, qty, unit, body.confirmed_state ?? null);
  if ("refused" in priced) return Response.json({ error: priced.refused }, { status: 400 });

  const { grams, basis, exact, ...macros } = priced;
  const { data, error } = await supabase
    .from("meal_log")
    .insert({
      user_id: user.id,
      meal_type: body.meal_type,
      date: body.date,
      notes: `${row.brand} ${row.product} — ${qty} ${unit} (${grams} g)`,
      ...macros,
      source: "label",
      // The working, so the row can be re-derived and audited: which label, how many grams, how.
      metadata: {
        packaged_food_id: row.id,
        qty,
        unit,
        grams,
        basis,
        exact_portion: exact,
        prep_state: row.prep_state,
        label_photographed_on: row.label_photographed_on,
      },
    })
    .select()
    .single();

  if (error) {
    return failed("POST /api/meals/log-label", error, "Failed to log that");
  }
  return Response.json(data, { status: 201 });
}
