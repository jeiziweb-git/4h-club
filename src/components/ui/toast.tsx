"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  X,
  XCircle,
} from "lucide-react";

export type ToastVariant = "success" | "error" | "warning" | "info" | "loading";

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  message: string;
  duration: number;
}

type ToastListener = (toasts: ToastItem[]) => void;

const MAX_TOASTS = 4;
let toastQueue: ToastItem[] = [];
const listeners = new Set<ToastListener>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function emit() {
  const snapshot = [...toastQueue];
  for (const listener of listeners) {
    listener(snapshot);
  }
}

function dismissToast(id: string) {
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }
  toastQueue = toastQueue.filter((t) => t.id !== id);
  emit();
}

function pushToast(
  variant: ToastVariant,
  message: string,
  options?: { id?: string; duration?: number }
): string {
  const trimmed = message.trim();
  if (!trimmed) return "";

  // Prevent accidental duplicate notifications with same variant + message
  const duplicate = toastQueue.find(
    (t) => t.variant === variant && t.message === trimmed && (!options?.id || t.id !== options.id)
  );
  if (duplicate) {
    return duplicate.id;
  }

  const id =
    options?.id ||
    `toast-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  const existingTimer = timers.get(id);
  if (existingTimer) {
    clearTimeout(existingTimer);
    timers.delete(id);
  }

  // Errors and loading toasts persist until dismissed or updated
  const defaultDuration =
    variant === "error" || variant === "loading" ? 0 : 4500;
  const duration = options?.duration ?? defaultDuration;

  const nextItem: ToastItem = { id, variant, message: trimmed, duration };
  const withoutExisting = toastQueue.filter((t) => t.id !== id);
  toastQueue = [...withoutExisting, nextItem].slice(-MAX_TOASTS);
  emit();

  if (duration > 0) {
    const timer = setTimeout(() => {
      dismissToast(id);
    }, duration);
    timers.set(id, timer);
  }

  return id;
}

export const toast = {
  success: (message: string, options?: { id?: string; duration?: number }) =>
    pushToast("success", message, options),
  error: (message: string, options?: { id?: string; duration?: number }) =>
    pushToast("error", message, options),
  warning: (message: string, options?: { id?: string; duration?: number }) =>
    pushToast("warning", message, options),
  info: (message: string, options?: { id?: string; duration?: number }) =>
    pushToast("info", message, options),
  loading: (message: string, options?: { id?: string }) =>
    pushToast("loading", message, { ...options, duration: 0 }),
  dismiss: (id?: string) => {
    if (id) {
      dismissToast(id);
    } else {
      for (const t of toastQueue) {
        const timer = timers.get(t.id);
        if (timer) clearTimeout(timer);
      }
      timers.clear();
      toastQueue = [];
      emit();
    }
  },
};

export function useToast() {
  return toast;
}

const VARIANT_STYLES: Record<ToastVariant, string> = {
  success: "border-[#172E23]/20 bg-white text-[#172E23]",
  error: "border-red-700/30 bg-red-50 text-red-900",
  warning: "border-amber-700/30 bg-amber-50 text-amber-950",
  info: "border-[#172E23]/20 bg-[#F5F4EE] text-[#172E23]",
  loading: "border-[#172E23]/20 bg-white text-[#172E23]",
};

function ToastIcon({ variant }: { variant: ToastVariant }) {
  switch (variant) {
    case "success":
      return <CheckCircle2 className="h-4 w-4 shrink-0 text-[#172E23]" aria-hidden="true" />;
    case "error":
      return <XCircle className="h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />;
    case "warning":
      return <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />;
    case "loading":
      return (
        <Loader2
          className="h-4 w-4 shrink-0 animate-spin text-[#172E23]"
          aria-hidden="true"
        />
      );
    default:
      return <Info className="h-4 w-4 shrink-0 text-[#828D6C]" aria-hidden="true" />;
  }
}

export function ToastProvider() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    listeners.add(setItems);
    return () => {
      listeners.delete(setItems);
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div
      aria-label="Notifications"
      className="pointer-events-none fixed right-4 bottom-4 left-4 z-[100] flex flex-col items-end gap-2 sm:left-auto sm:w-full sm:max-w-sm"
    >
      {items.map((item) => (
        <div
          key={item.id}
          role={item.variant === "error" ? "alert" : "status"}
          aria-live={item.variant === "error" ? "assertive" : "polite"}
          className={`pointer-events-auto flex w-full items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm shadow-lg transition-all ${VARIANT_STYLES[item.variant]}`}
        >
          <div className="mt-0.5">
            <ToastIcon variant={item.variant} />
          </div>
          <p className="min-w-0 flex-1 text-xs leading-relaxed font-medium">
            {item.message}
          </p>
          <button
            type="button"
            onClick={() => dismissToast(item.id)}
            aria-label="Dismiss notification"
            className="rounded-full p-1 opacity-60 transition-opacity hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
