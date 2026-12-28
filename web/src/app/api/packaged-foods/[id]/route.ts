import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import {
  deletePackagedFood,
  parsePackagedFoodInput,
  PackagedFoodInputError,
  updatePackagedFood,
} from "@/lib/nutrition/packaged-foods";
import { z } from "zod";
import { failed, readBody } from "@/lib/api/request";

/**
 * Replace a product's entry. The body is the WHOLE entry, panel included — see
 * `parsePackagedFoodInput` on why there is no partial update of a label.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, z.unknown());
  if (body instanceof Response) return body;

  try {
    const db = createServiceClient();
    const food = await updatePackagedFood(db, user.id, id, parsePackagedFoodInput(body));
    return NextResponse.json({ food });
  } catch (err) {
    return failed("PATCH /api/packaged-foods/[id]", err, "Failed to update the product");
  }
}

/** Remove a product. Refused (409) while a recipe line still pins it. */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const db = createServiceClient();
    await deletePackagedFood(db, user.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof PackagedFoodInputError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    return failed("DELETE /api/packaged-foods/[id]", err, "Failed to remove the product");
  }
}
