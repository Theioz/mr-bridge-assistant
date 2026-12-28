import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { createItem, listInventory } from "@/lib/nutrition/inventory";
import { failed, readBody } from "@/lib/api/request";
import { inventoryItem } from "@/lib/api/schemas";

/** What's in the kitchen: raw ingredients on hand, by location, soonest-to-expire first. */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const db = createServiceClient();
    return NextResponse.json({ items: await listInventory(db, user.id) });
  } catch (err) {
    return failed("GET /api/inventory", err, "Failed to load inventory");
  }
}

/** Add an item to the kitchen. Name is required; everything else is optional. */
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, inventoryItem);
  if (body instanceof Response) return body;

  try {
    const db = createServiceClient();
    const item = await createItem(db, user.id, body);
    return NextResponse.json({ item });
  } catch (err) {
    return failed("POST /api/inventory", err, "Failed to add item");
  }
}
