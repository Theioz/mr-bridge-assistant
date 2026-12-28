"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

interface Props {
  sessionId: string | null;
  // Used to find-or-create the session when none exists yet, so the box works without any set
  // having been logged. One is required — the session is looked up by date if there's no id.
  performedOn: string;
  workoutPlanId: string | null;
  initialPerceivedEffort: number | null;
  initialNotes: string | null;
  completedAt: string | null;
}

export function EndOfWorkoutRecap({
  sessionId: initialSessionId,
  performedOn,
  workoutPlanId,
  initialPerceivedEffort,
  initialNotes,
  completedAt,
}: Props) {
  const router = useRouter();
  // The id can arrive null (no set logged yet) and get filled in once we save and the server
  // creates the session — hold it in state so a second save updates rather than duplicates.
  const [sessionId, setSessionId] = useState<string | null>(initialSessionId);
  const [effort, setEffort] = useState<number | null>(initialPerceivedEffort);
  const [notes, setNotes] = useState<string>(initialNotes ?? "");
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(completedAt);

  async function save() {
    setErr(null);
    setPending(true);
    try {
      const res = await fetch("/api/strength-sessions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // Prefer the id when we have it; otherwise let the server resolve by date.
          session_id: sessionId ?? undefined,
          performed_on: performedOn,
          workout_plan_id: workoutPlanId,
          perceived_effort: effort,
          notes: notes.trim() === "" ? null : notes,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        setErr(j?.error ?? `Request failed: ${res.status}`);
        return;
      }
      const data = await res.json();
      if (data?.id) setSessionId(data.id);
      setSavedAt(data?.completed_at ?? new Date().toISOString());
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Network error");
    } finally {
      setPending(false);
    }
  }

  return (
    <div
      style={{
        marginTop: 10,
        paddingTop: 10,
        borderTop: "1px dashed var(--color-border)",
      }}
    >
      <p
        className="text-xs uppercase tracking-widest"
        style={{
          fontSize: "var(--t-tiny)",
          fontWeight: 500,
          letterSpacing: "0.07em",
          color: "var(--color-text-faint, var(--color-text-muted))",
          marginBottom: 8,
        }}
      >
        End of workout
      </p>

      <div style={{ marginBottom: 10 }}>
        <label
          style={{
            fontSize: "var(--t-tiny)",
            color: "var(--color-text-muted)",
            display: "block",
            marginBottom: 4,
          }}
        >
          {/* ANCHOR THIS TO REPS IN RESERVE, and say which set.
              "Perceived effort (1 easy — 10 max)" was ambiguous between RPE and satisfaction with
              the session, and on 2026-08-13 Jason answered the second: he logged 7, then said
              "I think effort is actually 8 since some of the reps I was dying — I thought you
              meant how I felt about the workout overall." Those two readings routinely move in
              opposite directions (a hard session can feel great), and this number drives load
              progression, so the question has to name the set and the scale it is on. */}
          Effort on your <strong>last set</strong>{" "}
          <span style={{ color: "var(--color-text-faint)" }}>
            (8 = 1–3 reps left · 10 = failure)
          </span>
        </label>
        <div className="flex items-center gap-1.5 print:hidden" style={{ flexWrap: "wrap" }}>
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
            const active = effort === n;
            return (
              <button
                key={n}
                onClick={() => setEffort(active ? null : n)}
                className="cursor-pointer hover-text-brighten"
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 4,
                  border: "1px solid var(--color-border)",
                  background: active ? "var(--color-primary)" : "var(--color-surface-raised)",
                  color: active ? "var(--color-text-on-cta)" : "var(--color-text)",
                  fontSize: "var(--t-tiny)",
                  fontWeight: 600,
                  fontVariantNumeric: "tabular-nums",
                  lineHeight: 1,
                }}
                aria-pressed={active}
                aria-label={`Perceived effort ${n}`}
              >
                {n}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ marginBottom: 10 }}>
        <label
          htmlFor={`recap-notes-${performedOn}`}
          style={{
            fontSize: "var(--t-tiny)",
            color: "var(--color-text-muted)",
            display: "block",
            marginBottom: 4,
          }}
        >
          Notes{" "}
          <span style={{ color: "var(--color-text-faint)" }}>(optional — how did it feel?)</span>
        </label>
        <textarea
          id={`recap-notes-${performedOn}`}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          className="input-focus-ring print:hidden"
          style={{
            width: "100%",
            fontSize: "var(--t-micro)",
            padding: "6px 8px",
            borderRadius: 4,
            border: "1px solid var(--color-border)",
            background: "var(--color-bg, var(--color-surface))",
            color: "var(--color-text)",
            resize: "vertical",
            outline: "none",
            lineHeight: 1.5,
          }}
        />
      </div>

      <div className="flex items-center gap-3 print:hidden">
        <button
          onClick={save}
          disabled={pending}
          className="cursor-pointer hover-text-brighten"
          style={{
            background: "var(--color-primary)",
            border: "1px solid var(--color-primary)",
            color: "var(--color-text-on-cta)",
            fontSize: "var(--t-micro)",
            padding: "5px 12px",
            borderRadius: 6,
            fontWeight: 500,
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
          }}
        >
          {pending ? <Loader2 size={11} className="animate-spin" /> : null}
          {savedAt ? "Update recap" : "Save recap"}
        </button>
        {savedAt && (
          <span style={{ fontSize: "var(--t-tiny)", color: "var(--color-text-faint)" }}>
            Saved {fmtTime(savedAt)}
          </span>
        )}
      </div>

      {err && (
        <p style={{ fontSize: "var(--t-tiny)", color: "var(--color-danger)", marginTop: 6 }}>
          {err}
        </p>
      )}
    </div>
  );
}

function fmtTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return iso;
  }
}
