"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export type ModalSize = "sm" | "md" | "lg" | "wide";

const SIZE_CLASSES: Record<ModalSize, string> = {
  sm: "max-w-md",
  md: "max-w-2xl",
  lg: "max-w-4xl",
  wide: "max-w-6xl",
};

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: ModalSize;
  mobileSheet?: boolean;
  preventClose?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  size = "md",
  mobileSheet = true,
  preventClose = false,
  children,
  footer,
}: ModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !preventClose) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose, preventClose]);

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex justify-center bg-black/50 backdrop-blur-[2px] ${
        mobileSheet ? "items-end p-0 sm:items-center sm:p-4" : "items-center p-4"
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget && !preventClose) {
          onClose();
        }
      }}
    >
      <div
        className={`flex max-h-[92dvh] w-full flex-col overflow-hidden border border-[#172E23]/15 bg-white shadow-2xl ${
          mobileSheet ? "rounded-t-3xl sm:rounded-3xl" : "rounded-3xl"
        } ${SIZE_CLASSES[size]}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#172E23]/10 px-6 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#172E23]">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#172E23]/60">{subtitle}</p>
            )}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            disabled={preventClose}
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#172E23]/15 text-[#172E23]/70 transition-colors hover:bg-[#F5F4EE] hover:text-[#172E23] disabled:opacity-40"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#172E23]/10 bg-[#F5F4EE]/60 px-6 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
