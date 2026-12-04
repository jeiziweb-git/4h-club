"use client";

import { useState } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import { AdminModal } from "@/components/AdminModal";
import { UI } from "@/lib/ui";

export interface DeleteMemberTarget {
  id: number;
  fullName: string;
  membershipNumber?: string | null;
}

interface DeleteMembersConfirmModalProps {
  open: boolean;
  onClose: () => void;
  targets: DeleteMemberTarget[];
  loading: boolean;
  error: string;
  onConfirm: () => Promise<void> | void;
}

export function DeleteMembersConfirmModal({
  open,
  onClose,
  targets,
  loading,
  error,
  onConfirm,
}: DeleteMembersConfirmModalProps) {
  const [confirmText, setConfirmText] = useState("");

  const handleClose = () => {
    if (loading) return;
    setConfirmText("");
    onClose();
  };

  const isBulk = targets.length > 1;
  const canConfirm = confirmText === "DELETE" && targets.length > 0 && !loading;

  return (
    <AdminModal
      open={open}
      onClose={handleClose}
      title="Delete Member Permanently?"
      subtitle={
        isBulk
          ? `${targets.length} member records selected for permanent deletion`
          : "Permanent super admin member record removal"
      }
      maxWidthClassName="max-w-lg"
      footer={
        <>
          <button
            type="button"
            disabled={loading}
            onClick={handleClose}
            className={UI.btnSecondary}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => void onConfirm()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-red-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {loading
              ? "Deleting..."
              : isBulk
                ? `Delete ${targets.length} Members Permanently`
                : "Delete Member Permanently"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border border-red-700/25 bg-red-50 p-4 text-xs leading-relaxed text-red-950">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
            aria-hidden="true"
          />
          <div className="space-y-1.5">
            <p className="font-semibold text-red-900">
              This action permanently removes the selected member records and
              associated private membership data. This action cannot be undone.
            </p>
            <p className="text-red-900/85">
              Affected records ({targets.length} member
              {targets.length === 1 ? "" : "s"}): member profile, membership
              history, chapter affiliation history, officer assignments,
              duplicate review flags, farm-member links, OTP/Digital ID access,
              and member-owned private photos. Unrelated farms, chapters, and
              issued Membership ID number sequences remain preserved.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#172E23]/12 bg-[#F5F4EE]/75 p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#828D6C]">
            Selected Member{targets.length === 1 ? "" : "s"} ({targets.length})
          </p>
          <ul className="mt-2 max-h-36 space-y-1.5 overflow-y-auto text-xs text-[#172E23]">
            {targets.map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5"
              >
                <span className="truncate font-medium">{t.fullName}</span>
                <span className="shrink-0 font-mono text-[11px] text-[#828D6C]">
                  {t.membershipNumber || `Record #${t.id}`}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <label
            htmlFor="confirm-permanent-delete-input"
            className="block text-xs font-semibold text-[#172E23]"
          >
            Type <span className="font-mono text-red-700">DELETE</span> to
            confirm:
          </label>
          <input
            id="confirm-permanent-delete-input"
            type="text"
            autoComplete="off"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="Type DELETE"
            className="mt-1.5 w-full rounded-xl border border-[#172E23]/20 bg-white px-3.5 py-2 text-sm text-[#172E23] focus:border-red-700 focus:outline-none"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-700/25 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
          >
            {error}
          </div>
        )}
      </div>
    </AdminModal>
  );
}
