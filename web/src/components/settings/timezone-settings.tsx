"use client";

import { InlineError } from "@/components/ui/inline-error";
import { useSave } from "@/components/ui/useSave";

export function TimezoneSettings({
  current,
  home,
  zones,
  saveAction,
}: {
  /** Empty when the app is on home time. */
  current: string;
  home: string;
  zones: string[];
  saveAction: (tz: string) => Promise<void>;
}) {
  const { isPending, error, save } = useSave();

  return (
    <section
      aria-labelledby="timezone-heading"
      style={{ paddingTop: "var(--space-6)", paddingBottom: "var(--space-6)" }}
    >
      <h2 id="timezone-heading" className="db-section-label">
        Time zone
      </h2>
      <p
        style={{
          fontSize: "var(--t-micro)",
          color: "var(--color-text-muted)",
          margin: "var(--space-2) 0 var(--space-3)",
        }}
      >
        Decides which day a meal, workout or habit lands on, and when reminders arrive.
      </p>
      <select
        aria-label="Time zone"
        value={current}
        disabled={isPending}
        onChange={async (e) => {
          const tz = e.target.value;
          if (await save("Couldn't change the time zone — try again.", () => saveAction(tz)))
            window.location.reload();
        }}
        className="w-full sm:w-auto"
        style={{
          minHeight: 44,
          padding: "0 var(--space-3)",
          fontSize: "var(--t-body)",
          color: "var(--color-text)",
          background: "var(--color-surface-raised)",
          border: "1px solid var(--rule)",
          borderRadius: "var(--r-1)",
        }}
      >
        <option value="">Home ({home.replaceAll("_", " ")})</option>
        {zones.map((z) => (
          <option key={z} value={z}>
            {z.replaceAll("_", " ")}
          </option>
        ))}
      </select>
      <InlineError message={error} />
    </section>
  );
}
