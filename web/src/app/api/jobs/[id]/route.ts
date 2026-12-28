import { NextRequest, NextResponse } from "next/server";
import type { Update } from "@/lib/supabase/types";
import { createClient } from "@/lib/supabase/server";
import { todayString } from "@/lib/timezone";
import { feedbackUpdate, JOB_COLUMNS, trackerPatch } from "@/lib/jobs/jobs";
import { z } from "zod";
import { failed, readBody } from "@/lib/api/request";
import { InputError } from "@/lib/input-error";

/**
 * Edit one role. Two kinds of body, both may be sent at once:
 *   - Job Scout feedback: { feedback: "want" | "not_for_me" | "wrong_reason" | null, note? } —
 *     re-queues the row for tomorrow's inbox (feedback_sent_at -> null).
 *   - Tracker fields: { status?, fit?, level?, notes?, date_applied?, date_rejected?, ... } —
 *     moving to applied/rejected stamps today's date when none is set.
 * The session client's RLS scopes the row to the signed-in user.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, z.record(z.string(), z.unknown()));
  if (body instanceof Response) return body;

  const { data: existing, error: readError } = await supabase
    .from("jobs")
    .select("date_applied, date_rejected")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (readError) {
    return failed("PATCH /api/jobs/[id]", readError, "Failed to load that role");
  }
  if (!existing) return NextResponse.json({ error: "Job not found" }, { status: 404 });

  let update: Update<"jobs"> = {};
  try {
    const { feedback, note, ...rest } = body;
    if ("feedback" in body)
      update = { ...feedbackUpdate({ feedback, note }, new Date().toISOString()) };
    if (Object.keys(rest).length)
      update = { ...update, ...trackerPatch(rest, existing, todayString()) };
    if (!Object.keys(update).length) throw new InputError("Nothing to update");
  } catch (err) {
    return failed("PATCH /api/jobs/[id]", err, "Failed to save that role");
  }

  const { data, error } = await supabase
    .from("jobs")
    .update(update)
    .eq("id", id)
    .eq("user_id", user.id)
    .select(JOB_COLUMNS)
    .maybeSingle();
  if (error) {
    if (error.code === "23505")
      return NextResponse.json(
        { error: "Another role already has that posting url" },
        { status: 409 },
      );
    return failed("PATCH /api/jobs/[id]", error, "Failed to save that role");
  }
  return NextResponse.json({ job: data });
}
