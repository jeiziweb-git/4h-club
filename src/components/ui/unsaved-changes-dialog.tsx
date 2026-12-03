"use client";

import { useEffect } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function useUnsavedChangesWarning(isDirty: boolean) {
  useEffect(() => {
    if (!isDirty) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);
}

export function UnsavedChangesDialog({
  open,
  onStay,
  onDiscard,
  title = "Unsaved Changes",
  description = "You have unsaved changes that will be lost if you leave this view. Do you want to discard your changes?",
}: {
  open: boolean;
  onStay: () => void;
  onDiscard: () => void;
  title?: string;
  description?: string;
}) {
  return (
    <ConfirmDialog
      open={open}
      onClose={onStay}
      onConfirm={onDiscard}
      title={title}
      description={description}
      confirmLabel="Discard Changes"
      cancelLabel="Keep Editing"
      variant="destructive"
    />
  );
}
