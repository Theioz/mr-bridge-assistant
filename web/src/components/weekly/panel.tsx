import type { CSSProperties, ReactNode } from "react";

// Every panel on the page is clamped to this height so the 2-column grid reads
// as a uniform set of cells. Overflowing content scrolls inside the panel with
// a bottom fade mask so tall sections (Tasks, Training) don't push the page
// height past short sections (Body composition, Journal).
const PANEL_HEIGHT = 440;

export function Panel({
  title,
  meta,
  children,
}: {
  title: string;
  meta?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col" style={{ minWidth: 0, height: PANEL_HEIGHT }}>
      <h2 className="db-section-label" style={{ flexShrink: 0 }}>
        {title}
        {meta && <span className="meta">{meta}</span>}
      </h2>
      <div
        className="scroll-fade-mask"
        role="region"
        aria-label={title}
        tabIndex={0}
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          paddingBottom: "var(--space-4)",
          paddingRight: "var(--space-2)",
        }}
      >
        {children}
      </div>
    </section>
  );
}

/** One line in place of a panel's content. */
export function PanelEmpty({ children }: { children: ReactNode }) {
  return <p style={{ fontSize: "var(--t-micro)", color: "var(--color-text-faint)" }}>{children}</p>;
}

/** A label over one part of a panel. */
export function PanelSubhead({ children }: { children: ReactNode }) {
  return (
    <p
      style={{
        fontSize: "var(--t-tiny)",
        fontWeight: 600,
        color: "var(--color-text-faint)",
        textTransform: "uppercase",
        letterSpacing: "0.12em",
        marginBottom: "var(--space-2)",
      }}
    >
      {children}
    </p>
  );
}

// Table cells, shared by every panel that holds one.
export const thStyle: CSSProperties = {
  textAlign: "left",
  paddingBottom: "var(--space-3)",
  fontSize: "var(--t-tiny)",
  fontWeight: 600,
  color: "var(--color-text-faint)",
  letterSpacing: "0.12em",
  textTransform: "uppercase",
  whiteSpace: "nowrap",
};
export const tdBase: CSSProperties = {
  paddingTop: "var(--space-3)",
  paddingBottom: "var(--space-3)",
  borderTop: "1px solid var(--rule-soft)",
  fontSize: "var(--t-micro)",
  color: "var(--color-text)",
  verticalAlign: "baseline",
};
export const tdMuted: CSSProperties = { ...tdBase, color: "var(--color-text-muted)" };
export const tdFaint: CSSProperties = { ...tdBase, color: "var(--color-text-faint)" };
