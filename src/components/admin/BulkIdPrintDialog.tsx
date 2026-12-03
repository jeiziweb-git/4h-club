"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Download, Eye, Printer } from "lucide-react";
import { AdminModal } from "@/components/AdminModal";
import { IdCardPreview } from "@/components/id-card/IdCardRenderer";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { toast } from "@/components/ui/toast";
import {
  PAPER_8X11_HEIGHT_PT,
  PAPER_8X11_WIDTH_PT,
  buildDuplexCalibrationPdfBytes,
  buildMembershipIdsPdfBytes,
  calculateExpectedPdfPages,
  computeDuplexSlots,
  computeSheetFoldSlots,
  triggerPdfDownload,
  type CardSpacingPreset,
  type DuplexFlipMode,
  type PdfLayoutPreset,
} from "@/lib/id-card-pdf";
import type { IdCardMemberData, IdTemplateConfig } from "@/lib/id-template";
import { UI } from "@/lib/ui";

export interface PrintableMemberItem {
  id: number;
  member: IdCardMemberData;
  missingFields: string[];
}

interface BulkIdPrintDialogProps {
  open: boolean;
  onClose: () => void;
  loading: boolean;
  error: string;
  items: PrintableMemberItem[];
  templateConfig: IdTemplateConfig | null;
  activeTemplateName: string;
  isSamplePreview?: boolean;
}

const PREFS_STORAGE_KEY = "4h_id_print_prefs_v1";

function loadSavedPrintPrefs(): {
  preset: PdfLayoutPreset;
  duplexFlip: DuplexFlipMode;
  spacing: CardSpacingPreset;
  showCutGuides: boolean;
} {
  const defaults = {
    preset: "sheet_fold" as PdfLayoutPreset,
    duplexFlip: "long_edge" as DuplexFlipMode,
    spacing: "standard" as CardSpacingPreset,
    showCutGuides: true,
  };
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<typeof defaults>;
    return {
      preset:
        parsed.preset === "sheet_fold" || parsed.preset === "duplex"
          ? parsed.preset
          : defaults.preset,
      duplexFlip:
        parsed.duplexFlip === "long_edge" || parsed.duplexFlip === "short_edge"
          ? parsed.duplexFlip
          : defaults.duplexFlip,
      spacing:
        parsed.spacing === "compact" ||
        parsed.spacing === "standard" ||
        parsed.spacing === "wide"
          ? parsed.spacing
          : defaults.spacing,
      showCutGuides:
        typeof parsed.showCutGuides === "boolean"
          ? parsed.showCutGuides
          : defaults.showCutGuides,
    };
  } catch {
    return defaults;
  }
}

