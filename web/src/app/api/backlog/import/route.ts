import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { MediaType } from "@/lib/types";
import { z } from "zod";
import { readBody } from "@/lib/api/request";
import { BACKLOG_STATUSES, MEDIA_TYPES, optionalUnknown, rating } from "@/lib/api/schemas";

// Bulk commit for the CSV import (#690). POST /api/backlog does three round trips per
// item — a duplicate select, a max(priority) select, an insert — which is both ~1500
// queries for a 500-row export and a read-modify-write race on priority. This does the
// whole batch in one duplicate select, one max(priority) select per media_type, and one
// insert.
export const maxDuration = 60;

const MAX_ITEMS = 1000;

const blankIsNull = optionalUnknown.transform((v) =>
  typeof v === "string" && v.trim() ? v : null,
);

const ImportItem = z.object({
  media_type: z.enum(MEDIA_TYPES),
  title: z.string().trim().min(1),
  creator: blankIsNull,
  release_date: blankIsNull,
  description: blankIsNull,
  cover_url: blankIsNull,
  external_id: z.string().trim().min(1),
  external_source: blankIsNull.transform((v) => v ?? "manual"),
  metadata: z
    .record(z.string(), z.unknown())
    .nullish()
    .transform((v) => v ?? null),
  status: z
    .enum(BACKLOG_STATUSES)
    .nullish()
    .transform((v) => v ?? "backlog"),
  rating: rating.transform((v) => v ?? null),
  review: blankIsNull,
  finished_at: blankIsNull,
});
type ImportItem = z.output<typeof ImportItem>;

const Body = z.object({
  items: z
    .array(ImportItem, { error: "items must be an array" })
    .max(MAX_ITEMS, `At most ${MAX_ITEMS} items per request`),
});

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, Body);
  if (body instanceof Response) return body;
  const { items } = body;
  if (items.length === 0) return NextResponse.json({ inserted: [], skipped: [] });

  const key = (i: Pick<ImportItem, "media_type" | "external_id">) =>
    `${i.media_type}:${i.external_id}`;
  const skipped: {
    media_type: MediaType;
    external_id: string;
    title: string;
    existing_id?: string;
  }[] = [];

  // Collapse repeats inside the payload before asking the database about them.
  const unique: ImportItem[] = [];
  const claimed = new Set<string>();
  for (const item of items) {
    if (claimed.has(key(item))) {
      skipped.push({
        media_type: item.media_type,
        external_id: item.external_id,
        title: item.title,
      });
      continue;
    }
    claimed.add(key(item));
    unique.push(item);
  }

  // One duplicate query for the whole batch. Re-running the same import lands here and
  // inserts nothing.
  const { data: existingRows, error: existingErr } = await supabase
    .from("backlog_items")
    .select("id, external_id, media_type")
    .eq("user_id", user.id)
    .in("external_id", [...new Set(unique.map((i) => i.external_id))]);
  if (existingErr) return NextResponse.json({ error: existingErr.message }, { status: 500 });

  const existing = new Map<string, string>();
  for (const row of existingRows ?? [])
    existing.set(`${row.media_type}:${row.external_id}`, row.id);

  const toInsert = unique.filter((item) => {
    const existing_id = existing.get(key(item));
    if (existing_id) {
      skipped.push({
        media_type: item.media_type,
        external_id: item.external_id,
        title: item.title,
        existing_id,
      });
      return false;
    }
    return true;
  });

  if (toInsert.length === 0) return NextResponse.json({ inserted: [], skipped });

  // Read the top of each affected stack once, then hand out max+1 … max+n in memory.
  const nextPriority = new Map<MediaType, number>();
  for (const media_type of [...new Set(toInsert.map((i) => i.media_type))]) {
    const { data: maxRow, error } = await supabase
      .from("backlog_items")
      .select("priority")
      .eq("user_id", user.id)
      .eq("media_type", media_type)
      .order("priority", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    nextPriority.set(media_type, (maxRow?.priority ?? -1) + 1);
  }

  const rows = toInsert.map((item) => {
    const priority = nextPriority.get(item.media_type)!;
    nextPriority.set(item.media_type, priority + 1);
    return { ...item, user_id: user.id, priority };
  });

  const { data: inserted, error } = await supabase.from("backlog_items").insert(rows).select("*");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ inserted: inserted ?? [], skipped }, { status: 201 });
}
