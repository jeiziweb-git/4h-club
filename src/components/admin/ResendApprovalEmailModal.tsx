"use client";

import { useState } from "react";
import { AlertTriangle, Mail } from "lucide-react";
import { AdminModal } from "@/components/AdminModal";
import { toast } from "@/components/ui/toast";
import { UI } from "@/lib/ui";

export interface ResendApprovalEmailTarget {
  id: number;
  fullName: string;
  email: string;
  membershipNumber?: string | null;
  previousStatus?: "pending" | "sending" | "accepted" | "failed" | "unknown" | null;
}

interface ResendApprovalEmailModalProps {
  target: ResendApprovalEmailTarget | null;
  onClose: () => void;
  onComplete?: () => Promise<void> | void;
}

export function ResendApprovalEmailModal({
  target,
  onClose,
  onComplete,
}: ResendApprovalEmailModalProps) {
  const [sending, setSending] = useState(false);

  const handleClose = () => {
    if (sending) return;
    onClose();
  };

  const handleSend = async () => {
    if (!target || sending) return;
    setSending(true);
    try {
      const res = await fetch(`/api/admin/members/${target.id}/approval-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmUncertainRetry: true }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        toast.error(data.error || "Approval email failed. Please retry.");
      } else {
        toast.success(
          data.message || "Approval email submitted successfully."
        );
        onClose();
      }
      await onComplete?.();
    } catch {
      toast.error("Approval email failed. Please retry.");
    } finally {
      setSending(false);
    }
  };

  return (
    <AdminModal
      open={Boolean(target)}
      onClose={handleClose}
      title="Resend Approval Email?"
      subtitle={
        target?.membershipNumber
          ? `${target.fullName} · ${target.membershipNumber}`
          : target?.fullName
      }
      maxWidthClassName="max-w-md"
      footer={
        <>
          <button
            type="button"
            disabled={sending}
            onClick={handleClose}
            className={UI.btnSecondary}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={sending || !target}
            onClick={() => void handleSend()}
            className={UI.btnPrimary}
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
            {sending ? "Sending approval email..." : "Send Email"}
          </button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-[#202520]/85">
        {target?.previousStatus === "unknown" && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-700/25 bg-amber-50 p-3 text-xs text-amber-950">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
              aria-hidden="true"
            />
            <p>
              Previous email status could not be confirmed. Please check before
              resending.
            </p>
          </div>
        )}
        <p className="leading-relaxed">
          Send the membership approval notification again to this member&apos;s
          registered email address?
        </p>
        {target && (
          <div className="rounded-xl border border-[#172E23]/12 bg-[#F5F4EE]/80 px-3.5 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#828D6C]">
              Destination Email
            </p>
            <p className="mt-0.5 break-all font-mono text-xs font-semibold text-[#172E23]">
              {target.email}
            </p>
          </div>
        )}
      </div>
    </AdminModal>
  );
}
