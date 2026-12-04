"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, Crop, Loader2, Trash2, Upload, User, ZoomIn } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { computeIdPhotoCropSpec } from "@/lib/id-template";
import { UI } from "@/lib/ui";

const ACCEPTED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_SOURCE_BYTES = 5 * 1024 * 1024;

export interface MemberIdPhotoUploaderProps {
  currentPhotoUrl?: string | null;
  mode?: "deferred" | "immediate";
  photoAspectRatio?: number | null;
  placeholderUrl?: string | null;
  uploadButtonLabel?: string;
  onPhotoReady?: (file: File | null) => void;
  onUpload?: (file: File) => Promise<void>;
  uploading?: boolean;
  label?: string;
  helperText?: string;
}

export function MemberIdPhotoUploader({
  currentPhotoUrl,
  mode = "deferred",
  photoAspectRatio,
  placeholderUrl,
  uploadButtonLabel = "Upload Photo",
  onPhotoReady,
  onUpload,
  uploading = false,
  label = "ID Photo",
  helperText = "JPEG, PNG, or WebP (max 5 MB). Automatically cropped and optimized for your Membership ID.",
}: MemberIdPhotoUploaderProps) {
  const cropSpec = useMemo(
    () => computeIdPhotoCropSpec(photoAspectRatio),
    [photoAspectRatio]
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isCropping, setIsCropping] = useState(false);
  const [croppedPreviewUrl, setCroppedPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
      if (croppedPreviewUrl) URL.revokeObjectURL(croppedPreviewUrl);
    };
  }, [sourceUrl, croppedPreviewUrl]);

  const clampOffset = useCallback(
    (nextX: number, nextY: number, natW: number, natH: number, nextZoom: number) => {
      const baseScale = Math.max(
        cropSpec.cropBoxWidth / natW,
        cropSpec.cropBoxHeight / natH
      );
      const drawW = natW * baseScale * nextZoom;
      const drawH = natH * baseScale * nextZoom;
      const maxX = Math.max(0, (drawW - cropSpec.cropBoxWidth) / 2);
      const maxY = Math.max(0, (drawH - cropSpec.cropBoxHeight) / 2);
      return {
        x: Math.min(maxX, Math.max(-maxX, nextX)),
        y: Math.min(maxY, Math.max(-maxY, nextY)),
      };
    },
    [cropSpec.cropBoxHeight, cropSpec.cropBoxWidth]
  );

  useEffect(() => {
    if (!isCropping || !naturalSize) return;
    const onMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      setOffset(
        clampOffset(
          drag.originX + (e.clientX - drag.startX),
          drag.originY + (e.clientY - drag.startY),
          naturalSize.w,
          naturalSize.h,
          zoom
        )
      );
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [isCropping, naturalSize, zoom, clampOffset]);

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ACCEPTED_MIME_TYPES.has(file.type)) {
      const msg = "Please choose a valid JPEG, PNG, or WebP image.";
      setError(msg);
      toast.error(msg);
      return;
    }
    if (file.size > MAX_SOURCE_BYTES) {
      const msg = "Image must be 5 MB or smaller.";
      setError(msg);
      toast.error(msg);
      return;
    }

    setError("");
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    const nextUrl = URL.createObjectURL(file);

    const img = new Image();
    img.onload = () => {
      const natW = img.naturalWidth;
      const natH = img.naturalHeight;
      const baseScale = Math.max(
        cropSpec.cropBoxWidth / natW,
        cropSpec.cropBoxHeight / natH
      );
      const drawH = natH * baseScale;
      // Bias slightly upward on taller photos to frame head and shoulders cleanly
      const initialY =
        drawH > cropSpec.cropBoxHeight
          ? Math.min(24, (drawH - cropSpec.cropBoxHeight) * 0.25)
          : 0;

      setNaturalSize({ w: natW, h: natH });
      setSourceUrl(nextUrl);
      setZoom(1);
      setOffset(clampOffset(0, initialY, natW, natH, 1));
      setIsCropping(true);
    };
    img.onerror = () => {
      URL.revokeObjectURL(nextUrl);
      const msg = "Unable to read the selected image file.";
      setError(msg);
      toast.error(msg);
    };
    img.src = nextUrl;
  }

  async function renderCroppedWebpFile(): Promise<File> {
    if (!sourceUrl || !naturalSize) {
      throw new Error("No image selected.");
    }
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Failed to load image for cropping."));
      el.src = sourceUrl;
    });

    const baseScale = Math.max(
      cropSpec.cropBoxWidth / naturalSize.w,
      cropSpec.cropBoxHeight / naturalSize.h
    );
    const displayScale = baseScale * zoom;
    const drawW = naturalSize.w * displayScale;
    const drawH = naturalSize.h * displayScale;

    const canvas = document.createElement("canvas");
    canvas.width = cropSpec.exportWidth;
    canvas.height = cropSpec.exportHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Unable to initialize crop canvas.");

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, cropSpec.exportWidth, cropSpec.exportHeight);

    const ratioX = cropSpec.exportWidth / cropSpec.cropBoxWidth;
    const ratioY = cropSpec.exportHeight / cropSpec.cropBoxHeight;

    const drawX = ((cropSpec.cropBoxWidth - drawW) / 2 + offset.x) * ratioX;
    const drawY = ((cropSpec.cropBoxHeight - drawH) / 2 + offset.y) * ratioY;

    ctx.drawImage(img, drawX, drawY, drawW * ratioX, drawH * ratioY);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Failed to encode WebP image."))),
        "image/webp",
        0.84
      );
    });

    return new File([blob], "member-id-photo.webp", { type: "image/webp" });
  }

  async function handleConfirmCrop() {
    setProcessing(true);
    setError("");
    try {
      const croppedFile = await renderCroppedWebpFile();
      if (croppedPreviewUrl) URL.revokeObjectURL(croppedPreviewUrl);
      const nextPreview = URL.createObjectURL(croppedFile);
      setCroppedPreviewUrl(nextPreview);

      if (mode === "immediate" && onUpload) {
        await onUpload(croppedFile);
      } else {
        onPhotoReady?.(croppedFile);
      }
      setIsCropping(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to process image.";
      setError(msg);
      toast.error(msg);
    } finally {
      setProcessing(false);
    }
  }

  function handleRemoveSelected() {
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    if (croppedPreviewUrl) URL.revokeObjectURL(croppedPreviewUrl);
    setSourceUrl(null);
    setNaturalSize(null);
    setCroppedPreviewUrl(null);
    setIsCropping(false);
    setError("");
    onPhotoReady?.(null);
  }

  const displayPreview = croppedPreviewUrl || currentPhotoUrl || null;
  const busy = uploading || processing;

  const baseScale = naturalSize
    ? Math.max(
        cropSpec.cropBoxWidth / naturalSize.w,
        cropSpec.cropBoxHeight / naturalSize.h
      )
    : 1;

  return (
    <div className="space-y-3 rounded-2xl border border-[#172E23]/12 bg-[#F5F4EE]/60 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-[#172E23]">{label}</p>
        {isCropping && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#828D6C]">
            <Crop className="h-3.5 w-3.5" aria-hidden="true" />
            Drag to position &bull; Adjust zoom
          </span>
        )}
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-red-700">
          {error}
        </p>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileSelected}
        className="hidden"
      />

      {isCropping && sourceUrl && naturalSize ? (
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <div
            onPointerDown={(e) => {
              e.preventDefault();
              dragRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                originX: offset.x,
                originY: offset.y,
              };
            }}
            style={{
              width: `${cropSpec.cropBoxWidth}px`,
              height: `${cropSpec.cropBoxHeight}px`,
            }}
            className="relative shrink-0 cursor-move overflow-hidden rounded-xl border-2 border-[#172E23] bg-white shadow-inner select-none touch-none"
          >
            <img
              src={sourceUrl}
              alt="Crop preview"
              draggable={false}
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                width: `${naturalSize.w * baseScale * zoom}px`,
                height: `${naturalSize.h * baseScale * zoom}px`,
                maxWidth: "none",
                transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
              }}
            />
          </div>

          <div className="flex-1 space-y-4">
            <div>
              <label
                htmlFor="member-photo-zoom"
                className="flex items-center gap-1.5 text-xs font-medium text-[#172E23]"
              >
                <ZoomIn className="h-3.5 w-3.5 text-[#828D6C]" aria-hidden="true" />
                Zoom ({zoom.toFixed(1)}×)
              </label>
              <input
                id="member-photo-zoom"
                type="range"
                min={1}
                max={3}
                step={0.1}
                value={zoom}
                onChange={(e) => {
                  const nextZoom = Number(e.target.value);
                  setZoom(nextZoom);
                  if (naturalSize) {
                    setOffset((prev) =>
                      clampOffset(prev.x, prev.y, naturalSize.w, naturalSize.h, nextZoom)
                    );
                  }
                }}
                className="mt-1.5 w-full accent-[#172E23]"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmCrop}
                className={UI.btnPrimary}
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="h-4 w-4" aria-hidden="true" />
                )}
                {busy
                  ? mode === "immediate"
                    ? "Saving Photo..."
                    : "Applying..."
                  : mode === "immediate"
                    ? "Save Photo"
                    : "Apply Crop"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => inputRef.current?.click()}
                className={UI.btnSecondary}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                Replace
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setIsCropping(false)}
                className={UI.btnSecondary}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
          <div
            style={{ aspectRatio: String(cropSpec.aspectRatio) }}
            className="flex w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#172E23]/15 bg-white text-[#828D6C]"
          >
            {displayPreview || placeholderUrl ? (
              <img
                src={displayPreview || placeholderUrl!}
                alt={displayPreview ? "Member ID photo preview" : "Default ID placeholder"}
                className="h-full w-full object-cover"
              />
            ) : (
              <User className="h-9 w-9 opacity-50" aria-hidden="true" />
            )}
          </div>

          <div className="flex-1 space-y-2.5">
            <p className="text-xs leading-relaxed text-[#202520]/80">{helperText}</p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => inputRef.current?.click()}
                className={UI.btnSecondary}
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                {displayPreview ? "Replace Photo" : uploadButtonLabel}
              </button>

              {sourceUrl && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setIsCropping(true)}
                  className={UI.btnSecondary}
                >
                  <Crop className="h-4 w-4" aria-hidden="true" />
                  Crop &amp; Adjust
                </button>
              )}

              {croppedPreviewUrl && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRemoveSelected}
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-red-700/25 bg-white px-5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
