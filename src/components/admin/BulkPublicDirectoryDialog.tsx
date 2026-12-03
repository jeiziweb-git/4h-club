"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Eye, EyeOff, Globe, Loader2, ShieldAlert } from "lucide-react";
import { AdminModal } from "@/components/AdminModal";
import { toast } from "@/components/ui/toast";
import { classifyBulkDirectoryMember } from "@/lib/public-directory-bulk";
import { UI } from "@/lib/ui";

export interface BulkDirectoryMemberRow {
  id: number;
  fullName: string;
  membershipNumber: string | null;
  approvalStatus: string;
  isRevoked: boolean;
  isArchived: boolean;
  birthDate: string;
  publicDirectoryConsent: boolean;
  publicDirectoryConsentAt?: string | null;
  publicDirectoryConsentSource?: string | null;
  publicDirectoryConsentBasis?: string | null;
  publicDirectoryWithdrawnAt: string | null;
  publicDirectorySuppressed: boolean;
  publicDirectorySlug: string | null;
}

interface BatchResultItem {
  memberId: number;
  fullName: string;
  status: "updated" | "skipped";
  reason?: string;
  slug?: string | null;
}

export function BulkPublicDirectoryDialog({
  open,
  onClose,
  selectedMembers,
  onCompleted,
}: {
  open: boolean;
  onClose: () => void;
  selectedMembers: BulkDirectoryMemberRow[];
  onCompleted: () => Promise<void> | void;
}) {
  const [action, setAction] = useState<"enable" | "disable">("enable");
  const [bulkConfirmed, setBulkConfirmed] = useState(false);
  const [perMemberBasis, setPerMemberBasis] = useState<Record<string, string>>({});
  const [postWithdrawalConfirmed, setPostWithdrawalConfirmed] = useState<
    Record<number, boolean>
  >({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState<BatchResultItem[] | null>(null);

  const classified = useMemo(() => {
    return selectedMembers.map((m) => ({
      member: m,
      summary: classifyBulkDirectoryMember({
        approvalStatus: m.approvalStatus,
        isRevoked: m.isRevoked,
        isArchived: m.isArchived,
        birthDate: m.birthDate,
        publicDirectoryConsent: Boolean(m.publicDirectoryConsent),
        publicDirectoryConsentAt: m.publicDirectoryConsentAt ?? null,
        publicDirectoryConsentSource: m.publicDirectoryConsentSource ?? null,
        publicDirectoryConsentBasis: m.publicDirectoryConsentBasis ?? null,
        publicDirectoryWithdrawnAt: m.publicDirectoryWithdrawnAt ?? null,
        publicDirectorySuppressed: Boolean(m.publicDirectorySuppressed),
        publicDirectorySlug: m.publicDirectorySlug ?? null,
      }),
    }));
  }, [selectedMembers]);

  const listedItems = classified.filter((c) => c.summary.category === "listed");
  const readyItems = classified.filter((c) => c.summary.category === "ready");
  const needsConsentItems = classified.filter(
    (c) => c.summary.category === "needs_consent"
  );
  const ineligibleItems = classified.filter((c) => c.summary.category === "ineligible");
  const eligibleCount = listedItems.length + readyItems.length + needsConsentItems.length;

  const handleClose = () => {
    if (submitting) return;
    setError("");
    setResults(null);
    setBulkConfirmed(false);
    onClose();
  };

  const handleSubmit = async () => {
    if (submitting || selectedMembers.length === 0) return;

    if (action === "enable" && !bulkConfirmed) {
      setError("Please confirm the bulk verification statement before proceeding.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const confirmPostWithdrawalIds = Object.entries(postWithdrawalConfirmed)
        .filter(([, checked]) => checked)
        .map(([id]) => Number(id));

      const res = await fetch("/api/admin/members/public-directory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          memberIds: selectedMembers.map((m) => m.id),
          perMemberBasis,
          confirmPostWithdrawalIds,
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        updatedCount?: number;
        skippedCount?: number;
        results?: BatchResultItem[];
      };

      if (!res.ok) {
        const msg = data.error || "Failed to process bulk Public Directory update.";
        setError(msg);
        toast.error(msg);
        return;
      }

      const updatedCount = data.updatedCount ?? 0;
      const skippedCount = data.skippedCount ?? 0;
      const verb = action === "enable" ? "enabled" : "disabled";
      toast.success(
        `${updatedCount} public listing${updatedCount === 1 ? "" : "s"} ${verb}. ${skippedCount} member${skippedCount === 1 ? "" : "s"} skipped.`
      );
      setResults(data.results ?? []);
      await onCompleted();
    } catch {
      const msg = "Network error while updating Public Directory listings.";
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminModal
      open={open}
      onClose={handleClose}
      title="Manage Public Directory"
      subtitle="Super Admin bulk Public Directory visibility controls. Eligibility and documented permission are enforced per member."
      maxWidthClassName="max-w-3xl"
      footer={
        results ? (
          <div className="flex justify-end">
            <button type="button" onClick={handleClose} className={UI.btnPrimary}>
              Done
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={handleClose}
              className={UI.btnSecondary}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting || selectedMembers.length === 0}
              onClick={() => void handleSubmit()}
              className={UI.btnPrimary}
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : action === "enable" ? (
                <Eye className="h-4 w-4" aria-hidden="true" />
              ) : (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              )}
              {submitting
                ? "Processing..."
                : action === "enable"
                  ? "Enable Public Listing"
                  : "Disable Public Listing"}
            </button>
          </div>
        )
      }
    >
      <div className="space-y-4">
        {/* Summary Tiles */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <div className="rounded-xl border border-[#172E23]/12 bg-[#F5F4EE] p-3">
            <p className="text-[11px] font-medium text-[#738269]">Selected</p>
            <p className="mt-0.5 text-lg font-semibold text-[#172E23]">
              {selectedMembers.length}
            </p>
          </div>
          <div className="rounded-xl border border-[#172E23]/12 bg-white p-3">
            <p className="text-[11px] font-medium text-[#738269]">Adult Eligible</p>
            <p className="mt-0.5 text-lg font-semibold text-[#172E23]">{eligibleCount}</p>
          </div>
          <div className="rounded-xl border border-[#172E23]/12 bg-white p-3">
            <p className="text-[11px] font-medium text-[#738269]">Already Listed</p>
            <p className="mt-0.5 text-lg font-semibold text-[#172E23]">
              {listedItems.length}
            </p>
          </div>
          <div className="rounded-xl border border-[#172E23]/12 bg-white p-3">
            <p className="text-[11px] font-medium text-[#738269]">Needs Consent</p>
            <p className="mt-0.5 text-lg font-semibold text-amber-800">
              {needsConsentItems.length}
            </p>
          </div>
          <div className="col-span-2 rounded-xl border border-[#172E23]/12 bg-white p-3 sm:col-span-1">
            <p className="text-[11px] font-medium text-[#738269]">Ineligible</p>
            <p className="mt-0.5 text-lg font-semibold text-red-700">
              {ineligibleItems.length}
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-700/30 bg-red-50 p-3 text-xs text-red-800"
          >
            {error}
          </div>
        )}

        {results ? (
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#828D6C]">
              Batch Results
            </p>
            <ul className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {results.map((item) => (
                <li
                  key={item.memberId}
                  className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                    item.status === "updated"
                      ? "border-[#172E23]/15 bg-[#DCEB97]/25 text-[#172E23]"
                      : "border-amber-200 bg-amber-50/70 text-amber-950"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-semibold">
                      #{item.memberId} &middot; {item.fullName}
                    </p>
                    {item.reason && <p className="mt-0.5 text-[11px]">{item.reason}</p>}
                    {item.status === "updated" && item.slug && (
                      <p className="mt-0.5 font-mono text-[11px] text-[#738269]">
                        Slug: {item.slug}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold uppercase">
                    {item.status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            {/* Action Selector */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setAction("enable");
                  setError("");
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                  action === "enable"
                    ? "bg-[#172E23] text-[#DCEB97]"
                    : "border border-[#172E23]/20 bg-white text-[#172E23] hover:bg-[#F5F4EE]"
                }`}
              >
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                Enable Public Listing
              </button>
              <button
                type="button"
                onClick={() => {
                  setAction("disable");
                  setError("");
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                  action === "disable"
                    ? "bg-[#172E23] text-[#DCEB97]"
                    : "border border-[#172E23]/20 bg-white text-[#172E23] hover:bg-[#F5F4EE]"
                }`}
              >
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                Disable Public Listing
              </button>
            </div>

            {action === "disable" ? (
              <div className="rounded-xl border border-[#172E23]/12 bg-[#F5F4EE] p-4 text-xs leading-relaxed text-[#172E23]">
                Disabling hides selected members from the Public Member Directory
                immediately (<code className="font-mono">public_directory_suppressed = true</code>)
                while preserving their existing public slugs and consent history.
              </div>
            ) : (
              <div className="space-y-3">
                {/* Ready with existing documented consent */}
                {readyItems.length > 0 && (
                  <div className="rounded-xl border border-[#172E23]/15 bg-[#DCEB97]/20 p-3.5">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-[#172E23]">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Ready for Immediate Activation ({readyItems.length})
                    </p>
                    <p className="mt-1 text-[11px] text-[#202520]/80">
                      These members already have valid documented consent. Missing slugs
                      will be generated automatically and any prior admin suppression
                      lifted.
                    </p>
                    <ul className="mt-2 space-y-1 text-xs text-[#172E23]">
                      {readyItems.map(({ member }) => (
                        <li key={member.id}>
                          &bull; #{member.id} {member.fullName} (
                          {member.publicDirectoryConsentSource || "documented"})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Per-member documented permission required */}
                {needsConsentItems.length > 0 && (
                  <div className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50/60 p-3.5">
                    <div>
                      <p className="text-xs font-semibold text-amber-950">
                        Per-Member Documented Permission Required ({needsConsentItems.length})
                      </p>
                      <p className="mt-0.5 text-[11px] text-amber-900">
                        Enter the specific documented authorization basis (10&ndash;300
                        characters) for each member you are enabling. Members left blank
                        will be safely skipped.
                      </p>
                    </div>
                    <div className="max-h-56 space-y-2.5 overflow-y-auto pr-1">
                      {needsConsentItems.map(({ member, summary }) => (
                        <div
                          key={member.id}
                          className="rounded-xl border border-amber-200 bg-white p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-[#172E23]">
                              #{member.id} &middot; {member.fullName}
                            </p>
                            <span className="text-[11px] text-amber-800">
                              {summary.hasWithdrawnConsent
                                ? "Previously Withdrawn"
                                : member.publicDirectoryConsent
                                  ? "Legacy Consent (Missing Metadata)"
                                  : "No Consent Recorded"}
                            </span>
                          </div>
                          <input
                            type="text"
                            maxLength={300}
                            value={perMemberBasis[String(member.id)] ?? ""}
                            onChange={(e) =>
                              setPerMemberBasis((prev) => ({
                                ...prev,
                                [String(member.id)]: e.target.value,
                              }))
                            }
                            placeholder="Documented authorization basis (e.g., Signed 2026 opt-in form on file)"
                            className={`mt-2 ${UI.input}`}
                          />
                          {summary.hasWithdrawnConsent && (
                            <label className="mt-2 flex items-start gap-2 text-[11px] text-amber-950">
                              <input
                                type="checkbox"
                                checked={Boolean(postWithdrawalConfirmed[member.id])}
                                onChange={(e) =>
                                  setPostWithdrawalConfirmed((prev) => ({
                                    ...prev,
                                    [member.id]: e.target.checked,
                                  }))
                                }
                                className="mt-0.5 h-3.5 w-3.5 accent-[#172E23]"
                              />
                              <span>
                                Confirm new post-withdrawal authorization received from
                                this member.
                              </span>
                            </label>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Ineligible (will be skipped) */}
                {ineligibleItems.length > 0 && (
                  <details className="rounded-xl border border-red-200 bg-red-50/60 p-3 text-xs text-red-900">
                    <summary className="flex cursor-pointer items-center gap-1.5 font-semibold">
                      <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                      Ineligible Members — Will Be Skipped ({ineligibleItems.length})
                    </summary>
                    <ul className="mt-2 space-y-1 pl-4 text-[11px]">
                      {ineligibleItems.map(({ member, summary }) => (
                        <li key={member.id} className="list-disc">
                          <strong>
                            #{member.id} {member.fullName}:
                          </strong>{" "}
                          {summary.ineligibilityReasons.join("; ")}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#172E23]/15 bg-[#F5F4EE] p-3 text-xs text-[#172E23]">
                  <input
                    type="checkbox"
                    checked={bulkConfirmed}
                    onChange={(e) => setBulkConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#172E23]"
                  />
                  <span>
                    I confirm that only eligible adult members with genuine, documented
                    public-directory permission should be enabled.
                  </span>
                </label>
              </div>
            )}
          </>
        )}
      </div>
    </AdminModal>
  );
}
