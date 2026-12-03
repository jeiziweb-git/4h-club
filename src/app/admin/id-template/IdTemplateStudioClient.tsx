"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Building2,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Hash,
  Image as ImageIcon,
  Layers,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Type,
  Upload,
  User,
  X,
} from "lucide-react";
import { AdminModal } from "@/components/AdminModal";
import { BulkIdPrintDialog } from "@/components/admin/BulkIdPrintDialog";
import { IdCardPreview } from "@/components/id-card/IdCardRenderer";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { toast } from "@/components/ui/toast";
import { useUnsavedChangesWarning } from "@/components/ui/unsaved-changes-dialog";
import { downloadIdCardSidePng } from "@/lib/id-card-canvas";
import {
  ID_CARD_HEIGHT,
  ID_CARD_MM_HEIGHT,
  ID_CARD_MM_WIDTH,
  ID_CARD_WIDTH,
  SAMPLE_ID_MEMBER,
  clampElementToCard,
  createDefaultIdTemplateConfig,
  idTemplateBackgroundUrl,
  isTextElementType,
  type IdFontFamily,
  type IdFontWeight,
  type IdPhotoFit,
  type IdTemplateConfig,
  type IdTemplateElement,
  type IdTemplateElementType,
  type IdTemplateRecord,
  type IdTextAlign,
} from "@/lib/id-template";
import { UI } from "@/lib/ui";

type CardSide = "front" | "back";

interface StudioLoadResponse {
  draft: IdTemplateRecord | null;
  active: IdTemplateRecord | null;
  hasActiveTemplate: boolean;
  migrationMissing: boolean;
  storageConfigured: boolean;
  sampleQrDataUrl: string;
}

const ELEMENT_PALETTE: Array<{
  type: IdTemplateElementType;
  label: string;
  defaultSize: { width: number; height: number };
}> = [
  { type: "member_photo", label: "Member Photo", defaultSize: { width: 190, height: 230 } },
  { type: "last_name", label: "Last Name", defaultSize: { width: 240, height: 30 } },
  { type: "first_name", label: "First Name", defaultSize: { width: 240, height: 30 } },
  { type: "middle_name", label: "Middle Name", defaultSize: { width: 220, height: 30 } },
  { type: "birthdate", label: "Birthdate", defaultSize: { width: 180, height: 26 } },
  { type: "address", label: "Address", defaultSize: { width: 520, height: 44 } },
  { type: "sex_assigned_at_birth", label: "Sex Assigned at Birth", defaultSize: { width: 140, height: 26 } },
  { type: "contact_number", label: "Contact Number", defaultSize: { width: 200, height: 26 } },
  { type: "chapter_name", label: "Chapter", defaultSize: { width: 340, height: 28 } },
  { type: "date_issued", label: "Date Issued", defaultSize: { width: 200, height: 28 } },
  { type: "membership_id", label: "Membership ID Number", defaultSize: { width: 280, height: 32 } },
  { type: "emergency_contact_name", label: "Emergency Contact Name", defaultSize: { width: 360, height: 28 } },
  { type: "emergency_contact_number", label: "Emergency Contact Number", defaultSize: { width: 320, height: 28 } },
  { type: "emergency_contact_address", label: "Emergency Contact Address", defaultSize: { width: 640, height: 46 } },
  { type: "signature_image", label: "Signature Image", defaultSize: { width: 180, height: 60 } },
  { type: "qr_code", label: "QR Code", defaultSize: { width: 140, height: 140 } },
  { type: "organization_logo", label: "Organization Logo", defaultSize: { width: 72, height: 72 } },
  { type: "custom_text", label: "Custom Text", defaultSize: { width: 300, height: 32 } },
];

