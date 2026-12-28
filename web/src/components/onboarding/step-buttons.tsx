import type { CSSProperties } from "react";

const base: CSSProperties = {
  minHeight: 44,
  padding: "0 var(--space-5)",
  borderRadius: "var(--r-1)",
  fontSize: "var(--t-meta)",
  cursor: "pointer",
};

export function StepButtons({
  skipLabel,
  continueLabel,
  disabled,
  onSkip,
  onContinue,
}: {
  skipLabel: string;
  continueLabel: string;
  disabled: boolean;
  onSkip: () => void;
  onContinue: () => void;
}) {
  const opacity = disabled ? 0.4 : 1;
  return (
    <div
      style={{
        display: "flex",
        gap: "var(--space-3)",
        marginTop: "var(--space-6)",
        justifyContent: "flex-end",
      }}
    >
      <button
        type="button"
        onClick={onSkip}
        disabled={disabled}
        style={{
          ...base,
          opacity,
          border: "1px solid var(--rule)",
          background: "transparent",
          color: "var(--color-text-muted)",
        }}
      >
        {skipLabel}
      </button>
      <button
        type="button"
        onClick={onContinue}
        disabled={disabled}
        style={{
          ...base,
          opacity,
          border: "1px solid var(--accent)",
          background: "var(--accent)",
          color: "var(--color-text-on-cta)",
          fontWeight: 500,
        }}
      >
        {continueLabel}
      </button>
    </div>
  );
}
