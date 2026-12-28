import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { syncOura } from "@/lib/sync/oura";
import { failed } from "@/lib/api/request";

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const db = createServiceClient();
    const result = await syncOura(db, user.id);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return failed("POST /api/sync/oura", err, "Sync failed");
  }
}
