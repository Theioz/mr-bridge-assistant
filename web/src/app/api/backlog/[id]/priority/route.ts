import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";
import { readBody } from "@/lib/api/request";

type Params = Promise<{ id: string }>;

const Body = z.object({ priority: z.number({ error: "priority must be a number" }).int() });

export async function PATCH(req: NextRequest, { params }: { params: Params }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, Body);
  if (body instanceof Response) return body;
  const { priority } = body;

  const { data, error } = await supabase
    .from("backlog_items")
    .update({ priority })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id, priority")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(data);
}
