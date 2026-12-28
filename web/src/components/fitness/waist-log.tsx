"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { InlineError } from "@/components/ui/inline-error";
import { formatDate } from "@/lib/chart-utils";
import { mutate } from "@/lib/mutate";

export interface WaistReading {
  date: string;
  waist_in: number;
}

/** Latest waist measurement and a field for today's. */
export function WaistLog({ latest }: { latest: WaistReading | null }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    // Some phone keyboards offer only a comma as the decimal mark.
    const waist = Number(value.trim().replace(",", "."));
    if (!(waist > 15 && waist < 80)) {
      return setError("Enter your waist in inches, between 15 and 80.");
    }
    setSaving(true);
    setError(null);
    const res = await mutate("/api/measurements", {
      method: "POST",
      body: { waist_in: waist },
      failure: "Couldn't save that measurement",
    });
    setSaving(false);
    if (!res.ok) return setError(res.error);
    setValue("");
    router.refresh();
  }

  return (
    <form
      onSubmit={save}
      className="flex flex-wrap items-center"
      style={{ gap: "var(--space-3)", fontSize: "var(--t-meta)" }}
    >
      <label htmlFor="waist-in" style={{ color: "var(--color-text)" }}>
        Waist
      </label>
      <span className="tnum" style={{ color: "var(--color-text-muted)" }}>
        {latest ? `${latest.waist_in} in · ${formatDate(latest.date)}` : "Not measured yet"}
      </span>
      <span className="flex items-center" style={{ gap: "var(--space-2)" }}>
        <input
          id="waist-in"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="Inches"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="tnum"
          style={{
            width: 96,
            minHeight: 44,
            padding: "0 var(--space-3)",
            fontSize: "var(--t-body)", // Prevents iOS auto-zoom on focus
            color: "var(--color-text)",
            background: "transparent",
            border: "1px solid var(--rule)",
            borderRadius: "var(--r-2)",
          }}
        />
        <button
          type="submit"
          disabled={saving || !value.trim()}
          aria-label="Save today's waist"
          className="dash-action"
          style={{ minHeight: 44 }}
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : "Save"}
        </button>
      </span>
      <InlineError message={error} style={{ flexBasis: "100%" }} />
    </form>
  );
}
