"use client";

import type { MediaType } from "@/lib/types";
import { Modal, ModalClose } from "@/components/ui/modal";

// ── Type picker modal ─────────────────────────────────────────────────────────

const TYPE_OPTIONS: { id: MediaType; label: string; emoji: string }[] = [
  { id: "game", label: "Game", emoji: "🎮" },
  { id: "show", label: "Show", emoji: "📺" },
  { id: "movie", label: "Movie", emoji: "🎬" },
  { id: "book", label: "Book", emoji: "📖" },
];

export default function TypePickerModal({
  onSelect,
  onClose,
}: {
  onSelect: (type: MediaType) => void;
  onClose: () => void;
}) {
  return (
    <Modal title="What are you adding?" maxWidth={360} onClose={onClose}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "16px 16px 12px",
          borderBottom: "1px solid var(--rule-soft)",
        }}
      >
        <p aria-hidden style={{ margin: 0, fontWeight: 600, fontSize: "var(--t-meta)" }}>
          What are you adding?
        </p>
        <ModalClose />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, padding: 16 }}>
        {TYPE_OPTIONS.map(({ id, label, emoji }) => (
          <button
            key={id}
            onClick={() => onSelect(id)}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 6,
              padding: "16px 12px",
              background: "var(--color-bg-2)",
              border: "1px solid var(--rule-soft)",
              borderRadius: 10,
              cursor: "pointer",
              fontSize: "var(--t-meta)",
              fontWeight: 600,
              color: "var(--color-text)",
              transition: "border-color 0.15s, background 0.15s",
            }}
            className="hover-border-strong hover-bg-raised"
          >
            <span aria-hidden style={{ fontSize: "var(--t-h1)" }}>
              {emoji}
            </span>
            {label}
          </button>
        ))}
      </div>
    </Modal>
  );
}
