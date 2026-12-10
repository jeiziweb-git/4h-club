"use client";

import { useState } from "react";
import { ClipboardCheck, Clock, Loader2 } from "lucide-react";
import { AdminModal } from "@/components/AdminModal";
import { toast } from "@/components/ui/toast";
import { UI } from "@/lib/ui";
import type {
  BulkOrientationCandidate,
  BulkOrientationTargetStatus,
} from "@/lib/member-orientation-bulk";

interface BulkOrientationResponse {
  processedMemberIds: number[];
  summary: {
    totalRequested: number;
    updatedCount: number;
    skippedCount: number;
    failedCount: number;
  };
}

interface BulkOrientationModalProps {
  open: boolean;
  targetStatus: BulkOrientationTargetStatus;
  totalSelected: number;
  eligibleMembers: BulkOrientationCandidate[];
  skippedCount: number;
  onClose: () => void;
  onCompleted: (processedMemberIds: number[]) => Promise<void> | void;
}

export function BulkOrientationModal({
  open,
  targetStatus,
  totalSelected,
  eligibleMembers,
  skippedCount,
  onClose,
  onCompleted,
}: BulkOrientationModalProps) {
  const [submitting, setSubmitting] = useState(false);

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const isAttended = targetStatus === "attended";
  const title = isAttended
    ? "Mark Orientation as Attended?"
    : "Mark Orientation as Pending?";
  const subtitle = isAttended
    ? `Mark ${eligibleMembers.length} selected eligible member${
        eligibleMembers.length === 1 ? "" : "s"
      } as having attended the 4-H orientation?`
    : `Mark ${eligibleMembers.length} selected eligible member${
        eligibleMembers.length === 1 ? "" : "s"
      } as orientation pending?`;

  const handleConfirm = async () => {
    if (submitting || eligibleMembers.length === 0) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/members/bulk-orientation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberIds: eligibleMembers.map((m) => m.id),
          orientationStatus: targetStatus,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<
        BulkOrientationResponse & { error?: string }
      >;

      if (!res.ok || !data.summary) {
        toast.error(data.error || "Unable to update orientation status.");
        return;
      }

      const { updatedCount, skippedCount: serverSkipped, failedCount } =
        data.summary;
      const processedIds = Array.isArray(data.processedMemberIds)
        ? data.processedMemberIds
        : [];

      if (updatedCount > 0 && serverSkipped === 0 && failedCount === 0) {
        toast.success(
          isAttended
            ? `${updatedCount} member${updatedCount === 1 ? "" : "s"} marked as orientation attended.`
            : `${updatedCount} member${updatedCount === 1 ? "" : "s"} marked as orientation pending.`,
        );
      } else if (updatedCount > 0) {
        const parts = [
          serverSkipped > 0 ? `${serverSkipped} skipped` : null,
          failedCount > 0 ? `${failedCount} failed` : null,
        ].filter(Boolean);
        toast.warning(
          `${updatedCount} member${updatedCount === 1 ? "" : "s"} updated. ${parts.join(", ")}.`,
        );
      } else if (failedCount > 0) {
        toast.error("Unable to update orientation status.");
      } else {
        toast.info("No eligible members required an orientation update.");
      }

      await onCompleted(processedIds);
      onClose();
    } catch {
      toast.error("Unable to update orientation status.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminModal
      open={open}
      onClose={handleClose}
      title={title}
      subtitle={subtitle}
      maxWidthClassName="max-w-lg"
      footer={
        <>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className={UI.btnSecondary}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting || eligibleMembers.length === 0}
            className={UI.btnPrimary}
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Updating...
              </>
            ) : (
              <>
                {isAttended ? (
                  <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Clock className="h-4 w-4" aria-hidden="true" />
                )}
                Confirm
              </>
            )}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-gray-200 bg-gray-50/70 px-3 py-2.5 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
              Total Selected
            </p>
            <p className="mt-0.5 text-lg font-bold text-gray-900">
              {totalSelected}
            </p>
          </div>
          <div className="rounded-xl border border-[#19452E]/20 bg-[#F0F5EB] px-3 py-2.5 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#19452E]">
              Eligible
            </p>
            <p className="mt-0.5 text-lg font-bold text-[#19452E]">
              {eligibleMembers.length}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
              Skipped
            </p>
            <p className="mt-0.5 text-lg font-bold text-amber-900">
              {skippedCount}
            </p>
          </div>
        </div>

        {skippedCount > 0 && (
          <p className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
            {skippedCount} selected record{skippedCount === 1 ? " is" : "s are"}{" "}
            not eligible (pending, rejected, revoked, archived, or already{" "}
            {isAttended ? "Attended" : "Pending"}) and will be skipped.
          </p>
        )}

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
            Eligible Members ({eligibleMembers.length})
          </p>
          <div className="max-h-52 overflow-y-auto rounded-xl border border-gray-200 divide-y divide-gray-100 bg-white">
            {eligibleMembers.map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between px-3 py-2 text-sm"
              >
                <span className="font-medium text-gray-900">
                  {member.fullName}
                </span>
                <span className="rounded-full bg-[#F0F5EB] px-2 py-0.5 text-[11px] font-medium text-[#19452E]">
                  {isAttended ? "Pending → Attended" : "Attended → Pending"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AdminModal>
  );
}
