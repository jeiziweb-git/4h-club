"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mail,
  SkipForward,
  UserCheck,
} from "lucide-react";
import { AdminModal } from "@/components/AdminModal";
import { toast } from "@/components/ui/toast";
import { UI } from "@/lib/ui";
import type {
  BulkApproveMemberResult,
} from "@/app/api/admin/members/bulk-approve/route";
import type { BulkApprovalCandidate } from "@/lib/member-approval-bulk";

export interface BulkApproveTarget extends BulkApprovalCandidate {
  fullName: string;
}

interface BulkApproveResponse {
  results: BulkApproveMemberResult[];
  processedMemberIds: number[];
  summary: {
    totalRequested: number;
    approvedCount: number;
    skippedCount: number;
    failedCount: number;
    emailAcceptedCount: number;
    emailFailedCount: number;
  };
}

interface BulkApproveMembersModalProps {
  open: boolean;
  totalSelected: number;
  eligibleMembers: BulkApproveTarget[];
  ineligibleCount: number;
  onClose: () => void;
  onCompleted: (processedMemberIds: number[]) => Promise<void> | void;
}

export function BulkApproveMembersModal({
  open,
  totalSelected,
  eligibleMembers,
  ineligibleCount,
  onClose,
  onCompleted,
}: BulkApproveMembersModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<BulkApproveResponse | null>(null);

  const handleClose = () => {
    if (submitting) return;
    setResult(null);
    onClose();
  };

  const handleConfirm = async () => {
    if (submitting || eligibleMembers.length === 0) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/members/bulk-approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberIds: eligibleMembers.map((m) => m.id),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<
        BulkApproveResponse & { error?: string }
      >;
      if (!res.ok || !data.summary || !Array.isArray(data.results)) {
        toast.error(data.error || "Failed to process bulk membership approval.");
        return;
      }

      const payload: BulkApproveResponse = {
        results: data.results,
        processedMemberIds: Array.isArray(data.processedMemberIds)
          ? data.processedMemberIds
          : [],
        summary: data.summary,
      };
      setResult(payload);

      const { approvedCount, skippedCount, failedCount } = payload.summary;
      if (approvedCount > 0 && failedCount === 0 && skippedCount === 0) {
        toast.success(
          `${approvedCount} member${approvedCount === 1 ? "" : "s"} approved successfully.`,
        );
      } else if (approvedCount > 0) {
        const extraParts = [
          failedCount > 0 ? `${failedCount} failed` : null,
          skippedCount > 0 ? `${skippedCount} skipped` : null,
        ].filter(Boolean);
        toast.warning(
          `${approvedCount} member${approvedCount === 1 ? "" : "s"} approved. ${extraParts.join(", ")}.`,
        );
      } else if (failedCount > 0) {
        toast.error("Unable to approve selected members.");
      } else {
        toast.info("No eligible applications were approved.");
      }

      await onCompleted(payload.processedMemberIds);
    } catch {
      toast.error("Failed to process bulk membership approval.");
    } finally {
      setSubmitting(false);
    }
  };

  const isCompleted = result !== null;

  return (
    <AdminModal
      open={open}
      onClose={handleClose}
      title={isCompleted ? "Bulk Approval Completed" : "Approve Selected Members?"}
      subtitle={
        isCompleted
          ? "Review the membership approval and Brevo email delivery summary below."
          : "Selected eligible membership applications will be approved and assigned their official Membership IDs."
      }
      maxWidthClassName="max-w-xl"
      footer={
        isCompleted ? (
          <button
            type="button"
            onClick={handleClose}
            className={UI.btnPrimary}
          >
            Done
          </button>
        ) : (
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
                  Approving...
                </>
              ) : (
                <>
                  <UserCheck className="h-4 w-4" aria-hidden="true" />
                  Approve Members
                </>
              )}
            </button>
          </>
        )
      }
    >
      {!isCompleted ? (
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
                {ineligibleCount}
              </p>
            </div>
          </div>

          {ineligibleCount > 0 && (
            <p className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
              {ineligibleCount} selected record
              {ineligibleCount === 1 ? " is" : "s are"} already approved, revoked,
              archived, rejected, or flagged for duplicate review and will be
              skipped.
            </p>
          )}

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
              Eligible Members ({eligibleMembers.length})
            </p>
            <div className="max-h-56 overflow-y-auto rounded-xl border border-gray-200 divide-y divide-gray-100 bg-white">
              {eligibleMembers.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between px-3 py-2 text-sm"
                >
                  <span className="font-medium text-gray-900">
                    {member.fullName}
                  </span>
                  <span className="rounded-full bg-[#F0F5EB] px-2 py-0.5 text-[11px] font-medium text-[#19452E]">
                    Pending
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-[#19452E]/20 bg-[#F0F5EB] px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#19452E]">
                Approved
              </p>
              <p className="mt-0.5 text-lg font-bold text-[#19452E]">
                {result.summary.approvedCount}
              </p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                Skipped
              </p>
              <p className="mt-0.5 text-lg font-bold text-amber-900">
                {result.summary.skippedCount}
              </p>
            </div>
            <div className="rounded-xl border border-red-200 bg-red-50/70 px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-red-800">
                Approval Failed
              </p>
              <p className="mt-0.5 text-lg font-bold text-red-900">
                {result.summary.failedCount}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
                Emails Submitted
              </p>
              <p className="mt-0.5 text-lg font-bold text-emerald-900">
                {result.summary.emailAcceptedCount}
              </p>
            </div>
            <div className="rounded-xl border border-orange-200 bg-orange-50/70 px-3 py-2.5 col-span-1 sm:col-span-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-orange-800">
                Emails Failed
              </p>
              <p className="mt-0.5 text-lg font-bold text-orange-900">
                {result.summary.emailFailedCount}
              </p>
              {result.summary.emailFailedCount > 0 && (
                <p className="text-[11px] text-orange-800 mt-0.5">
                  Members remain approved. Super Admin can resend from Member
                  Profile.
                </p>
              )}
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto rounded-xl border border-gray-200 divide-y divide-gray-100 bg-white">
            {result.results.map((item) => (
              <div
                key={item.memberId}
                className="flex flex-col gap-1 px-3 py-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-gray-900">
                    {item.fullName || `Member #${item.memberId}`}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${
                      item.outcome === "approved"
                        ? "bg-[#F0F5EB] text-[#19452E]"
                        : item.outcome === "skipped"
                          ? "bg-amber-50 text-amber-800"
                          : "bg-red-50 text-red-700"
                    }`}
                  >
                    {item.outcome === "approved" ? (
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    ) : item.outcome === "skipped" ? (
                      <SkipForward className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="h-3 w-3" aria-hidden="true" />
                    )}
                    {item.outcome === "approved"
                      ? "Approved"
                      : item.outcome === "skipped"
                        ? "Skipped"
                        : "Failed"}
                  </span>
                </div>
                <p className="text-gray-600">{item.reason}</p>
                {item.outcome === "approved" && item.emailMessage && (
                  <p
                    className={`inline-flex items-center gap-1 font-medium ${
                      item.emailStatus === "accepted"
                        ? "text-emerald-700"
                        : item.emailStatus === "failed"
                          ? "text-orange-700"
                          : "text-gray-600"
                    }`}
                  >
                    <Mail className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {item.emailMessage}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </AdminModal>
  );
}
