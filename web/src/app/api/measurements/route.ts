import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { todayString } from "@/lib/timezone";
import { logMeasurement } from "@/lib/tools/program-actions";
import { z } from "zod";
import { failed, readBody } from "@/lib/api/request";
import { logDate } from "@/lib/api/schemas";

// The bounds are the column's CHECK, repeated so that a slip is a 400 with a reason.
const WAIST = "waist must be between 15 and 80 inches";
const Body = z.object({
  waist_in: z.number({ error: WAIST }).gt(15, WAIST).lt(80, WAIST),
  date: logDate,
});

/** Save a waist measurement in inches. One per day: a second one that day replaces the first. */
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, Body);
  if (body instanceof Response) return body;

  const res = await logMeasurement(supabase, user.id, todayString(), body);
  if (!res.ok) {
    return failed("POST /api/measurements", new Error(res.error), "Failed to save");
  }
  return NextResponse.json({ measurement: res.measurement }, { status: 201 });
}
