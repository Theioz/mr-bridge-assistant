"use client";

import type { CSSProperties, ReactNode } from "react";
import { X } from "lucide-react";

// What the panels that open under a task row are made of.

/** Indented to line up with the task's title. */
export const panelStyle: CSSProperties = {
  gap: "var(--space-2)",
  paddingBottom: "var(--space-3)",
  paddingLeft: 56,
};

export const fieldStyle: CSSProperties = {
  fontSize: "var(--t-micro)",
  background: "transparent",
  border: "1px solid var(--rule)",
  borderRadius: "var(--r-1)",
  padding: "4px 8px",
  color: "var(--color-text)",
};

const LOOK: Record<"primary" | "plain" | "danger", CSSProperties> = {
  primary: { fontWeight: 500, background: "var(--accent)", color: "var(--color-text-on-cta)" },
  plain: {
    background: "transparent",
    border: "1px solid var(--rule)",
    color: "var(--color-text)",
  },
  danger: {
    fontWeight: 500,
    background: "transparent",
    border: "1px solid var(--color-danger)",
    color: "var(--color-danger)",
  },
};

export function PanelButton({
  look,
  ...props
}: {
  look: keyof typeof LOOK;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="transition-opacity hover:opacity-80"
      style={{
        fontSize: "var(--t-micro)",
        borderRadius: "var(--r-1)",
        padding: "4px 10px",
        ...LOOK[look],
      }}
      {...props}
    />
  );
}

/** The small ✕ that closes a panel or clears a field. */
export function PanelX({
  title,
  label = title,
  onClick,
}: {
  title: string;
  label?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex-shrink-0 p-1 transition-opacity hover:opacity-70"
      style={{ color: "var(--color-text-faint)" }}
      title={title}
      aria-label={label}
    >
      <X size={12} />
    </button>
  );
}
