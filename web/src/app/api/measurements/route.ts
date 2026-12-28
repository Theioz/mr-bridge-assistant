import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { parseLogDate } from "@/lib/log-date";
import { todayString } from "@/lib/timezone";
import { logMeasurement } from "@/lib/tools/program-actions";

/** Save a waist measurement in inches. One per day: a second one that day replaces the first. */
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as {
    waist_in?: unknown;
    date?: unknown;
  } | null;
  // The bounds are the column's CHECK, repeated so that a slip is a 400 with a reason.
  if (typeof body?.waist_in !== "number" || !(body.waist_in > 15 && body.waist_in < 80)) {
    return NextResponse.json({ error: "waist must be between 15 and 80 inches" }, { status: 400 });
  }
  const today = todayString();
  const day = parseLogDate(body.date, today);
  if (!day.ok) return NextResponse.json({ error: day.error }, { status: 400 });

  const res = await logMeasurement(supabase, user.id, today, {
    date: day.date,
    waist_in: body.waist_in,
  });
  if (!res.ok) {
    console.error("[POST /api/measurements]", res.error);
    return NextResponse.json({ error: res.error }, { status: 500 });
  }
  return NextResponse.json({ measurement: res.measurement }, { status: 201 });
}
