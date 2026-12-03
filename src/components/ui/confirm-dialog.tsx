"use client";

import { AlertTriangle, Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "destructive";
  loading?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "default",
  loading = false,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      preventClose={loading}
      footer={
        <>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-full border border-[#172E23]/20 bg-white px-5 text-sm font-medium text-[#172E23] transition-colors hover:bg-[#F5F4EE] disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void onConfirm()}
            className={`inline-flex h-10 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-white transition-colors disabled:opacity-60 ${
              variant === "destructive"
                ? "bg-red-700 hover:bg-red-800"
                : "bg-[#172E23] hover:bg-[#202520]"
            }`}
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        {variant === "destructive" && (
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-700">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          </div>
        )}
        <p className="text-sm leading-relaxed text-[#202520]/85">{description}</p>
      </div>
    </Modal>
  );
}
