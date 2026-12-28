"use client";

import { useState, useSyncExternalStore } from "react";
import type { GroceryLine, GroceryList } from "@/lib/nutrition/grocery-list";
import { TICKS_KEY, parseTicks, serializeTicks } from "@/lib/nutrition/grocery-ticks";

function readTicks(): string | null {
  try {
    return localStorage.getItem(TICKS_KEY);
  } catch {
    return null; // Storage blocked: ticks then last until the page is left.
  }
}

/** Another tab with the list open. */
function onStorage(notify: () => void) {
  window.addEventListener("storage", notify);
  return () => window.removeEventListener("storage", notify);
}

const lineKey = (l: GroceryLine) => `${l.packagedFoodId ?? l.fdcId ?? ""}|${l.ingredient}`;

export function GroceryChecklist({ list, today }: { list: GroceryList; today: string }) {
  const stored = useSyncExternalStore(onStorage, readTicks, () => null);
  // Set by the first tap here. Until then the stored ticks apply.
  const [own, setOwn] = useState<Set<string> | null>(null);
  const ticks = own ?? parseTicks(stored, today);

  function toggle(key: string) {
    const next = new Set(ticks);
    if (!next.delete(key)) next.add(key);
    setOwn(next);
    try {
      localStorage.setItem(TICKS_KEY, serializeTicks(next, today));
    } catch {
      // Storage blocked: see readTicks.
    }
  }

  const having = (...statuses: GroceryLine["status"][]) =>
    list.lines.filter((l) => statuses.includes(l.status));
  const buy = having("buy");
  const check = having("check-stock", "no-weight");
  const have = having("covered", "staple");
  const optional = having("optional");
  const left = buy.filter((l) => !ticks.has(lineKey(l))).length;

  const section = (title: string, lines: GroceryLine[]) =>
    lines.length > 0 && (
      <section style={{ marginBottom: "var(--space-6)" }}>
        <h2 className="font-heading font-semibold" style={headingStyle}>
          {title}
        </h2>
        <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
          {lines.map((l) => {
            const key = lineKey(l);
            const ticked = ticks.has(key);
            return (
              <li key={key} style={{ borderBottom: "1px solid var(--rule-soft)" }}>
                <label style={rowStyle}>
                  <input
                    type="checkbox"
                    checked={ticked}
                    onChange={() => toggle(key)}
                    style={{ width: 20, height: 20, flexShrink: 0, accentColor: "var(--accent)" }}
                  />
                  <LineText line={l} ticked={ticked} />
                </label>
              </li>
            );
          })}
        </ul>
      </section>
    );

  return (
    <>
      {list.unlisted.length > 0 && (
        <p role="note" style={{ ...noteStyle, color: "var(--color-text)" }}>
          Not included, because these recipes have no ingredient amounts: {list.unlisted.join(", ")}
          .
        </p>
      )}
      {list.lines.length === 0 ? (
        <p style={noteStyle}>
          Nothing to list. Plan a recipe on the Meals page and its ingredients appear here.
        </p>
      ) : (
        <p role="status" className="tnum" style={noteStyle}>
          {buy.length === 0
            ? "Nothing to buy."
            : left === 0
              ? `All ${buy.length} ticked off`
              : `${left} of ${buy.length} left to buy`}
          {list.estCents > 0 &&
            ` · about $${(list.estCents / 100).toFixed(2)}${list.estIsPartial ? " for the items with a known price" : ""}`}
        </p>
      )}
      {section("To buy", buy)}
      {section("Check the kitchen first", check)}
      {section("Optional", optional)}
      {have.length > 0 && (
        <details>
          <summary
            style={{
              ...noteStyle,
              minHeight: 44,
              lineHeight: "44px",
              margin: 0,
              cursor: "pointer",
            }}
          >
            Already in the kitchen ({have.length})
          </summary>
          <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
            {have.map((l) => (
              <li key={lineKey(l)} style={{ padding: "var(--space-1) 0" }}>
                <LineText line={l} ticked={false} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

function LineText({ line, ticked }: { line: GroceryLine; ticked: boolean }) {
  return (
    <span style={{ minWidth: 0, flex: 1, overflowWrap: "anywhere" }}>
      <span
        style={{
          display: "block",
          fontSize: "var(--t-body)",
          color: ticked ? "var(--color-text-muted)" : "var(--color-text)",
          textDecoration: ticked ? "line-through" : undefined,
        }}
      >
        {line.ingredient}
      </span>
      <span
        className="tnum"
        style={{ display: "block", fontSize: "var(--t-micro)", color: "var(--color-text-muted)" }}
      >
        {[amount(line), line.recipes.join(", ")].filter(Boolean).join(" · ")}
      </span>
    </span>
  );
}

function amount(line: GroceryLine): string {
  const grams = (g: number) => (g >= 1000 ? `${(g / 1000).toFixed(1)} kg` : `${Math.round(g)} g`);
  switch (line.status) {
    case "buy":
      return line.product
        ? `${line.product.packs} × ${line.product.title}`
        : grams(line.gramsToBuy);
    case "check-stock":
      return `Needs ${grams(line.gramsNeeded ?? 0)}; you have some, amount unclear`;
    case "no-weight":
      return "No amount in the recipe";
    case "staple":
      return "Always on hand";
    default:
      return line.gramsNeeded == null ? "" : `Needs ${grams(line.gramsNeeded)}`;
  }
}

const headingStyle: React.CSSProperties = {
  fontSize: "var(--t-h2)",
  color: "var(--color-text)",
  marginBottom: "var(--space-1)",
};

const noteStyle: React.CSSProperties = {
  fontSize: "var(--t-meta)",
  color: "var(--color-text-muted)",
  marginBottom: "var(--space-4)",
};

const rowStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "var(--space-3)",
  minHeight: 44,
  padding: "var(--space-2) 0",
  cursor: "pointer",
};
