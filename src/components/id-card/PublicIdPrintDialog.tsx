"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Printer } from "lucide-react";
import { AdminModal } from "@/components/AdminModal";
import { IdCardPreview } from "@/components/id-card/IdCardRenderer";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { toast } from "@/components/ui/toast";
import {
  PAPER_8X11_HEIGHT_PT,
  PAPER_8X11_WIDTH_PT,
  buildMembershipIdsPdfBytes,
  calculateExpectedPdfPages,
  computeDuplexSlots,
  computeSheetFoldSlots,
  triggerPdfDownload,
  type CardSpacingPreset,
  type DuplexFlipMode,
  type PdfLayoutPreset,
} from "@/lib/id-card-pdf";
import type {
  IdCardMemberData,
  IdTemplateRecord,
} from "@/lib/id-template";
import { UI } from "@/lib/ui";

export interface PublicPrintMemberPayload extends IdCardMemberData {
  activeTemplate?: IdTemplateRecord | null;
}

interface PublicIdPrintDialogProps {
  open: boolean;
  onClose: () => void;
  initialCard: PublicPrintMemberPayload;
  onSessionExpired: () => void;
}

export function PublicIdPrintDialog({
  open,
  onClose,
  initialCard,
  onSessionExpired,
}: PublicIdPrintDialogProps) {
  const [preset, setPreset] = useState<PdfLayoutPreset>("sheet_fold");
  const [duplexFlip, setDuplexFlip] = useState<DuplexFlipMode>("long_edge");
  const [spacing, setSpacing] = useState<CardSpacingPreset>("standard");
  const [showCutGuides, setShowCutGuides] = useState(true);
  const [previewDuplexSide, setPreviewDuplexSide] = useState<"front" | "back">("front");
  const [loading, setLoading] = useState(false);
  const [exportingAction, setExportingAction] = useState<"download" | "print" | null>(
    null
  );
  const [error, setError] = useState("");
  const [fetchedCard, setFetchedCard] = useState<PublicPrintMemberPayload | null>(
    null
  );

  useEffect(() => {
    if (!open) return;
    let active = true;

    (async () => {
      try {
        const res = await fetch("/api/membership/digital-id/pdf", {
          cache: "no-store",
        });
        if (!active) return;
        if (res.status === 401 || res.status === 403) {
          onSessionExpired();
          onClose();
          return;
        }
        const data = (await res.json()) as PublicPrintMemberPayload & {
          error?: string;
        };
        if (!res.ok) {
          setError(data.error || "Unable to load printable ID layout.");
          return;
        }
        setError("");
        setFetchedCard(data);
      } catch {
        if (active) {
          setError("Unable to verify your Digital ID session. Please try again.");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [open, onClose, onSessionExpired]);

  const freshCard = fetchedCard ?? initialCard;
  const templateConfig = freshCard.activeTemplate?.config ?? null;
  const expectedPages = calculateExpectedPdfPages(1, preset);

  const previewSlots = useMemo(() => {
    if (preset === "sheet_fold") {
      return computeSheetFoldSlots(1, spacing);
    }
    const { fronts, backs } = computeDuplexSlots(1, spacing, duplexFlip);
    return previewDuplexSide === "front" ? fronts : backs;
  }, [duplexFlip, preset, previewDuplexSide, spacing]);

  async function buildValidatedPdfBytes(): Promise<{
    bytes: Uint8Array;
    filename: string;
  } | null> {
    setError("");
    const authCheck = await fetch("/api/membership/digital-id/pdf", {
      cache: "no-store",
    });
    if (authCheck.status === 401 || authCheck.status === 403) {
      onSessionExpired();
      onClose();
      return null;
    }
    const verifiedPayload = (await authCheck.json()) as PublicPrintMemberPayload & {
      error?: string;
    };
    if (!authCheck.ok || !verifiedPayload.activeTemplate?.config) {
      throw new Error(
        verifiedPayload.error || "Active Membership ID template is unavailable."
      );
    }
    setFetchedCard(verifiedPayload);

    const bytes = await buildMembershipIdsPdfBytes(
      verifiedPayload.activeTemplate.config,
      [verifiedPayload],
      {
        preset,
        duplexFlip,
        spacing,
        showCutGuides,
      }
    );

    const filename = `4H-ID-${verifiedPayload.membershipNumber}-${preset}.pdf`;
    return { bytes, filename };
  }

  async function handleDownloadPdf() {
    setExportingAction("download");
    const toastId = toast.loading("Generating printable Membership ID PDF...");
    try {
      const result = await buildValidatedPdfBytes();
      if (!result) {
        toast.error("Your Digital ID session expired. Please verify again.", {
          id: toastId,
        });
        return;
      }
      triggerPdfDownload(result.bytes, result.filename);
      toast.success(`Printable PDF ready (${expectedPages} page(s)).`, {
        id: toastId,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to generate PDF.";
      setError(msg);
      toast.error(msg, { id: toastId });
    } finally {
      setExportingAction(null);
    }
  }

  async function handleOpenPdfForPrint() {
    setExportingAction("print");
    const toastId = toast.loading("Preparing PDF for printing...");
    try {
      const result = await buildValidatedPdfBytes();
      if (!result) {
        toast.error("Your Digital ID session expired. Please verify again.", {
          id: toastId,
        });
        return;
      }
      const copy = new Uint8Array(result.bytes.byteLength);
      copy.set(result.bytes);
      const blob = new Blob([copy.buffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const opened = window.open(url, "_blank", "noopener");
      if (!opened) {
        triggerPdfDownload(result.bytes, result.filename);
        toast.success(
          "Popup blocked — PDF downloaded instead. Print at Actual Size (100%).",
          { id: toastId }
        );
      } else {
        toast.success("PDF opened. Print at Actual Size (100%).", {
          id: toastId,
        });
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to prepare PDF.";
      setError(msg);
      toast.error(msg, { id: toastId });
    } finally {
      setExportingAction(null);
    }
  }

  const busy = loading || exportingAction !== null;

  return (
    <AdminModal
      open={open}
      onClose={() => {
        if (exportingAction === null) onClose();
      }}
      title="Print Layout Preview"
      subtitle="Paper Size: 8 × 11 inches (Portrait) • CR80 (85.60 × 53.98 mm) • Print Scale: Actual Size / 100%"
      maxWidthClassName="max-w-3xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3 pb-[env(safe-area-inset-bottom)]">
          <span className="text-xs text-[#828D6C]">
            {expectedPages} PDF page{expectedPages === 1 ? "" : "s"} • 8 × 11 in
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exportingAction !== null}
              onClick={onClose}
              className={UI.btnSecondary}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || !templateConfig}
              onClick={handleOpenPdfForPrint}
              className={UI.btnSecondary}
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              {exportingAction === "print" ? "Preparing..." : "Print PDF"}
            </button>
            <button
              type="button"
              disabled={busy || !templateConfig}
              onClick={handleDownloadPdf}
              className={UI.btnPrimary}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {exportingAction === "download"
                ? "Generating PDF..."
                : "Download Printable PDF"}
            </button>
          </div>
        </div>
      }
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-700/25 bg-red-50 p-3.5 text-sm text-red-800">
          {error}
        </div>
      )}

      {!templateConfig ? (
        <div className="py-8 text-center text-sm text-[#828D6C]">
          Active Membership ID template is currently unavailable.
        </div>
      ) : (
        <div className="space-y-5">
          {/* Single-Member Print Options */}
          <div className="grid grid-cols-1 gap-3.5 rounded-2xl border border-[#172E23]/12 bg-[#F5F4EE]/75 p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#172E23]">
                Print Arrangement
              </label>
              <CustomSelect
                aria-label="Print Arrangement"
                size="sm"
                value={preset}
                onValueChange={(v) => setPreset(v as PdfLayoutPreset)}
                options={[
                  {
                    value: "sheet_fold",
                    label: "Front & Back on One Sheet",
                  },
                  {
                    value: "duplex",
                    label: "Double-Sided Printing",
                  },
                ]}
              />
            </div>

            {preset === "duplex" && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#172E23]">
                  Duplex Flip
                </label>
                <CustomSelect
                  aria-label="Duplex Flip"
                  size="sm"
                  value={duplexFlip}
                  onValueChange={(v) => setDuplexFlip(v as DuplexFlipMode)}
                  options={[
                    { value: "long_edge", label: "Long-Edge Flip" },
                    { value: "short_edge", label: "Short-Edge Flip (180°)" },
                  ]}
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#172E23]">
                Card Spacing
              </label>
              <CustomSelect
                aria-label="Card Spacing"
                size="sm"
                value={spacing}
                onValueChange={(v) => setSpacing(v as CardSpacingPreset)}
                options={[
                  { value: "compact", label: "Compact" },
                  { value: "standard", label: "Standard" },
                  { value: "wide", label: "Wide" },
                ]}
              />
            </div>

            <div className="flex items-center sm:col-span-2 lg:col-span-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#172E23]">
                <input
                  type="checkbox"
                  checked={showCutGuides}
                  onChange={(e) => setShowCutGuides(e.target.checked)}
                />
                Show Cut / Fold Guides
              </label>
            </div>
          </div>

          {/* Scaled 8 x 11 Sheet Preview */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#828D6C]">
              <span>
                Sheet Preview (8 × 11 in • Print at{" "}
                <strong>Actual Size / 100%</strong>)
              </span>
              {preset === "duplex" && (
                <div className="inline-flex rounded-full border border-[#172E23]/15 bg-[#F5F4EE] p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewDuplexSide("front")}
                    className={`rounded-full px-3 py-1 text-[11px] font-medium ${
                      previewDuplexSide === "front"
                        ? "bg-[#172E23] text-white"
                        : "text-[#172E23]"
                    }`}
                  >
                    Page 1: Front
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDuplexSide("back")}
                    className={`rounded-full px-3 py-1 text-[11px] font-medium ${
                      previewDuplexSide === "back"
                        ? "bg-[#172E23] text-white"
                        : "text-[#172E23]"
                    }`}
                  >
                    Page 2: Back
                  </button>
                </div>
              )}
            </div>

            <div className="mx-auto w-full max-w-[420px] rounded-xl border border-[#172E23]/20 bg-[#E9E8E0] p-3">
              <div
                className="relative w-full overflow-hidden bg-white shadow-sm"
                style={{
                  aspectRatio: `${PAPER_8X11_WIDTH_PT} / ${PAPER_8X11_HEIGHT_PT}`,
                }}
              >
                {previewSlots.map((slot, idx) => {
                  const leftPct = (slot.x / PAPER_8X11_WIDTH_PT) * 100;
                  const topPct =
                    ((PAPER_8X11_HEIGHT_PT - (slot.y + slot.height)) /
                      PAPER_8X11_HEIGHT_PT) *
                    100;
                  const widthPct = (slot.width / PAPER_8X11_WIDTH_PT) * 100;
                  const heightPct = (slot.height / PAPER_8X11_HEIGHT_PT) * 100;

                  return (
                    <div
                      key={`${slot.side}-${idx}`}
                      style={{
                        position: "absolute",
                        left: `${leftPct}%`,
                        top: `${topPct}%`,
                        width: `${widthPct}%`,
                        height: `${heightPct}%`,
                        transform:
                          slot.rotateDeg === 180 ? "rotate(180deg)" : undefined,
                        outline: showCutGuides
                          ? "1px dashed rgba(23, 46, 35, 0.35)"
                          : undefined,
                      }}
                    >
                      <IdCardPreview
                        side={
                          slot.side === "front"
                            ? templateConfig.front
                            : templateConfig.back
                        }
                        member={freshCard}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminModal>
  );
}
