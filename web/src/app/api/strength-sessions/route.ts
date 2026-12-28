import { createClient } from "@/lib/supabase/server";
import type { Update } from "@/lib/supabase/types";
import { todayString } from "@/lib/timezone";
import { upsertExercisePRs } from "@/lib/fitness/compute-prs";
import { markPlanCompleted } from "@/lib/fitness/mark-plan-completed";
import { z } from "zod";
import { readBody } from "@/lib/api/request";
import { day, effort } from "@/lib/api/schemas";
import { logError } from "@/lib/log";

const LoggedSet = z.object({
  performed_on: day("performed_on").optional(),
  workout_plan_id: z.string().nullish(),
  exercise_name: z
    .string({ error: "exercise_name is required" })
    .trim()
    .min(1, "exercise_name is required"),
  exercise_order: z.number({ error: "exercise_order must be a number" }),
  set_number: z.number({ error: "set_number must be a number" }),
  weight_kg: z.number().nullish(),
  reps: z.number().nullish(),
  rpe: effort("rpe"),
  notes: z.string().nullish(),
});

// Either identify the session directly, or let it be found/created for a date. The latter is
// what lets the end-of-workout box stand on its own: you can say how a workout felt without
// having logged a single set (no set = no session existed = nowhere to write the note before).
const Recap = z
  .object({
    session_id: z.string().optional(),
    performed_on: day("performed_on").optional(),
    workout_plan_id: z.string().nullish(),
    perceived_effort: effort("perceived_effort"),
    notes: z.string().nullish(),
    completed_at: z.string().optional(),
  })
  .refine((b) => b.session_id || b.performed_on, "session_id or performed_on is required");

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, LoggedSet);
  if (body instanceof Response) return body;

  const performedOn = body.performed_on ?? todayString();

  const { data: existing, error: lookupErr } = await supabase
    .from("strength_sessions")
    .select("id, started_at, workout_plan_id")
    .eq("user_id", user.id)
    .eq("performed_on", performedOn)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (lookupErr) return Response.json({ error: lookupErr.message }, { status: 500 });

  let sessionId: string;
  if (existing) {
    sessionId = existing.id;
  } else {
    const { data: created, error: createErr } = await supabase
      .from("strength_sessions")
      .insert({
        user_id: user.id,
        workout_plan_id: body.workout_plan_id ?? null,
        performed_on: performedOn,
        started_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (createErr || !created) {
      return Response.json(
        { error: createErr?.message ?? "failed to create session" },
        { status: 500 },
      );
    }
    sessionId = created.id;
  }

  const { data: setRow, error: setErr } = await supabase
    .from("strength_session_sets")
    .insert({
      session_id: sessionId,
      exercise_name: body.exercise_name,
      exercise_order: Math.round(body.exercise_order),
      set_number: Math.round(body.set_number),
      weight_kg: body.weight_kg ?? null,
      reps: body.reps ?? null,
      rpe: body.rpe ?? null,
      notes: body.notes ?? null,
    })
    .select()
    .single();

  if (setErr) return Response.json({ error: setErr.message }, { status: 500 });

  // A logged set means the day's plan was done — close the completion loop (#666). The plan id
  // rides on the request; fall back to the existing session's link when the body omits it.
  const planUpdateError = await markPlanCompleted(
    supabase,
    user.id,
    body.workout_plan_id ?? existing?.workout_plan_id ?? null,
  );

  return Response.json(
    {
      session_id: sessionId,
      set: setRow,
      ...(planUpdateError ? { workout_plan_update_error: planUpdateError } : {}),
    },
    { status: 201 },
  );
}

export async function PATCH(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const body = await readBody(req, Recap);
  if (body instanceof Response) return body;

  // Resolve the session. With no session_id, find the one for that date, or create it — so a
  // note can be saved for a workout that was never set-logged. Mirrors the POST create path.
  let sessionId = body.session_id ?? null;
  if (!sessionId) {
    const { data: existing, error: lookupErr } = await supabase
      .from("strength_sessions")
      .select("id")
      .eq("user_id", user.id)
      .eq("performed_on", body.performed_on!)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (lookupErr) return Response.json({ error: lookupErr.message }, { status: 500 });
    if (existing) {
      sessionId = existing.id;
    } else {
      const { data: created, error: createErr } = await supabase
        .from("strength_sessions")
        .insert({
          user_id: user.id,
          workout_plan_id: body.workout_plan_id ?? null,
          performed_on: body.performed_on!,
          started_at: new Date().toISOString(),
        })
        .select("id")
        .single();
      if (createErr || !created) {
        return Response.json(
          { error: createErr?.message ?? "failed to create session" },
          { status: 500 },
        );
      }
      sessionId = created.id;
    }
  }
  if (!sessionId) {
    return Response.json({ error: "Could not resolve session" }, { status: 500 });
  }

  const updates: Update<"strength_sessions"> = {
    completed_at: body.completed_at ?? new Date().toISOString(),
  };
  if (body.perceived_effort !== undefined) updates.perceived_effort = body.perceived_effort;
  if (body.notes !== undefined) updates.notes = body.notes;

  const { data, error } = await supabase
    .from("strength_sessions")
    .update(updates)
    .eq("id", sessionId)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!data) return Response.json({ error: "Session not found" }, { status: 404 });

  // Saving a recap means the workout happened — flip the linked plan to completed (#666). Prefer
  // the session's stored link; fall back to the plan id the recap carried when the session had none.
  const planUpdateError = await markPlanCompleted(
    supabase,
    user.id,
    (data.workout_plan_id as string | null) ?? body.workout_plan_id ?? null,
  );

  // Fire-and-forget PR computation on session completion
  upsertExercisePRs(supabase, user.id, sessionId).catch((err) =>
    logError("PATCH /api/strength-sessions", "PRs not updated", err),
  );

  return Response.json({
    ...data,
    ...(planUpdateError ? { workout_plan_update_error: planUpdateError } : {}),
  });
}

export async function DELETE(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const setId = url.searchParams.get("set_id");
  if (!setId) return Response.json({ error: "set_id query param is required" }, { status: 400 });

  const { error } = await supabase.from("strength_session_sets").delete().eq("id", setId);

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
