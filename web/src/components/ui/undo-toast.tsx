"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";

type ToastState = {
  id: number;
  message: string;
  onUndo: () => void;
  durationMs: number;
} | null;

type ToastContextValue = {
  show: (message: string, onUndo: () => void, durationMs?: number) => void;
  /** Stays until dismissed. Separate from `show`, so it never replaces a live Undo. */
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
  fontSize: 13,
  minWidth: 240,
};

const buttonStyle: CSSProperties = {
  background: "transparent",
  border: 0,
  color: "var(--color-primary)",
  fontSize: 13,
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
  const [toast, setToast] = useState<ToastState>(null);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idRef = useRef(0);

  const clear = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const show = useCallback((message: string, onUndo: () => void, durationMs = 5000) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const id = ++idRef.current;
    setToast({ id, message, onUndo, durationMs });
    timerRef.current = setTimeout(() => {
      setToast((t) => (t && t.id === id ? null : t));
      timerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const value = useMemo(() => ({ show, showError: setError }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {(toast || error) && (
        <div className={STACK_CLASS} style={stackStyle}>
          {error && <ErrorBox message={error} onDismiss={() => setError(null)} />}
          {toast && (
            <div role="status" aria-live="polite" style={toastStyle}>
              <span>{toast.message}</span>
              <button
                onClick={() => {
                  toast.onUndo();
                  clear();
                }}
                style={buttonStyle}
              >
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
