"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useState, type ReactNode } from "react";

// The last thing outside any dialog that opened one.
let lastOpener: HTMLElement | null = null;

function rememberOpener(): HTMLElement | null {
  const el = document.activeElement as HTMLElement | null;
  if (el && el !== document.body && !el.closest('[role="dialog"]')) lastOpener = el;
  return el;
}

/** Radix gives focus back to its own Trigger, and a dialog that opens by being mounted has none. */
function returnFocus(opener: HTMLElement | null) {
  // One dialog can lead to the next, which by now has the focus.
  if (document.activeElement && document.activeElement !== document.body) return;
  // Or it was opened from a dialog that has since gone.
  (opener?.isConnected && opener !== document.body ? opener : lastOpener)?.focus();
}

/**
 * A dialog near the top of the screen. Mount it to open it. Escape and a click outside close it,
 * focus stays inside while it is open and goes back to where it was afterwards.
 */
export function Modal({
  title,
  maxWidth,
  busy = false,
  onClose,
  children,
}: {
  title: string;
  maxWidth: number;
  /** While true, nothing closes it: work is in flight that would be lost. */
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const [opener] = useState(rememberOpener);

  return (
    <Dialog.Root open onOpenChange={(open) => !open && !busy && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay
          className="fixed inset-0 z-50"
          style={{ background: "var(--overlay-scrim)", backdropFilter: "blur(6px)" }}
        />
        <Dialog.Content
          aria-describedby={undefined}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            returnFocus(opener);
          }}
          className="fixed z-50 flex flex-col"
          style={{
            top: "calc(60px + env(safe-area-inset-top))",
            left: "50%",
            transform: "translateX(-50%)",
            width: "calc(100% - 32px)",
            maxWidth,
            maxHeight: "80vh",
            overflow: "hidden",
            background: "var(--color-bg-1)",
            border: "1px solid var(--rule-soft)",
            borderRadius: 12,
            boxShadow: "var(--shadow-lg)",
          }}
        >
          <Dialog.Title className="sr-only">{title}</Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function ModalClose({ disabled }: { disabled?: boolean }) {
  return (
    <Dialog.Close
      aria-label="Close"
      disabled={disabled}
      style={{
        background: "none",
        border: "none",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.4 : 1,
        // A full-size target that takes no more room than the icon.
        display: "grid",
        placeItems: "center",
        width: 44,
        height: 44,
        margin: -10,
        flexShrink: 0,
        color: "var(--color-text-muted)",
      }}
    >
      <X size={16} />
    </Dialog.Close>
  );
}
