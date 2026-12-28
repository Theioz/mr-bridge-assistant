import type { CSSProperties } from "react";

/** The line under a form or row whose write failed. Renders nothing without a message. */
export function InlineError({ message, style }: { message: string | null; style?: CSSProperties }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      style={{
        margin: 0,
        fontSize: "var(--t-micro)",
        color: "var(--color-danger)",
        overflowWrap: "anywhere",
        ...style,
      }}
    >
      {message}
    </p>
  );
}
