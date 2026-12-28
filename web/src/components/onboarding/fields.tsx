import type { CSSProperties, InputHTMLAttributes, ReactNode } from "react";

export const inputStyle: CSSProperties = {
  background: "transparent",
  border: "1px solid var(--rule)",
  borderRadius: "var(--r-1)",
  color: "var(--color-text)",
  fontSize: "var(--t-body)",
  padding: "0 var(--space-3)",
  minHeight: 44,
  width: "100%",
};

const labelStyle: CSSProperties = {
  display: "block",
  fontSize: "var(--t-micro)",
  fontWeight: 500,
  color: "var(--color-text)",
  letterSpacing: "0.02em",
  marginBottom: "var(--space-2)",
};

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & {
  value: string;
  onChange: (value: string) => void;
};

export function Input({ onChange, style, ...props }: InputProps) {
  return (
    <input
      type="text"
      {...props}
      onChange={(e) => onChange(e.target.value)}
      className="focus:outline-none input-focus-ring"
      style={{ ...inputStyle, ...style }}
    />
  );
}

export function LabelledInput({ label, id, ...props }: InputProps & { label: string; id: string }) {
  return (
    <div>
      <label htmlFor={id} style={labelStyle}>
        {label}
      </label>
      <Input id={id} {...props} />
    </div>
  );
}

/** A question answered with chips. */
export function ChipGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p style={{ ...labelStyle, marginBottom: "var(--space-3)" }}>{label}</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>{children}</div>
    </div>
  );
}

/** The second line of a chip. */
export function ChipDetail({ children }: { children: ReactNode }) {
  return (
    <span
      style={{
        display: "block",
        fontSize: "var(--t-micro)",
        fontWeight: 400,
        opacity: 0.8,
        marginTop: 2,
      }}
    >
      {children}
    </span>
  );
}

export function OptionChip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      style={{
        minHeight: 44,
        padding: "var(--space-2) var(--space-4)",
        borderRadius: "var(--r-1)",
        border: selected ? "1px solid var(--accent)" : "1px solid var(--rule)",
        background: selected ? "var(--accent)" : "transparent",
        color: selected ? "var(--color-text-on-cta)" : "var(--color-text)",
        fontSize: "var(--t-meta)",
        fontWeight: 500,
        cursor: "pointer",
        textAlign: "left",
        transition:
          "background var(--motion-fast) var(--ease-out-quart), border-color var(--motion-fast) var(--ease-out-quart)",
      }}
    >
      {children}
    </button>
  );
}
