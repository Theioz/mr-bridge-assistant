import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { BacklogStatus, MediaType } from "@/lib/types";
import { z } from "zod";
import { readBody } from "@/lib/api/request";
import { BACKLOG_STATUSES, MEDIA_TYPES, optionalDay, rating } from "@/lib/api/schemas";

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") as MediaType | null;
  const status = searchParams.get("status") as BacklogStatus | null;
  const queryText = searchParams.get("q");
  const year = searchParams.get("year");
  const limit = Math.min(Math.max(parseInt(searchParams.get("limit") ?? "50", 10), 1), 100);
  const offset = Math.max(parseInt(searchParams.get("offset") ?? "0", 10), 0);

  let q = supabase
    .from("backlog_items")
    .select("*", { count: "exact" })
    .eq("user_id", user.id)
    .order("priority", { ascending: true })
    .order("created_at", { ascending: false });

  if (type) q = q.eq("media_type", type);
  if (status) q = q.eq("status", status);
  if (queryText) q = q.or(`title.ilike.%${queryText}%,creator.ilike.%${queryText}%`);
  if (year) q = q.gte("release_date", `${year}-01-01`).lte("release_date", `${year}-12-31`);

  q = q.range(offset, offset + limit - 1);

  const { data, count, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ items: data ?? [], total: count ?? 0 });
}

const NewItem = z.object({
  media_type: z.enum(MEDIA_TYPES, { error: "media_type and title are required" }),
  title: z.string({ error: "media_type and title are required" }).trim().min(1),
  creator: z.string().nullish(),
  release_date: optionalDay("release_date"),
  description: z.string().nullish(),
  cover_url: z.string().nullish(),
  external_id: z.string().nullish(),
  external_source: z.string().nullish(),
  metadata: z.record(z.string(), z.unknown()).nullish(),
  status: z.enum(BACKLOG_STATUSES).default("backlog"),
  rating,
  review: z.string().nullish(),
});

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, NewItem);
  if (body instanceof Response) return body;
  const { media_type, external_id, metadata, ...fields } = body;

  // Duplicate check: same external_id + media_type for this user
  if (external_id) {
    const { data: dup } = await supabase
      .from("backlog_items")
      .select("id")
      .eq("user_id", user.id)
      .eq("external_id", external_id)
      .eq("media_type", media_type)
      .maybeSingle();
    if (dup) {
      return NextResponse.json(
        { error: "Already in your collection", existing_id: dup.id },
        { status: 409 },
      );
    }
  }

  // Assign priority = max+1 within (user_id, media_type)
  const { data: maxRow } = await supabase
    .from("backlog_items")
    .select("priority")
    .eq("user_id", user.id)
    .eq("media_type", media_type)
    .order("priority", { ascending: false })
    .limit(1)
    .maybeSingle();

  const priority = (maxRow?.priority ?? -1) + 1;

  const { data, error } = await supabase
    .from("backlog_items")
    .insert({
      user_id: user.id,
      media_type,
      ...fields,
      external_id,
      metadata: metadata ?? null,
      priority,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
