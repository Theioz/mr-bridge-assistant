"use client";

import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useRouter } from "next/navigation";

/** How long a delete can be undone before it is sent. */
const UNDO_MS = 5000;

export interface DeferredDelete {
  /** The row's id. It is in `hidden` from the tap until the delete is undone or fails. */
  id: string;
  /** Shown beside Undo, e.g. "Meal deleted". */
  message: string;
  /** Sends the delete. Resolves with an error, or throws, when the row is still there. */
  commit: () => Promise<{ error?: string } | void>;
  /** What to say when `commit` throws, since a server action's own message is redacted. */
  failure: string;
  /** For state the server refresh does not replace. */
  onCommitted?: () => void;
  /** Set when the same id can come back (an archived habit), so it must not stay hidden. */
  restorable?: boolean;
}

type ToastContextValue = {
  /** Hides the row at once and deletes it when the undo window closes. Works across pages. */
  deferDelete: (item: DeferredDelete) => void;
  /** Cancels a delete that has not been sent. */
  undoDelete: (id: string) => void;
  /** Ids to leave out of every list. */
  hidden: ReadonlySet<string>;
  /** Stays until dismissed. */
  showError: (message: string) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const stackStyle: CSSProperties = {
  position: "fixed",
  left: "50%",
  transform: "translateX(-50%)",
  zIndex: 100,
  display: "flex",
  flexDirection: "column",
  gap: 8,
  width: "max-content",
  maxWidth: "calc(100vw - 32px)",
};

const toastStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
  padding: "10px 14px",
  background: "var(--color-surface-raised)",
  border: "1px solid var(--color-border)",
  borderRadius: 10,
  boxShadow: "var(--shadow-md)",
  color: "var(--color-text)",
  fontSize: "var(--t-micro)",
  minWidth: 240,
};

const buttonStyle: CSSProperties = {
  background: "transparent",
  border: 0,
  color: "var(--accent-text)",
  fontSize: "var(--t-micro)",
  fontWeight: 600,
  cursor: "pointer",
  padding: "2px 6px",
};

function ErrorBox({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <div role="alert" style={{ ...toastStyle, borderColor: "var(--color-danger)" }}>
      <span>{message}</span>
      <button onClick={onDismiss} style={buttonStyle}>
        Dismiss
      </button>
    </div>
  );
}

// Above the 56px mobile tab bar: an error stays until dismissed and must not block it.
const STACK_CLASS = "bottom-[calc(72px+env(safe-area-inset-bottom))] lg:bottom-6";

/** A lone error toast, for a control outside any UndoToastProvider. */
export function ErrorToast(props: { message: string; onDismiss: () => void }) {
  return (
    <div className={STACK_CLASS} style={stackStyle}>
      <ErrorBox {...props} />
    </div>
  );
}

export function UndoToastProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [toast, setToast] = useState<{ id: string; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const pending = useRef(
    new Map<string, { item: DeferredDelete; timer: ReturnType<typeof setTimeout> }>(),
  );

  const unhide = useCallback((id: string) => {
    setHidden((prev) => new Set([...prev].filter((h) => h !== id)));
  }, []);

  const send = useCallback(
    async (id: string) => {
      const entry = pending.current.get(id);
      if (!entry) return;
      clearTimeout(entry.timer);
      pending.current.delete(id);
      setToast((t) => (t?.id === id ? null : t));
      const { item } = entry;
      const failed = await item.commit().then(
        (res) => res?.error,
        () => item.failure,
      );
      if (failed) {
        unhide(id);
        setError(failed);
        return;
      }
      // One transition, so a restorable row is not drawn again before the refreshed data arrives.
      startTransition(() => {
        item.onCommitted?.();
        router.refresh();
        if (item.restorable) unhide(id);
      });
    },
    [router, unhide],
  );

  const deferDelete = useCallback(
    (item: DeferredDelete) => {
      if (pending.current.has(item.id)) return;
      const timer = setTimeout(() => void send(item.id), UNDO_MS);
      pending.current.set(item.id, { item, timer });
      setHidden((prev) => new Set(prev).add(item.id));
      setToast({ id: item.id, message: item.message });
    },
    [send],
  );

  const undoDelete = useCallback(
    (id: string) => {
      const entry = pending.current.get(id);
      if (entry) clearTimeout(entry.timer);
      pending.current.delete(id);
      unhide(id);
      setToast((t) => (t?.id === id ? null : t));
    },
    [unhide],
  );

  // A phone can kill the app in the background, and the timer with it. Send what is waiting as
  // soon as the app is left, or the row would be back next time.
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === "hidden") for (const id of pending.current.keys()) send(id);
    };
    document.addEventListener("visibilitychange", flush);
    return () => document.removeEventListener("visibilitychange", flush);
  }, [send]);

  const value = useMemo(
    () => ({ deferDelete, undoDelete, hidden, showError: setError }),
    [deferDelete, undoDelete, hidden],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {(toast || error) && (
        <div className={`${STACK_CLASS} print:hidden`} style={stackStyle}>
          {error && <ErrorBox message={error} onDismiss={() => setError(null)} />}
          {toast && (
            <div role="status" aria-live="polite" style={toastStyle}>
              <span>{toast.message}</span>
              <button onClick={() => undoDelete(toast.id)} style={buttonStyle}>
                Undo
              </button>
            </div>
          )}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useUndoToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useUndoToast must be used inside UndoToastProvider");
  return ctx;
}
