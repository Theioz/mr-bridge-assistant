import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { todayString } from "@/lib/timezone";
import { JOB_COLUMNS, newJob } from "@/lib/jobs/jobs";
import { z } from "zod";
import { failed, readBody } from "@/lib/api/request";

/**
 * Add a role to the tracker by hand: { company, title, url?, status?, fit?, level?, notes?, ... }.
 * Status defaults to to_apply. The session client's RLS scopes the row to the signed-in user.
 */
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // The fields are checked by lib/jobs/jobs.ts, which has its own tests.
  const body = await readBody(req, z.record(z.string(), z.unknown()));
  if (body instanceof Response) return body;

  let row;
  try {
    row = newJob(body, todayString());
  } catch (err) {
    return failed("POST /api/jobs", err, "Failed to add that role");
  }

  const { data, error } = await supabase
    .from("jobs")
    .insert({ ...row, user_id: user.id })
    .select(JOB_COLUMNS)
    .single();
  if (error) {
    // 23505 = the posting url is already tracked or was seen by Job Scout
    if (error.code === "23505")
      return NextResponse.json({ error: "That posting is already in Jobs" }, { status: 409 });
    return failed("POST /api/jobs", error, "Failed to add that role");
  }
  return NextResponse.json({ job: data });
}
