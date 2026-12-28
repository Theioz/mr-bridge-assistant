import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { deleteItem, updateItem } from "@/lib/nutrition/inventory";
import { failed, readBody } from "@/lib/api/request";
import { inventoryItem } from "@/lib/api/schemas";

/**
 * Edit an item: draw its quantity down as it's used, move it fridge->freezer when frozen,
 * fix an expiry or a note. Only the supplied fields change.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, inventoryItem.partial());
  if (body instanceof Response) return body;

  try {
    const db = createServiceClient();
    const item = await updateItem(db, user.id, id, body);
    return NextResponse.json({ item });
  } catch (err) {
    return failed("PATCH /api/inventory/[id]", err, "Failed to update item");
  }
}

/** Used up or tossed — remove it. */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const db = createServiceClient();
    await deleteItem(db, user.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return failed("DELETE /api/inventory/[id]", err, "Failed to remove item");
  }
}
