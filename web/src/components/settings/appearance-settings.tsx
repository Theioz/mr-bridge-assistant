"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { setThemePreference } from "@/lib/theme-actions";
import type { ThemePreference } from "@/lib/theme";
import { InlineError } from "@/components/ui/inline-error";
import { useSave } from "@/components/ui/useSave";

const OPTIONS: { value: ThemePreference; label: string; desc: string }[] = [
  { value: "system", label: "Auto", desc: "Match your device setting" },
  { value: "light", label: "Light", desc: "Light mode always" },
  { value: "dark", label: "Dark", desc: "Dark mode always" },
];

// Hydration flag via an external-store read: getServerSnapshot returns false
// for SSR and the first client render, then the post-hydration snapshot is
// true. This is the react-hooks@7-compatible replacement for the classic
// `useState(false) + useEffect(() => setMounted(true))` pattern.
const subscribeMounted = () => () => {};
const getMountedSnapshot = () => true;
const getMountedServerSnapshot = () => false;

export function AppearanceSettings() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribeMounted,
    getMountedSnapshot,
    getMountedServerSnapshot,
  );
  const { error, save } = useSave();

  const current = (theme as ThemePreference | undefined) ?? "system";
  const active = OPTIONS.find((o) => o.value === current) ?? OPTIONS[0];

  function handleChange(value: ThemePreference) {
    setTheme(value);
    // next-themes keeps the choice in this browser either way, so it is not rolled back.
    void save("Theme changed on this device, but couldn't be saved to your account.", () =>
      setThemePreference(value),
    );
  }

  return (
    <section
      aria-labelledby="appearance-heading"
      style={{
        paddingTop: "var(--space-6)",
        paddingBottom: "var(--space-6)",
        borderBottom: "1px solid var(--rule-soft)",
      }}
    >
      <h2 id="appearance-heading" className="db-section-label">
        Appearance
      </h2>

      <div
        className="flex flex-col items-start sm:flex-row sm:flex-wrap sm:items-center"
        style={{ gap: "var(--space-4)" }}
        role="radiogroup"
        aria-label="Theme preference"
      >
        <div
          className="flex items-center p-0.5"
          style={{
            background: "transparent",
            border: "1px solid var(--rule)",
            borderRadius: "var(--r-1)",
            gap: 2,
          }}
        >
          {OPTIONS.map((opt) => {
            const selected = mounted && current === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => handleChange(opt.value)}
                style={{
                  fontFamily: "var(--font-body), system-ui, sans-serif",
                  fontSize: "var(--t-micro)",
                  fontWeight: 500,
                  letterSpacing: "0.02em",
                  padding: "0 var(--space-3)",
                  minHeight: 44,
                  minWidth: 64,
                  background: selected ? "var(--accent)" : "transparent",
                  color: selected ? "var(--color-text-on-cta)" : "var(--color-text-muted)",
                  border: "none",
                  borderRadius: "var(--r-1)",
                  cursor: "pointer",
                  transition:
                    "background var(--motion-fast) var(--ease-out-quart), color var(--motion-fast) var(--ease-out-quart)",
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <span
          style={{
            fontSize: "var(--t-micro)",
            color: "var(--color-text-faint)",
          }}
          aria-live="polite"
        >
          {active.desc}
        </span>
      </div>
      <InlineError message={error} style={{ marginTop: "var(--space-2)" }} />
    </section>
  );
}
