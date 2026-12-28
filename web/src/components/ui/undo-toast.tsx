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
        // Above the 56px mobile tab bar: an error stays until dismissed and must not block it.
        <div
          className="bottom-[calc(72px+env(safe-area-inset-bottom))] lg:bottom-6"
          style={stackStyle}
        >
          {error && (
            <div role="alert" style={{ ...toastStyle, borderColor: "var(--color-danger)" }}>
              <span>{error}</span>
              <button onClick={() => setError(null)} style={buttonStyle}>
                Dismiss
              </button>
            </div>
          )}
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
