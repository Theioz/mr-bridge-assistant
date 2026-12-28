"use client";

import { useState } from "react";
import JournalEditor from "./journal-editor";
import JournalHistory from "./journal-history";
import JournalSearch from "./journal-search";
import type { JournalEntry, JournalResponses } from "@/lib/types";
import type { JournalPrompt } from "@/lib/journal/prompts";
import { TabList } from "@/components/ui/tab-list";

const TABS = [
  { key: "write", label: "Write" },
  { key: "history", label: "History" },
] as const;

type OuterTab = "write" | "history";

interface Props {
  today: string;
  initialResponses: JournalResponses;
  initialFreeWrite: string;
  allEntries: JournalEntry[];
  prompts: JournalPrompt[];
  saveAction: (
    date: string,
    responses: JournalResponses,
    freeWrite: string,
  ) => Promise<{ error?: string }>;
  searchAction: (query: string) => Promise<{ entries: JournalEntry[] }>;
}

export default function JournalTabs({
  today,
  initialResponses,
  initialFreeWrite,
  allEntries,
  prompts,
  saveAction,
  searchAction,
}: Props) {
  const [tab, setTab] = useState<OuterTab>("write");
  const [editingEntry, setEditingEntry] = useState<JournalEntry | null>(null);

  const isEditingPast = editingEntry !== null;
  const editorDate = editingEntry?.date ?? today;
  const editorResponses = editingEntry?.responses ?? initialResponses;
  const editorFreeWrite = editingEntry?.free_write ?? initialFreeWrite ?? "";

  function handleEditEntry(entry: JournalEntry) {
    setEditingEntry(entry);
    setTab("write");
  }

  function handleSubmit() {
    setEditingEntry(null);
    setTab("history");
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      {/* Outer tab bar — hairline rule with amber underline on active */}
      <TabList
        label="Journal view"
        tabs={TABS}
        value={tab}
        onChange={setTab}
        className="flex print:hidden"
        style={{ gap: "var(--space-5)", borderBottom: "1px solid var(--rule-soft)" }}
        tabClassName="transition-colors"
        tabStyle={(active) => ({
          minHeight: 44,
          padding: "var(--space-2) var(--space-1)",
          fontFamily: "var(--font-display), system-ui, sans-serif",
          fontSize: "var(--t-micro)",
          fontWeight: 600,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          color: active ? "var(--accent-text)" : "var(--color-text-faint)",
          background: "transparent",
          border: "none",
          borderBottom: active ? "2px solid var(--accent)" : "2px solid transparent",
          marginBottom: -1,
          transitionDuration: "var(--motion-fast)",
          transitionTimingFunction: "var(--ease-out-quart)",
          cursor: "pointer",
        })}
      />

      {/* Write tab */}
      {tab === "write" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
          {isEditingPast && (
            <div className="flex items-center print:hidden" style={{ gap: "var(--space-3)" }}>
              <button
                onClick={() => {
                  setEditingEntry(null);
                }}
                className="hover-text-brighten transition-colors"
                style={{
                  minHeight: 44,
                  display: "inline-flex",
                  alignItems: "center",
                  fontSize: "var(--t-micro)",
                  color: "var(--color-text-muted)",
                  background: "transparent",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  transitionDuration: "var(--motion-fast)",
                  transitionTimingFunction: "var(--ease-out-quart)",
                }}
              >
                ← Back to today
              </button>
              <span
                className="tnum"
                style={{ fontSize: "var(--t-micro)", color: "var(--color-text-faint)" }}
              >
                Editing{" "}
                {new Date(editingEntry.date + "T00:00:00").toLocaleDateString("en-US", {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })}
              </span>
            </div>
          )}
          <JournalEditor
            key={editingEntry?.id ?? "today"}
            date={editorDate}
            initialResponses={editorResponses}
            initialFreeWrite={editorFreeWrite}
            /* Prompts describe today; they'd be misleading on a back-dated entry. */
            prompts={isEditingPast ? [] : prompts}
            saveAction={saveAction}
            onSubmit={handleSubmit}
          />
        </div>
      )}

      {/* History tab */}
      {tab === "history" && (
        <JournalSearch searchAction={searchAction} today={today} onEdit={handleEditEntry}>
          <JournalHistory entries={allEntries} today={today} onEdit={handleEditEntry} />
        </JournalSearch>
      )}
    </div>
  );
}
