import { NextRequest, NextResponse } from "next/server";
import type { Update } from "@/lib/supabase/types";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";
import { readBody } from "@/lib/api/request";
import { BACKLOG_STATUSES, optionalDay, rating } from "@/lib/api/schemas";

type Params = Promise<{ id: string }>;

export async function GET(_req: NextRequest, { params }: { params: Params }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: item, error } = await supabase
    .from("backlog_items")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error || !item) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data: sessions } = await supabase
    .from("backlog_sessions")
    .select("*")
    .eq("item_id", id)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  return NextResponse.json({ ...item, sessions: sessions ?? [] });
}

// Unknown fields are dropped, so what is listed here is what the page can change.
const Edit = z
  .object({
    title: z.string().trim().min(1, "title cannot be blank"),
    creator: z.string().nullable(),
    release_date: optionalDay("release_date"),
    description: z.string().nullable(),
    cover_url: z.string().nullable(),
    status: z.enum(BACKLOG_STATUSES),
    priority: z.number().int(),
    rating,
    review: z.string().nullable(),
    started_at: z.string().nullable(),
    finished_at: z.string().nullable(),
    metadata: z.record(z.string(), z.unknown()).nullable(),
    // Dismissing a Plex rate prompt (#691). Saving a rating clears it via a DB trigger.
    rate_prompt_at: z.string().nullable(),
  })
  .partial();

export async function PATCH(req: NextRequest, { params }: { params: Params }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, Edit);
  if (body instanceof Response) return body;
  const patch = body as Update<"backlog_items">;

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "No updatable fields provided" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("backlog_items")
    .update(patch)
    .eq("id", id)
    .eq("user_id", user.id)
    .select("*")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(data);
}

export async function DELETE(_req: NextRequest, { params }: { params: Params }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { error } = await supabase
    .from("backlog_items")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return new NextResponse(null, { status: 204 });
}