function ElementIcon({ type }: { type: IdTemplateElementType }) {
  switch (type) {
    case "member_photo":
      return <User className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "full_name":
      return <Type className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "membership_id":
      return <Hash className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "chapter_name":
    case "organization_name":
      return <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "organization_logo":
      return <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "qr_code":
      return <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />;
    default:
      return <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
}

export function IdTemplateStudioClient() {
  const [loading, setLoading] = useState(true);
  const [savingAction, setSavingAction] = useState<"save_draft" | "apply" | null>(null);
  const [uploadingSide, setUploadingSide] = useState<CardSide | null>(null);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const [templateName, setTemplateName] = useState("Official 4-H Membership ID");
  const [config, setConfig] = useState<IdTemplateConfig>(() => createDefaultIdTemplateConfig());
  const [savedSnapshot, setSavedSnapshot] = useState<string>("");
  const [activeRecord, setActiveRecord] = useState<IdTemplateRecord | null>(null);
  const [, setDraftRecord] = useState<IdTemplateRecord | null>(null);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [storageConfigured, setStorageConfigured] = useState(true);
  const [sampleQrDataUrl, setSampleQrDataUrl] = useState("");

  const [activeSide, setActiveSide] = useState<CardSide>("front");
  const [selectedElementId, setSelectedElementId] = useState<string | null>("front-full-name");
  const [lastRemoved, setLastRemoved] = useState<{
    side: CardSide;
    element: IdTemplateElement;
    index: number;
  } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [applyConfirmOpen, setApplyConfirmOpen] = useState(false);
  const [exportingSample, setExportingSample] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/id-template", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to load ID Template Studio.");
        }
        return data as StudioLoadResponse;
      })
      .then((data) => {
        if (!active) return;
        const initialSource = data.draft ?? data.active;
        const nextName = initialSource?.name || "Official 4-H Membership ID";
        const nextConfig = initialSource?.config || createDefaultIdTemplateConfig();

        setTemplateName(nextName);
        setConfig(nextConfig);
        setDraftRecord(data.draft);
        setActiveRecord(data.active);
        setMigrationMissing(data.migrationMissing);
        setStorageConfigured(data.storageConfigured);
        setSampleQrDataUrl(data.sampleQrDataUrl || "");

        if (initialSource) {
          setSavedSnapshot(JSON.stringify({ name: nextName, config: nextConfig }));
        } else {
          setSavedSnapshot("");
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load ID Template Studio.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const currentSnapshot = useMemo(
    () => JSON.stringify({ name: templateName, config }),
    [templateName, config]
  );
  const hasUnsavedChanges = savedSnapshot === "" ? true : currentSnapshot !== savedSnapshot;
  useUnsavedChangesWarning(hasUnsavedChanges);
  const draftDiffersFromActive = useMemo(() => {
    if (!activeRecord) return true;
    return (
      JSON.stringify({ name: templateName, config }) !==
      JSON.stringify({ name: activeRecord.name, config: activeRecord.config })
    );
  }, [activeRecord, templateName, config]);

  const sideConfig = config[activeSide];
  const selectedElement = useMemo(
    () => sideConfig.elements.find((e) => e.id === selectedElementId) ?? null,
    [sideConfig.elements, selectedElementId]
  );

  const sampleMember = useMemo(
    () => ({
      ...SAMPLE_ID_MEMBER,
      qrDataUrl: sampleQrDataUrl,
    }),
    [sampleQrDataUrl]
  );

  function updateSideConfig(updater: (prev: IdTemplateConfig[CardSide]) => IdTemplateConfig[CardSide]) {
    setConfig((prev) => ({
      ...prev,
      [activeSide]: updater(prev[activeSide]),
    }));
  }

  function updateElement(id: string, patch: Partial<IdTemplateElement>) {
    updateSideConfig((prevSide) => ({
      ...prevSide,
      elements: prevSide.elements.map((el) =>
        el.id === id ? clampElementToCard({ ...el, ...patch }) : el
      ),
    }));
  }

  function handleMoveElement(id: string, x: number, y: number) {
    updateElement(id, { x, y });
  }

  function handleResizeElement(id: string, width: number, height: number) {
    updateElement(id, { width, height });
  }

  function handleAddElement(type: IdTemplateElementType) {
    const existing = sideConfig.elements.find((e) => e.type === type && type !== "custom_text");
    if (existing) {
      updateElement(existing.id, { visible: true });
      setSelectedElementId(existing.id);
      return;
    }

    const paletteItem = ELEMENT_PALETTE.find((p) => p.type === type)!;
    const newId = `${activeSide}-${type}-${Date.now()}`;
    const newEl: IdTemplateElement = clampElementToCard({
      id: newId,
      type,
      label:
        type === "custom_text"
          ? `Custom Text ${sideConfig.elements.filter((e) => e.type === "custom_text").length + 1}`
          : paletteItem.label,
      x: Math.round((ID_CARD_WIDTH - paletteItem.defaultSize.width) / 2),
      y: Math.round((ID_CARD_HEIGHT - paletteItem.defaultSize.height) / 2),
      width: paletteItem.defaultSize.width,
      height: paletteItem.defaultSize.height,
      visible: true,
      ...(isTextElementType(type)
        ? {
            text:
              type === "custom_text"
                ? "Custom text label"
                : type === "organization_name"
                  ? "4-H CLUB CALAPAN CITY FEDERATION"
                  : undefined,
            fontFamily: type === "membership_id" ? "mono" : "sans",
            fontSize: type === "full_name" ? 28 : 18,
            fontWeight: type === "full_name" ? "700" : "500",
            color: "#172E23",
            textAlign: "left",
          }
        : { borderRadius: type === "organization_logo" ? 36 : 8 }),
    });

    updateSideConfig((prevSide) => ({
      ...prevSide,
      elements: [...prevSide.elements, newEl],
    }));
    setSelectedElementId(newId);
  }

  function handleDeleteElement(id: string) {
    const idx = sideConfig.elements.findIndex((e) => e.id === id);
    if (idx === -1) return;
    const removed = sideConfig.elements[idx];

    setLastRemoved({ side: activeSide, element: removed, index: idx });
    updateSideConfig((prevSide) => ({
      ...prevSide,
      elements: prevSide.elements.filter((e) => e.id !== id),
    }));
    if (selectedElementId === id) {
      setSelectedElementId(null);
    }
  }

  function handleUndoRemove() {
    if (!lastRemoved) return;
    const { side, element, index } = lastRemoved;
    setConfig((prev) => {
      const targetElements = [...prev[side].elements];
      const safeIndex = Math.max(0, Math.min(index, targetElements.length));
      targetElements.splice(safeIndex, 0, element);
      return {
        ...prev,
        [side]: {
          ...prev[side],
          elements: targetElements,
        },
      };
    });
    setActiveSide(side);
    setSelectedElementId(element.id);
    setLastRemoved(null);
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (previewOpen || !selectedElementId) return;
      if (e.key !== "Delete" && e.key !== "Backspace") return;

      const activeEl = document.activeElement as HTMLElement | null;
      const tag = activeEl?.tagName?.toUpperCase();
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        activeEl?.isContentEditable
      ) {
        return;
      }

      e.preventDefault();
      const idx = config[activeSide].elements.findIndex((el) => el.id === selectedElementId);
      if (idx === -1) return;
      const removed = config[activeSide].elements[idx];
      setLastRemoved({ side: activeSide, element: removed, index: idx });
      setConfig((prev) => ({
        ...prev,
        [activeSide]: {
          ...prev[activeSide],
          elements: prev[activeSide].elements.filter((el) => el.id !== selectedElementId),
        },
      }));
      setSelectedElementId(null);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeSide, config, previewOpen, selectedElementId]);

  async function handleBackgroundUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Only PNG, JPEG, and WebP background images are accepted.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Background image must be 5 MB or smaller.");
      return;
    }

    setError("");
    setStatusMessage("");
    setUploadingSide(activeSide);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("side", activeSide);

      const res = await fetch("/api/admin/id-template/background", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Failed to upload background image.";
        setError(msg);
        toast.error(msg);
        return;
      }

      updateSideConfig((prevSide) => ({
        ...prevSide,
        backgroundKey: data.key,
      }));
      const msg = `${activeSide === "front" ? "Front" : "Back"} background uploaded to Supabase Storage. Save Draft or Apply Template to persist.`;
      setStatusMessage(msg);
      toast.success(`${activeSide === "front" ? "Front" : "Back"} background uploaded.`);
    } catch {
      const msg = "Network error while uploading background image.";
      setError(msg);
      toast.error(msg);
    } finally {
      setUploadingSide(null);
    }
  }

  async function handleSaveOrApply(action: "save_draft" | "apply") {
    setError("");
    setStatusMessage("");
    setSavingAction(action);

    try {
      const res = await fetch("/api/admin/id-template", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          name: templateName.trim() || "Official 4-H Membership ID",
          config,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Failed to save template configuration.";
        setError(msg);
        toast.error(msg);
        return;
      }

      setDraftRecord(data.draft);
      if (data.active) {
        setActiveRecord(data.active);
      }
      setSavedSnapshot(JSON.stringify({ name: data.draft.name, config: data.draft.config }));
      const msg =
        action === "apply"
          ? "Template saved and activated. All new Digital Membership ID downloads now use this official design."
          : "Draft saved to Supabase. Your active downloadable template was not changed.";
      setStatusMessage(msg);
      toast.success(
        action === "apply"
          ? "Official ID template applied and activated."
          : "ID template draft saved."
      );
      if (action === "apply") {
        setApplyConfirmOpen(false);
      }
    } catch {
      const msg = "Network error while saving template to Supabase.";
      setError(msg);
      toast.error(msg);
    } finally {
      setSavingAction(null);
    }
  }

  async function handleDownloadSamplePng(side: CardSide) {
    setExportingSample(true);
    setError("");
    try {
      await downloadIdCardSidePng(
        config[side],
        sampleMember,
        `4H-ID-SAMPLE-${side.toUpperCase()}.png`,
        { isSamplePreview: true }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export sample PNG.");
    } finally {
      setExportingSample(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#172E23]/12 bg-white p-12 text-center text-sm text-[#828D6C]">
        Loading Membership ID Template Studio...
      </div>
    );
  }

  const currentBgUrl = idTemplateBackgroundUrl(sideConfig.backgroundKey);

  return (
    <div className="space-y-6">
      {/* Studio Header */}
      <header className="flex flex-col gap-4 rounded-2xl border border-[#172E23]/12 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="hidden text-xl font-semibold text-[#172E23] lg:block">
              Membership ID Template
            </h1>
            {hasUnsavedChanges ? (
              <span className="inline-flex items-center rounded-full border border-amber-700/25 bg-amber-50 px-3 py-0.5 text-xs font-medium text-amber-800">
                Unsaved Changes
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/20 bg-[#DCEB97]/40 px-3 py-0.5 text-xs font-medium text-[#172E23]">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Draft Saved
              </span>
            )}

            {activeRecord ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#172E23] px-3 py-0.5 text-xs font-medium text-white">
                <ShieldCheck className="h-3.5 w-3.5 text-[#DCEB97]" aria-hidden="true" />
                Active Template{draftDiffersFromActive ? " (Draft Differs)" : " (Up to Date)"}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full border border-[#172E23]/15 bg-[#F5F4EE] px-3 py-0.5 text-xs font-medium text-[#828D6C]">
                No Active Custom Template (Using Default ID Design)
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[#828D6C]">
            CR80 Standard ({ID_CARD_MM_WIDTH} mm × {ID_CARD_MM_HEIGHT} mm) &middot; Drag elements on
            the canvas and customize typography for official Digital Membership ID downloads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className={UI.btnSecondary}
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            Preview
          </button>
          <button
            type="button"
            onClick={() => setPrintPreviewOpen(true)}
            className={UI.btnSecondary}
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print Layout Preview
          </button>
          <button
            type="button"
            disabled={savingAction !== null || migrationMissing}
            onClick={() => handleSaveOrApply("save_draft")}
            className={UI.btnSecondary}
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {savingAction === "save_draft" ? "Saving Draft..." : "Save Draft"}
          </button>
          <button
            type="button"
            disabled={savingAction !== null || migrationMissing}
            onClick={() => setApplyConfirmOpen(true)}
            className={UI.btnPrimary}
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            {savingAction === "apply" ? "Applying..." : "Apply Template"}
          </button>
        </div>
      </header>

      {migrationMissing && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-700/30 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <strong>Database migration required:</strong> Run{" "}
          <code>supabase/manual-migrations/07_membership_id_templates.sql</code> in the Supabase
          Dashboard SQL Editor before saving or applying templates.
        </div>
      )}

      {!storageConfigured && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-700/30 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <strong>Supabase Storage not configured:</strong> Set{" "}
          <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>SUPABASE_SERVICE_ROLE_KEY</code> to
          upload custom front/back background images.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-700/30 bg-red-50 p-4 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="rounded-2xl border border-[#172E23]/20 bg-[#DCEB97]/35 p-4 text-sm text-[#172E23]"
        >
          {statusMessage}
        </div>
      )}

      {/* 3-Panel Studio Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Panel — Design Elements */}
        <aside className="space-y-5 rounded-2xl border border-[#172E23]/12 bg-white p-5 shadow-sm xl:col-span-3">
          <div>
            <h2 className="text-sm font-semibold text-[#172E23]">Design Elements</h2>
            <p className="mt-0.5 text-xs text-[#828D6C]">
              Editing {activeSide === "front" ? "Front" : "Back"} of ID
            </p>
          </div>

          {/* Background Quick Card */}
          <div className="rounded-xl border border-[#172E23]/12 bg-[#F5F4EE]/70 p-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#172E23]">
                <ImageIcon className="h-4 w-4 text-[#828D6C]" aria-hidden="true" />
                Background
              </span>
              <button
                type="button"
                onClick={() => setSelectedElementId(null)}
                className="text-xs font-medium text-[#172E23] underline hover:opacity-80"
              >
                Edit
              </button>
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleBackgroundUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingSide !== null}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#172E23]/20 bg-white px-3 py-1.5 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                {uploadingSide === activeSide
                  ? "Uploading..."
                  : currentBgUrl
                    ? "Replace Background"
                    : "Upload Image"}
              </button>
              {currentBgUrl && (
                <button
                  type="button"
                  onClick={() =>
                    updateSideConfig((prevSide) => ({ ...prevSide, backgroundKey: null }))
                  }
                  className="inline-flex items-center justify-center rounded-full border border-red-700/20 bg-white p-1.5 text-red-700 hover:bg-red-50"
                  title="Remove Background"
                  aria-label="Remove Background"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Element Layers List */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#828D6C]">
                Card Elements
              </span>
              <button
                type="button"
                onClick={() => handleAddElement("custom_text")}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#172E23] hover:underline"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Custom Text
              </button>
            </div>

            <div className="max-h-[340px] space-y-1.5 overflow-y-auto pr-1">
              {sideConfig.elements.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#172E23]/15 bg-[#F5F4EE]/60 px-3 py-4 text-center text-xs text-[#828D6C]">
                  No elements on this side. Use Add / Focus Field below to restore or add fields.
                </p>
              ) : (
                sideConfig.elements.map((el) => {
                  const isSelected = selectedElementId === el.id;
                  return (
                    <div
                      key={el.id}
                      className={`flex items-center justify-between gap-1.5 rounded-xl border px-3 py-2 text-xs transition-colors ${
                        isSelected
                          ? "border-[#172E23] bg-[#DCEB97]/35 font-semibold text-[#172E23]"
                          : "border-[#172E23]/10 bg-white text-[#202520] hover:bg-[#F5F4EE]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedElementId(el.id)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <ElementIcon type={el.type} />
                        <span className="truncate">{el.label}</span>
                      </button>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => updateElement(el.id, { visible: !el.visible })}
                          className="rounded p-1 text-[#828D6C] hover:bg-white hover:text-[#172E23]"
                          aria-label={el.visible ? `Hide ${el.label}` : `Show ${el.label}`}
                          title={el.visible ? "Hide element" : "Show element"}
                        >
                          {el.visible ? (
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 opacity-50" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteElement(el.id)}
                          className="rounded p-1 text-[#828D6C] hover:bg-red-50 hover:text-red-700"
                          aria-label={`Remove ${el.label}`}
                          title={`Remove ${el.label}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {lastRemoved && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#172E23]/15 bg-[#F5F4EE] px-3 py-2 text-xs">
                <span className="truncate text-[#202520]/80">
                  Removed <strong>{lastRemoved.element.label}</strong>
                </span>
                <button
                  type="button"
                  onClick={handleUndoRemove}
                  className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#172E23] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Undo
                </button>
              </div>
            )}
          </div>

          {/* Add Missing Standard Fields */}
          <div className="border-t border-[#172E23]/10 pt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#828D6C]">
              Add / Focus Field
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ELEMENT_PALETTE.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => handleAddElement(item.type)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/15 bg-[#F5F4EE] px-2.5 py-1 text-[11px] font-medium text-[#172E23] hover:bg-[#DCEB97]/50"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Center Panel — ID Canvas */}
        <section className="flex flex-col gap-4 rounded-2xl border border-[#172E23]/12 bg-white p-5 shadow-sm xl:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-full border border-[#172E23]/15 bg-[#F5F4EE] p-1">
              <button
                type="button"
                onClick={() => {
                  setActiveSide("front");
                  setSelectedElementId(null);
                }}
                className={
                  activeSide === "front"
                    ? "rounded-full bg-[#172E23] px-4 py-1.5 text-xs font-semibold text-white"
                    : "rounded-full px-4 py-1.5 text-xs font-medium text-[#172E23] hover:bg-white/60"
                }
              >
                Front of ID
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveSide("back");
                  setSelectedElementId(null);
                }}
                className={
                  activeSide === "back"
                    ? "rounded-full bg-[#172E23] px-4 py-1.5 text-xs font-semibold text-white"
                    : "rounded-full px-4 py-1.5 text-xs font-medium text-[#172E23] hover:bg-white/60"
                }
              >
                Back of ID
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setConfig(createDefaultIdTemplateConfig());
                setSelectedElementId(null);
                setStatusMessage("Reset layout to default starter template (unsaved).");
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#828D6C] hover:text-[#172E23]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Layout
            </button>
          </div>

          <div className="rounded-2xl border border-[#172E23]/10 bg-[#F5F4EE] p-4 sm:p-6">
            <IdCardPreview
              side={sideConfig}
              member={sampleMember}
              interactive={true}
              selectedElementId={selectedElementId}
              onSelectElement={setSelectedElementId}
              onMoveElement={handleMoveElement}
              onResizeElement={handleResizeElement}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#828D6C]">
            <span>
              Sample preview: <strong className="text-[#172E23]">{SAMPLE_ID_MEMBER.fullName}</strong>{" "}
              ({SAMPLE_ID_MEMBER.membershipNumber} &middot; {SAMPLE_ID_MEMBER.chapterName})
            </span>
            <span>
              Logical Canvas: {ID_CARD_WIDTH} × {ID_CARD_HEIGHT}
            </span>
          </div>
        </section>

        {/* Right Panel — Properties */}
        <aside className="space-y-5 rounded-2xl border border-[#172E23]/12 bg-white p-5 shadow-sm xl:col-span-3">
          <div>
            <label
              htmlFor="template-name-input"
              className="block text-xs font-semibold uppercase tracking-wider text-[#828D6C]"
            >
              Template Name
            </label>
            <input
              id="template-name-input"
              type="text"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-full border border-[#172E23]/20 bg-[#F5F4EE]/60 px-4 text-sm text-[#172E23] focus:border-[#172E23] focus:bg-white"
            />
          </div>

          <div className="border-t border-[#172E23]/10 pt-4">
            {selectedElement ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#172E23]">
                    {selectedElement.label}
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      updateElement(selectedElement.id, { visible: !selectedElement.visible })
                    }
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                      selectedElement.visible
                        ? "bg-[#DCEB97]/50 text-[#172E23]"
                        : "bg-[#F5F4EE] text-[#828D6C]"
                    }`}
                  >
                    {selectedElement.visible ? "Visible" : "Hidden"}
                  </button>
                </div>

                {(selectedElement.type === "custom_text" ||
                  selectedElement.type === "organization_name") && (
                  <div>
                    <label
                      htmlFor="el-text-content"
                      className="block text-xs font-medium text-[#172E23]"
                    >
                      Text Content
                    </label>
                    <textarea
                      id="el-text-content"
                      rows={3}
                      value={selectedElement.text ?? ""}
                      onChange={(e) =>
                        updateElement(selectedElement.id, { text: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-[#172E23]/20 bg-[#F5F4EE]/60 p-2.5 text-xs text-[#202520] focus:border-[#172E23] focus:bg-white"
                    />
                  </div>
                )}

                {isTextElementType(selectedElement.type) && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="el-font-family"
                          className="mb-1 block text-xs font-medium text-[#172E23]"
                        >
                          Font Family
                        </label>
                        <CustomSelect
                          id="el-font-family"
                          size="sm"
                          value={selectedElement.fontFamily ?? "sans"}
                          onValueChange={(val) =>
                            updateElement(selectedElement.id, {
                              fontFamily: val as IdFontFamily,
                            })
                          }
                          options={[
                            { value: "sans", label: "Sans-Serif" },
                            { value: "serif", label: "Serif" },
                            { value: "mono", label: "Monospace" },
                          ]}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="el-font-weight"
                          className="mb-1 block text-xs font-medium text-[#172E23]"
                        >
                          Font Weight
                        </label>
                        <CustomSelect
                          id="el-font-weight"
                          size="sm"
                          value={selectedElement.fontWeight ?? "500"}
                          onValueChange={(val) =>
                            updateElement(selectedElement.id, {
                              fontWeight: val as IdFontWeight,
                            })
                          }
                          options={[
                            { value: "400", label: "Regular" },
                            { value: "500", label: "Medium" },
                            { value: "600", label: "Semibold" },
                            { value: "700", label: "Bold" },
                          ]}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="el-font-size"
                          className="block text-xs font-medium text-[#172E23]"
                        >
                          Font Size (px)
                        </label>
                        <input
                          id="el-font-size"
                          type="number"
                          min={8}
                          max={96}
                          value={selectedElement.fontSize ?? 18}
                          onChange={(e) =>
                            updateElement(selectedElement.id, {
                              fontSize: Math.max(8, Math.min(96, Number(e.target.value) || 12)),
                            })
                          }
                          className="mt-1 h-9 w-full rounded-full border border-[#172E23]/20 bg-[#F5F4EE]/60 px-3 text-xs text-[#172E23]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="el-text-color"
                          className="block text-xs font-medium text-[#172E23]"
                        >
                          Text Color
                        </label>
                        <div className="mt-1 flex items-center gap-2">
                          <input
                            id="el-text-color"
                            type="color"
                            value={selectedElement.color ?? "#172E23"}
                            onChange={(e) =>
                              updateElement(selectedElement.id, { color: e.target.value })
                            }
                            className="h-9 w-10 cursor-pointer rounded-lg border border-[#172E23]/20 bg-white p-0.5"
                          />
                          <span className="font-mono text-xs text-[#202520]">
                            {selectedElement.color ?? "#172E23"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-[#172E23]">
                        Text Alignment
                      </span>
                      <div className="mt-1 grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { value: "left", icon: AlignLeft, label: "Left" },
                            { value: "center", icon: AlignCenter, label: "Center" },
                            { value: "right", icon: AlignRight, label: "Right" },
                          ] as Array<{
                            value: IdTextAlign;
                            icon: typeof AlignLeft;
                            label: string;
                          }>
                        ).map((opt) => {
                          const Icon = opt.icon;
                          const active = (selectedElement.textAlign ?? "left") === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() =>
                                updateElement(selectedElement.id, { textAlign: opt.value })
                              }
                              className={`inline-flex h-9 items-center justify-center gap-1 rounded-full border text-xs font-medium ${
                                active
                                  ? "border-[#172E23] bg-[#172E23] text-white"
                                  : "border-[#172E23]/20 bg-white text-[#172E23] hover:bg-[#F5F4EE]"
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}

                {selectedElement.type === "member_photo" && (
                  <div className="space-y-3 border-t border-[#172E23]/10 pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#172E23]">
                        Photo Border &amp; Fit
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateElement(selectedElement.id, {
                            borderEnabled: !(selectedElement.borderEnabled !== false),
                          })
                        }
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          selectedElement.borderEnabled !== false
                            ? "bg-[#172E23] text-white"
                            : "border border-[#172E23]/20 bg-[#F5F4EE] text-[#828D6C]"
                        }`}
                      >
                        {selectedElement.borderEnabled !== false ? "Border On" : "Border Off"}
                      </button>
                    </div>

                    {selectedElement.borderEnabled !== false && (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="photo-border-color"
                            className="block text-xs font-medium text-[#172E23]"
                          >
                            Border Color
                          </label>
                          <div className="mt-1 flex items-center gap-2">
                            <input
                              id="photo-border-color"
                              type="color"
                              value={selectedElement.borderColor ?? "#172E23"}
                              onChange={(e) =>
                                updateElement(selectedElement.id, {
                                  borderColor: e.target.value,
                                })
                              }
                              className="h-9 w-10 cursor-pointer rounded-lg border border-[#172E23]/20 bg-white p-0.5"
                            />
                            <span className="font-mono text-xs text-[#202520]">
                              {selectedElement.borderColor ?? "#172E23"}
                            </span>
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="photo-border-width"
                            className="block text-xs font-medium text-[#172E23]"
                          >
                            Thickness (0–12px)
                          </label>
                          <input
                            id="photo-border-width"
                            type="number"
                            min={0}
                            max={12}
                            value={selectedElement.borderWidth ?? 2}
                            onChange={(e) =>
                              updateElement(selectedElement.id, {
                                borderWidth: Math.max(
                                  0,
                                  Math.min(12, Number(e.target.value) || 0)
                                ),
                              })
                            }
                            className="mt-1 h-9 w-full rounded-full border border-[#172E23]/20 bg-[#F5F4EE]/60 px-3 text-xs text-[#172E23]"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <span className="block text-xs font-medium text-[#172E23]">
                        Border Radius
                      </span>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {[
                          { label: "Square", value: 0 },
                          { label: "Rounded", value: 10 },
                          { label: "Circular", value: 500 },
                        ].map((preset) => {
                          const active = (selectedElement.borderRadius ?? 10) === preset.value;
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() =>
                                updateElement(selectedElement.id, { borderRadius: preset.value })
                              }
                              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                                active
                                  ? "border-[#172E23] bg-[#172E23] text-white"
                                  : "border-[#172E23]/20 bg-white text-[#172E23] hover:bg-[#F5F4EE]"
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                        <input
                          type="number"
                          aria-label="Custom border radius"
                          min={0}
                          max={500}
                          value={selectedElement.borderRadius ?? 10}
                          onChange={(e) =>
                            updateElement(selectedElement.id, {
                              borderRadius: Math.max(0, Math.min(500, Number(e.target.value) || 0)),
                            })
                          }
                          className="h-7 w-16 rounded-full border border-[#172E23]/20 bg-[#F5F4EE]/60 px-2.5 text-xs text-[#172E23]"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="photo-fit-select"
                        className="mb-1 block text-xs font-medium text-[#172E23]"
                      >
                        Photo Fit
                      </label>
                      <CustomSelect
                        id="photo-fit-select"
                        size="sm"
                        value={selectedElement.photoFit ?? "cover"}
                        onValueChange={(val) =>
                          updateElement(selectedElement.id, {
                            photoFit: val as IdPhotoFit,
                          })
                        }
                        options={[
                          { value: "cover", label: "Cover (Fill Frame)" },
                          { value: "contain", label: "Contain (Full Photo)" },
                        ]}
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 border-t border-[#172E23]/10 pt-3">
                  <div>
                    <label htmlFor="el-pos-x" className="block text-xs font-medium text-[#172E23]">
                      X Position
                    </label>
                    <input
                      id="el-pos-x"
                      type="number"
                      min={0}
                      max={ID_CARD_WIDTH}
                      value={selectedElement.x}
                      onChange={(e) =>
                        updateElement(selectedElement.id, { x: Number(e.target.value) || 0 })
                      }
                      className="mt-1 h-9 w-full rounded-full border border-[#172E23]/20 bg-[#F5F4EE]/60 px-3 text-xs text-[#172E23]"
                    />
                  </div>
                  <div>
                    <label htmlFor="el-pos-y" className="block text-xs font-medium text-[#172E23]">
                      Y Position
                    </label>
                    <input
                      id="el-pos-y"
                      type="number"
                      min={0}
                      max={ID_CARD_HEIGHT}
                      value={selectedElement.y}
                      onChange={(e) =>
                        updateElement(selectedElement.id, { y: Number(e.target.value) || 0 })
                      }
                      className="mt-1 h-9 w-full rounded-full border border-[#172E23]/20 bg-[#F5F4EE]/60 px-3 text-xs text-[#172E23]"
                    />
                  </div>
                  <div>
                    <label htmlFor="el-width" className="block text-xs font-medium text-[#172E23]">
                      Width
                    </label>
                    <input
                      id="el-width"
                      type="number"
                      min={16}
                      max={ID_CARD_WIDTH}
                      value={selectedElement.width}
                      onChange={(e) =>
                        updateElement(selectedElement.id, {
                          width: Number(e.target.value) || 16,
                        })
                      }
                      className="mt-1 h-9 w-full rounded-full border border-[#172E23]/20 bg-[#F5F4EE]/60 px-3 text-xs text-[#172E23]"
                    />
                  </div>
                  <div>
                    <label htmlFor="el-height" className="block text-xs font-medium text-[#172E23]">
                      Height
                    </label>
                    <input
                      id="el-height"
                      type="number"
                      min={16}
                      max={ID_CARD_HEIGHT}
                      value={selectedElement.height}
                      onChange={(e) =>
                        updateElement(selectedElement.id, {
                          height: Number(e.target.value) || 16,
                        })
                      }
                      className="mt-1 h-9 w-full rounded-full border border-[#172E23]/20 bg-[#F5F4EE]/60 px-3 text-xs text-[#172E23]"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDeleteElement(selectedElement.id)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-red-700/25 bg-red-50 px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove Element
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <h2 className="text-sm font-semibold text-[#172E23]">
                  {activeSide === "front" ? "Front" : "Back"} Background
                </h2>
                <div>
                  <label
                    htmlFor="side-bg-color"
                    className="block text-xs font-medium text-[#172E23]"
                  >
                    Background Fill Color
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      id="side-bg-color"
                      type="color"
                      value={sideConfig.backgroundColor}
                      onChange={(e) =>
                        updateSideConfig((prevSide) => ({
                          ...prevSide,
                          backgroundColor: e.target.value,
                        }))
                      }
                      className="h-9 w-12 cursor-pointer rounded-lg border border-[#172E23]/20 bg-white p-0.5"
                    />
                    <span className="font-mono text-xs text-[#202520]">
                      {sideConfig.backgroundColor}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#172E23]">
                    Background Image (PNG, JPEG, WebP)
                  </span>
                  {currentBgUrl ? (
                    <div className="mt-2 space-y-2.5">
                      <img
                        src={currentBgUrl}
                        alt={`${activeSide} card background preview`}
                        className="w-full rounded-xl border border-[#172E23]/15 object-cover"
                        style={{ aspectRatio: `${ID_CARD_WIDTH} / ${ID_CARD_HEIGHT}` }}
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={uploadingSide !== null}
                          onClick={() => fileInputRef.current?.click()}
                          className="flex-1 rounded-full border border-[#172E23]/20 bg-white px-3 py-1.5 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                        >
                          Replace Background
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateSideConfig((prevSide) => ({
                              ...prevSide,
                              backgroundKey: null,
                            }))
                          }
                          className="rounded-full border border-red-700/25 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={uploadingSide !== null}
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-2 flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#172E23]/25 bg-[#F5F4EE]/60 px-4 py-6 text-xs text-[#828D6C] hover:border-[#172E23]/50 hover:text-[#172E23]"
                    >
                      <Upload className="h-5 w-5" aria-hidden="true" />
                      <span>
                        {uploadingSide === activeSide
                          ? "Uploading to Supabase Storage..."
                          : "Click to upload background image"}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Sample Preview Modal */}
      <AdminModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Sample Membership ID Preview"
        subtitle="Previewed with sample member data (Juan Dela Cruz). Sample exports are watermarked and never saved as official member records."
        maxWidthClassName="max-w-4xl"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={exportingSample}
                onClick={() => handleDownloadSamplePng("front")}
                className={UI.btnSecondary}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download Sample Front PNG
              </button>
              <button
                type="button"
                disabled={exportingSample}
                onClick={() => handleDownloadSamplePng("back")}
                className={UI.btnSecondary}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download Sample Back PNG
              </button>
            </div>
            <button
              type="button"
              onClick={() => setPreviewOpen(false)}
              className={UI.btnPrimary}
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Close Preview
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#828D6C]">
              Front of ID
            </p>
            <IdCardPreview
              side={config.front}
              member={sampleMember}
              isSamplePreview={true}
            />
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#828D6C]">
              Back of ID
            </p>
            <IdCardPreview
              side={config.back}
              member={sampleMember}
              isSamplePreview={true}
            />
          </div>
        </div>
      </AdminModal>

      <BulkIdPrintDialog
        open={printPreviewOpen}
        onClose={() => setPrintPreviewOpen(false)}
        loading={false}
        error=""
        items={[1, 2, 3, 4].map((idx) => ({
          id: idx,
          member: {
            ...sampleMember,
            membershipNumber: `4H-2026112800${idx}`,
          },
          missingFields: [],
        }))}
        templateConfig={config}
        activeTemplateName={`${templateName} (Sample Test)`}
        isSamplePreview={true}
      />
      <ConfirmDialog
        open={applyConfirmOpen}
        onClose={() => setApplyConfirmOpen(false)}
        onConfirm={() => handleSaveOrApply("apply")}
        title="Apply Official ID Template?"
        description="This will save your current design and immediately activate it for all official Digital Membership ID and printable PDF downloads."
        confirmLabel="Apply Template"
        loading={savingAction === "apply"}
      />
    </div>
  );
}
