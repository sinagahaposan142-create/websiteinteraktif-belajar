"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { cn } from "./lib/cn";

export interface ToastInput {
  readonly description?: string;
  readonly durationMs?: number;
  readonly title: string;
  readonly tone?: "neutral" | "success" | "danger";
}

interface ToastItem extends ToastInput {
  readonly id: number;
}

interface ToastContextValue {
  readonly dismiss: (id: number) => void;
  readonly toast: (input: ToastInput) => number;
}

const ToastContext = createContext<ToastContextValue | null>(null);

function ToastCard({ item, onDismiss }: { readonly item: ToastItem; readonly onDismiss: () => void }) {
  const [paused, setPaused] = useState(false);
  const duration = item.durationMs ?? (item.tone === "danger" ? 0 : 4_000);

  useEffect(() => {
    if (paused || duration <= 0) return;
    const timer = globalThis.setTimeout(onDismiss, duration);
    return () => globalThis.clearTimeout(timer);
  }, [duration, onDismiss, paused]);

  return (
    <div
      className={cn("ui-toast", `ui-toast--${item.tone ?? "neutral"}`)}
      role={item.tone === "danger" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div>
        <strong>{item.title}</strong>
        {item.description ? <p>{item.description}</p> : null}
      </div>
      <button type="button" onClick={onDismiss} aria-label="Tutup notifikasi">
        ×
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { readonly children: ReactNode }) {
  const [items, setItems] = useState<readonly ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback((input: ToastInput): number => {
    const id = nextId.current++;
    setItems((current) => [...current, { ...input, id }]);
    return id;
  }, []);

  const value = useMemo(() => ({ dismiss, toast }), [dismiss, toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="ui-toast-viewport" aria-label="Notifikasi">
        {items.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={() => dismiss(item.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used within ToastProvider");
  return context;
}
