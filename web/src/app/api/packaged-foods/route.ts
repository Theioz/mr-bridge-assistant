import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import {
  createPackagedFood,
  listPackagedFoods,
  parsePackagedFoodInput,
} from "@/lib/nutrition/packaged-foods";
import { z } from "zod";
import { failed, readBody } from "@/lib/api/request";

/** The label catalog: every packaged product this kitchen buys, brand then product. */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const db = createServiceClient();
    return NextResponse.json({ foods: await listPackagedFoods(db, user.id) });
  } catch (err) {
    return failed("GET /api/packaged-foods", err, "Failed to load the catalog");
  }
}

/** Add a product from its printed panel (per serving). Stored per 100 g. */
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, z.unknown());
  if (body instanceof Response) return body;

  try {
    const db = createServiceClient();
    const food = await createPackagedFood(db, user.id, parsePackagedFoodInput(body));
    return NextResponse.json({ food }, { status: 201 });
  } catch (err) {
    return failed("POST /api/packaged-foods", err, "Failed to add the product");
  }
}
