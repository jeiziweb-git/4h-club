"use client";

import { useRef, useState } from "react";
import { Image as ImageIcon, Loader2, Trash2, Upload } from "lucide-react";

const DEFAULT_ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;

export interface FileUploadProps {
  label?: string;
  helperText?: string;
  previewUrl?: string | null;
  acceptTypes?: string[];
  maxBytes?: number;
  uploading?: boolean;
  error?: string;
  onFileSelected: (file: File) => void | Promise<void>;
  onRemove?: () => void;
  aspectClassName?: string;
}

export function FileUpload({
  label = "Upload Image",
  helperText = "JPEG, PNG, or WebP up to 5 MB",
  previewUrl,
  acceptTypes = DEFAULT_ACCEPTED_TYPES,
  maxBytes = DEFAULT_MAX_BYTES,
  uploading = false,
  error,
  onFileSelected,
  onRemove,
  aspectClassName = "h-28 w-28",
}: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [localError, setLocalError] = useState("");

  function validateAndEmit(file: File | undefined) {
    if (!file) return;
    if (!acceptTypes.includes(file.type)) {
      setLocalError("Unsupported file type. Please choose a valid JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > maxBytes) {
      const maxMb = Math.round(maxBytes / (1024 * 1024));
      setLocalError(`File exceeds the ${maxMb} MB size limit.`);
      return;
    }
    setLocalError("");
    void onFileSelected(file);
  }

  const displayError = error || localError;

  return (
    <div className="space-y-2">
      {label && <p className="text-sm font-medium text-[#172E23]">{label}</p>}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          validateAndEmit(e.dataTransfer.files?.[0]);
        }}
        className={`flex flex-col items-start gap-4 rounded-2xl border p-4 transition-colors sm:flex-row sm:items-center ${
          dragActive
            ? "border-[#172E23] bg-[#DCEB97]/25"
            : "border-dashed border-[#172E23]/25 bg-[#F5F4EE]/60"
        }`}
      >
        <div
          className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#172E23]/15 bg-white text-[#828D6C] ${aspectClassName}`}
        >
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Upload preview"
              className="h-full w-full object-cover"
            />
          ) : (
            <ImageIcon className="h-8 w-8 opacity-50" aria-hidden="true" />
          )}
        </div>

        <div className="flex-1 space-y-2">
          <p className="text-xs text-[#828D6C]">
            Drag and drop an image here, or choose a file. ({helperText})
          </p>

          {displayError && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {displayError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept={acceptTypes.join(",")}
              onChange={(e) => {
                validateAndEmit(e.target.files?.[0]);
                e.target.value = "";
              }}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#172E23]/25 bg-white px-4 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE] disabled:opacity-60"
            >
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {uploading ? "Uploading..." : previewUrl ? "Replace" : "Choose File"}
            </button>

            {previewUrl && onRemove && (
              <button
                type="button"
                disabled={uploading}
                onClick={() => {
                  setLocalError("");
                  onRemove();
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-red-700/25 bg-white px-4 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remove
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