export function BulkIdPrintDialog({
  open,
  onClose,
  loading,
  error,
  items,
  templateConfig,
  activeTemplateName,
  isSamplePreview = false,
}: BulkIdPrintDialogProps) {
  const [initialPrefs] = useState(loadSavedPrintPrefs);
  const [preset, setPreset] = useState<PdfLayoutPreset>(initialPrefs.preset);
  const [duplexFlip, setDuplexFlip] = useState<DuplexFlipMode>(initialPrefs.duplexFlip);
  const [spacing, setSpacing] = useState<CardSpacingPreset>(initialPrefs.spacing);
  const [showCutGuides, setShowCutGuides] = useState(initialPrefs.showCutGuides);
  const [excludeIncomplete, setExcludeIncomplete] = useState(false);
  const [showSheetPreview, setShowSheetPreview] = useState(true);
  const [previewDuplexSide, setPreviewDuplexSide] = useState<"front" | "back">("front");
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [exportError, setExportError] = useState("");

  useEffect(() => {
    try {
      window.localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({ preset, duplexFlip, spacing, showCutGuides })
      );
    } catch {
      // Ignore storage errors
    }
  }, [preset, duplexFlip, spacing, showCutGuides]);

  const incompleteItems = useMemo(
    () => items.filter((item) => item.missingFields.length > 0),
    [items]
  );

  const effectiveItems = useMemo(
    () =>
      excludeIncomplete
        ? items.filter((item) => item.missingFields.length === 0)
        : items,
    [excludeIncomplete, items]
  );

  const expectedPages = calculateExpectedPdfPages(effectiveItems.length, preset);
  const firstChunk = effectiveItems.slice(0, 4);

  const previewSlots = useMemo(() => {
    if (firstChunk.length === 0) return [];
    if (preset === "sheet_fold") {
      return computeSheetFoldSlots(firstChunk.length, spacing);
    }
    const { fronts, backs } = computeDuplexSlots(firstChunk.length, spacing, duplexFlip);
    return previewDuplexSide === "front" ? fronts : backs;
  }, [duplexFlip, firstChunk.length, preset, previewDuplexSide, spacing]);

  async function handleDownloadPdf() {
    if (!templateConfig || effectiveItems.length === 0) return;
    setExporting(true);
    setExportError("");
    setProgress({ done: 0, total: effectiveItems.length });
    const toastId = toast.loading(
      `Generating printable PDF for ${effectiveItems.length} member(s)...`
    );

    try {
      const bytes = await buildMembershipIdsPdfBytes(
        templateConfig,
        effectiveItems.map((i) => i.member),
        {
          preset,
          duplexFlip,
          spacing,
          showCutGuides,
          isSamplePreview,
          onProgress: (done, total) => setProgress({ done, total }),
        }
      );

      const dateTag = new Date().toISOString().slice(0, 10);
      const filename = isSamplePreview
        ? `4H-ID-SAMPLE-TEST-${preset}-${dateTag}.pdf`
        : effectiveItems.length === 1
          ? `4H-ID-${effectiveItems[0].member.membershipNumber}-${preset}.pdf`
          : `4H-IDs-Batch-${effectiveItems.length}-${preset}-${dateTag}.pdf`;

      triggerPdfDownload(bytes, filename);
      toast.success(`Printable PDF ready (${expectedPages} page(s)).`, { id: toastId });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to generate PDF.";
      setExportError(msg);
      toast.error(msg, { id: toastId });
    } finally {
      setExporting(false);
      setProgress(null);
    }
  }

  async function handleDownloadCalibration() {
    setExporting(true);
    setExportError("");
    try {
      const bytes = await buildDuplexCalibrationPdfBytes(spacing, duplexFlip);
      triggerPdfDownload(bytes, `4H-ID-Duplex-Calibration-${duplexFlip}.pdf`);
      toast.success("Duplex calibration sheet downloaded.");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to generate calibration sheet.";
      setExportError(msg);
      toast.error(msg);
    } finally {
      setExporting(false);
    }
  }

  return (
    <AdminModal
      open={open}
      onClose={() => {
        if (!exporting) onClose();
      }}
      title={isSamplePreview ? "Print Layout Preview & Test PDF" : "Printable Membership ID PDF"}
      subtitle={`Template: ${activeTemplateName} • Custom Paper: 8 × 11 inches (Portrait) • CR80 (85.60 × 53.98 mm)`}
      maxWidthClassName="max-w-4xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#828D6C]">
            {progress
              ? `Rendering ID ${progress.done} of ${progress.total}...`
              : `${effectiveItems.length} member(s) • ${expectedPages} PDF page(s)`}
          </div>
          <div className="flex flex-wrap gap-2">
            {preset === "duplex" && (
              <button
                type="button"
                disabled={exporting || loading}
                onClick={handleDownloadCalibration}
                className={UI.btnSecondary}
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                Calibration Sheet
              </button>
            )}
            <button
              type="button"
              disabled={exporting}
              onClick={onClose}
              className={UI.btnSecondary}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={loading || exporting || !templateConfig || effectiveItems.length === 0}
              onClick={handleDownloadPdf}
              className={UI.btnPrimary}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {exporting
                ? "Generating PDF..."
                : isSamplePreview
                  ? "Download Test PDF"
                  : "Download Printable PDF"}
            </button>
          </div>
        </div>
      }
    >
      {loading ? (
        <div className="py-10 text-center text-sm text-[#828D6C]">
          Preparing approved member records and active ID template...
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-700/25 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      ) : (
        <div className="space-y-5">
          {exportError && (
            <div className="rounded-xl border border-red-700/25 bg-red-50 p-3.5 text-sm text-red-800">
              {exportError}
            </div>
          )}

          {incompleteItems.length > 0 && !isSamplePreview && (
            <div className="rounded-xl border border-amber-700/30 bg-amber-50 p-4 text-xs text-amber-950">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4 text-amber-700" aria-hidden="true" />
                  <span>
                    {incompleteItems.length} selected member(s) have missing active template fields
                  </span>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={excludeIncomplete}
                    onChange={(e) => setExcludeIncomplete(e.target.checked)}
                  />
                  Exclude incomplete members
                </label>
              </div>
              <ul className="mt-2 max-h-24 space-y-1 overflow-y-auto text-[11px] text-amber-900">
                {incompleteItems.map((item) => (
                  <li key={item.id}>
                    <strong>{item.member.fullName}</strong> ({item.member.membershipNumber}):
                    missing {item.missingFields.join(", ")}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Print Settings */}
          <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#172E23]/12 bg-[#F5F4EE]/70 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#172E23]">
                Layout Preset
              </label>
              <CustomSelect
                aria-label="Layout Preset"
                size="sm"
                value={preset}
                onValueChange={(v) => setPreset(v as PdfLayoutPreset)}
                options={[
                  { value: "sheet_fold", label: "4 IDs — Front & Back on One Sheet" },
                  { value: "duplex", label: "4 IDs — Double-Sided Printing" },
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

            <div className="flex flex-col justify-end gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#172E23]">
                <input
                  type="checkbox"
                  checked={showCutGuides}
                  onChange={(e) => setShowCutGuides(e.target.checked)}
                />
                Show Cut / Fold Guides
              </label>
              <button
                type="button"
                onClick={() => setShowSheetPreview((p) => !p)}
                className="inline-flex items-center gap-1.5 text-left text-xs font-semibold text-[#172E23] underline"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                {showSheetPreview ? "Hide First Sheet Preview" : "Preview First Sheet"}
              </button>
            </div>
          </div>

          {/* Scaled 8 x 11 First Sheet Preview */}
          {showSheetPreview && templateConfig && firstChunk.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#828D6C]">
                <span>
                  First Sheet Preview (8 × 11 in • Print at <strong>Actual Size / 100%</strong>)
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
                      Page 1: Fronts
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
                      Page 2: Backs
                    </button>
                  </div>
                )}
              </div>

              <div className="mx-auto w-full max-w-[440px] rounded-xl border border-[#172E23]/20 bg-[#E9E8E0] p-3">
                <div
                  className="relative w-full overflow-hidden bg-white shadow-sm"
                  style={{
                    aspectRatio: `${PAPER_8X11_WIDTH_PT} / ${PAPER_8X11_HEIGHT_PT}`,
                  }}
                >
                  {previewSlots.map((slot, idx) => {
                    const memberItem = firstChunk[slot.memberIndex];
                    if (!memberItem) return null;
                    const leftPct = (slot.x / PAPER_8X11_WIDTH_PT) * 100;
                    // Convert PDF bottom-left y to CSS top %
                    const topPct =
                      ((PAPER_8X11_HEIGHT_PT - (slot.y + slot.height)) /
                        PAPER_8X11_HEIGHT_PT) *
                      100;
                    const widthPct = (slot.width / PAPER_8X11_WIDTH_PT) * 100;
                    const heightPct = (slot.height / PAPER_8X11_HEIGHT_PT) * 100;

                    return (
                      <div
                        key={`${slot.memberIndex}-${slot.side}-${idx}`}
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
                          member={memberItem.member}
                          isSamplePreview={isSamplePreview}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </AdminModal>
  );
}
