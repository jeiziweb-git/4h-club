"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Loader2,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "@/components/ui/toast";
import type { ContentImageItem, ContentKind } from "@/lib/content-images";

export interface PendingContentPhoto {
  localId: string;
  file: File;
  previewUrl: string;
  caption: string;
  altText: string;
  isCover: boolean;
}

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 5 * 1024 * 1024;

export async function uploadPendingContentPhotos(
  kind: ContentKind,
  recordId: number,
  pendingPhotos: PendingContentPhoto[],
): Promise<{ uploadedCount: number; failedCount: number }> {
  let uploadedCount = 0;
  let failedCount = 0;

  for (const photo of pendingPhotos) {
    const formData = new FormData();
    formData.append("file", photo.file);
    if (photo.caption.trim()) formData.append("caption", photo.caption.trim());
    if (photo.altText.trim()) formData.append("altText", photo.altText.trim());
    if (photo.isCover) formData.append("isCover", "true");

    try {
      const res = await fetch(`/api/admin/${kind}/${recordId}/images`, {
        method: "POST",
        body: formData,
      });
      if (res.ok) {
        uploadedCount += 1;
      } else {
        failedCount += 1;
      }
    } catch {
      failedCount += 1;
    }
  }

  return { uploadedCount, failedCount };
}

interface ContentPhotosManagerProps {
  kind: ContentKind;
  recordId: number | null;
  pendingPhotos: PendingContentPhoto[];
  onPendingPhotosChange: React.Dispatch<
    React.SetStateAction<PendingContentPhoto[]>
  >;
  onImagesChanged?: () => void;
}

export function ContentPhotosManager({
  kind,
  recordId,
  pendingPhotos,
  onPendingPhotosChange,
  onImagesChanged,
}: ContentPhotosManagerProps) {
  const [items, setItems] = useState<ContentImageItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploadingStatus, setUploadingStatus] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const label = kind === "articles" ? "Article Photos" : "Event Photos";

  const loadImages = useCallback(async () => {
    if (!recordId) {
      setItems([]);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/${kind}/${recordId}/images`);
      const data = (await res.json().catch(() => ({}))) as {
        items?: ContentImageItem[];
      };
      if (res.ok && Array.isArray(data.items)) {
        setItems(data.items);
      }
    } finally {
      setLoading(false);
    }
  }, [kind, recordId]);

  useEffect(() => {
    if (!recordId) return;
    let active = true;
    fetch(`/api/admin/${kind}/${recordId}/images`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: ContentImageItem[] } | null) => {
        if (active && data && Array.isArray(data.items)) {
          setItems(data.items);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [kind, recordId]);

  const validateFiles = (files: File[]): File[] => {
    const valid: File[] = [];
    for (const file of files) {
      if (!ALLOWED_MIME_TYPES.has(file.type)) {
        toast.error(`${file.name}: Only JPG, PNG, and WebP images are allowed.`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        toast.error(`${file.name}: Exceeds 5 MB file size limit.`);
        continue;
      }
      valid.push(file);
    }
    return valid;
  };

  const handleFilesSelected = async (fileList: FileList | File[] | null) => {
    if (!fileList) return;
    const validFiles = validateFiles(Array.from(fileList));
    if (validFiles.length === 0) return;

    if (!recordId) {
      onPendingPhotosChange((prev) => {
        const hasCover = prev.some((p) => p.isCover);
        const added: PendingContentPhoto[] = validFiles.map((file, idx) => ({
          localId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          previewUrl: URL.createObjectURL(file),
          caption: "",
          altText: "",
          isCover: !hasCover && idx === 0,
        }));
        return [...prev, ...added].slice(0, 20);
      });
      return;
    }

    let uploaded = 0;
    let failed = 0;
    for (let i = 0; i < validFiles.length; i += 1) {
      const file = validFiles[i];
      setUploadingStatus(`Uploading ${i + 1} of ${validFiles.length}...`);
      const formData = new FormData();
      formData.append("file", file);
      try {
        const res = await fetch(`/api/admin/${kind}/${recordId}/images`, {
          method: "POST",
          body: formData,
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          items?: ContentImageItem[];
        };
        if (!res.ok) {
          failed += 1;
          toast.error(data.error || `Failed to upload ${file.name}.`);
        } else {
          uploaded += 1;
          if (Array.isArray(data.items)) {
            setItems(data.items);
          }
        }
      } catch {
        failed += 1;
        toast.error(`Network error uploading ${file.name}.`);
      }
    }

    setUploadingStatus(null);
    if (uploaded > 0) {
      toast.success(
        failed > 0
          ? `Uploaded ${uploaded} photo(s); ${failed} failed.`
          : `Uploaded ${uploaded} photo${uploaded === 1 ? "" : "s"}.`,
      );
      onImagesChanged?.();
    }
  };

  const handleSetCover = async (imageId: number) => {
    if (!recordId || busyId !== null) return;
    setBusyId(imageId);
    try {
      const res = await fetch(`/api/admin/${kind}/${recordId}/images`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ coverImageId: imageId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        items?: ContentImageItem[];
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error || "Failed to update cover photo.");
        return;
      }
      if (Array.isArray(data.items)) setItems(data.items);
      onImagesChanged?.();
    } finally {
      setBusyId(null);
    }
  };

  const handleReorder = async (index: number, direction: -1 | 1) => {
    if (!recordId || busyId !== null) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= items.length) return;

    const reordered = [...items];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    setItems(reordered);

    setBusyId(moved.id);
    try {
      const res = await fetch(`/api/admin/${kind}/${recordId}/images`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedIds: reordered.map((i) => i.id) }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        items?: ContentImageItem[];
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error || "Failed to reorder photos.");
        await loadImages();
        return;
      }
      if (Array.isArray(data.items)) setItems(data.items);
      onImagesChanged?.();
    } finally {
      setBusyId(null);
    }
  };

  const handleMetadataSave = async (
    imageId: number,
    caption: string,
    altText: string,
  ) => {
    if (!recordId) return;
    try {
      const res = await fetch(`/api/admin/${kind}/${recordId}/images`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageId, caption, altText }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        items?: ContentImageItem[];
      };
      if (res.ok && Array.isArray(data.items)) {
        setItems(data.items);
      }
    } catch {
      toast.error("Failed to save photo details.");
    }
  };

  const handleDelete = async (imageId: number) => {
    if (!recordId || busyId !== null) return;
    setBusyId(imageId);
    try {
      const res = await fetch(
        `/api/admin/${kind}/${recordId}/images?imageId=${imageId}`,
        { method: "DELETE" },
      );
      const data = (await res.json().catch(() => ({}))) as {
        items?: ContentImageItem[];
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error || "Failed to remove photo.");
        return;
      }
      if (Array.isArray(data.items)) setItems(data.items);
      toast.success("Photo removed.");
      onImagesChanged?.();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-[#172E23]/12 bg-[#F5F4EE]/55 p-4 sm:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#172E23]">
            {label}
          </h3>
          <p className="text-[11px] text-[#738269]">
            Upload multiple JPG, PNG, or WebP photos (max 5 MB each, up to 20).
            Choose a cover image, reorder, or add optional captions and alt text.
          </p>
        </div>
        <button
          type="button"
          disabled={Boolean(uploadingStatus)}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#172E23]/20 bg-white px-3.5 text-xs font-semibold text-[#172E23] transition-colors hover:bg-[#DCEB97]/30 disabled:opacity-50"
        >
          {uploadingStatus ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              {uploadingStatus}
            </>
          ) : (
            <>
              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Photos
            </>
          )}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          onChange={(e) => {
            void handleFilesSelected(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {/* Drag & Drop Target */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          void handleFilesSelected(e.dataTransfer.files);
        }}
        className={`rounded-xl border border-dashed px-4 py-4 text-center text-xs transition-colors ${
          isDragging
            ? "border-[#172E23] bg-[#DCEB97]/25 text-[#172E23]"
            : "border-[#172E23]/20 bg-white/70 text-[#738269]"
        }`}
      >
        Drag and drop photos here, or click &ldquo;Add Photos&rdquo;.
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-xs text-[#738269]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          Loading gallery...
        </div>
      )}

      {/* Pending Photos (Create Flow) */}
      {!recordId && pendingPhotos.length > 0 && (
        <div className="space-y-2.5">
          {pendingPhotos.map((photo, idx) => (
            <div
              key={photo.localId}
              className="flex flex-col gap-3 rounded-xl border border-[#172E23]/12 bg-white p-3 sm:flex-row sm:items-start"
            >
              <img
                src={photo.previewUrl}
                alt={photo.altText || photo.file.name}
                className="h-20 w-28 shrink-0 rounded-lg border border-[#172E23]/10 object-cover"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium text-[#172E23]">
                    {photo.file.name}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onPendingPhotosChange((prev) =>
                          prev.map((p) => ({
                            ...p,
                            isCover: p.localId === photo.localId,
                          })),
                        )
                      }
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                        photo.isCover
                          ? "bg-[#172E23] text-[#DCEB97]"
                          : "border border-[#172E23]/15 text-[#172E23] hover:bg-[#F5F4EE]"
                      }`}
                    >
                      <Star className="h-3 w-3" aria-hidden="true" />
                      {photo.isCover ? "Cover" : "Set Cover"}
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() =>
                        onPendingPhotosChange((prev) => {
                          const next = [...prev];
                          const [moved] = next.splice(idx, 1);
                          next.splice(idx - 1, 0, moved);
                          return next;
                        })
                      }
                      aria-label="Move photo up"
                      className="rounded-full border border-[#172E23]/15 p-1 text-[#172E23] disabled:opacity-35"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === pendingPhotos.length - 1}
                      onClick={() =>
                        onPendingPhotosChange((prev) => {
                          const next = [...prev];
                          const [moved] = next.splice(idx, 1);
                          next.splice(idx + 1, 0, moved);
                          return next;
                        })
                      }
                      aria-label="Move photo down"
                      className="rounded-full border border-[#172E23]/15 p-1 text-[#172E23] disabled:opacity-35"
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onPendingPhotosChange((prev) => {
                          URL.revokeObjectURL(photo.previewUrl);
                          const filtered = prev.filter(
                            (p) => p.localId !== photo.localId,
                          );
                          if (
                            photo.isCover &&
                            filtered.length > 0 &&
                            !filtered.some((p) => p.isCover)
                          ) {
                            filtered[0] = { ...filtered[0], isCover: true };
                          }
                          return filtered;
                        })
                      }
                      aria-label="Remove photo"
                      className="rounded-full border border-red-700/20 p-1 text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={photo.caption}
                    placeholder="Optional caption..."
                    onChange={(e) =>
                      onPendingPhotosChange((prev) =>
                        prev.map((p) =>
                          p.localId === photo.localId
                            ? { ...p, caption: e.target.value }
                            : p,
                        ),
                      )
                    }
                    className="rounded-lg border border-[#172E23]/15 px-2.5 py-1.5 text-xs text-[#172E23]"
                  />
                  <input
                    type="text"
                    value={photo.altText}
                    placeholder="Optional alt text..."
                    onChange={(e) =>
                      onPendingPhotosChange((prev) =>
                        prev.map((p) =>
                          p.localId === photo.localId
                            ? { ...p, altText: e.target.value }
                            : p,
                        ),
                      )
                    }
                    className="rounded-lg border border-[#172E23]/15 px-2.5 py-1.5 text-xs text-[#172E23]"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Existing Uploaded Photos (Edit Flow) */}
      {recordId && items.length > 0 && (
        <div className="space-y-2.5">
          {items.map((item, idx) => (
            <div
              key={item.id}
              className="flex flex-col gap-3 rounded-xl border border-[#172E23]/12 bg-white p-3 sm:flex-row sm:items-start"
            >
              {item.url && (
                <img
                  src={item.url}
                  alt={item.altText || `Photo ${idx + 1}`}
                  className="h-20 w-28 shrink-0 rounded-lg border border-[#172E23]/10 object-cover"
                />
              )}
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-[#738269]">
                    Photo #{idx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handleSetCover(item.id)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                        item.isCover
                          ? "bg-[#172E23] text-[#DCEB97]"
                          : "border border-[#172E23]/15 text-[#172E23] hover:bg-[#F5F4EE]"
                      }`}
                    >
                      <Star className="h-3 w-3" aria-hidden="true" />
                      {item.isCover ? "Cover" : "Set Cover"}
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0 || busyId !== null}
                      onClick={() => void handleReorder(idx, -1)}
                      aria-label="Move photo up"
                      className="rounded-full border border-[#172E23]/15 p-1 text-[#172E23] disabled:opacity-35"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === items.length - 1 || busyId !== null}
                      onClick={() => void handleReorder(idx, 1)}
                      aria-label="Move photo down"
                      className="rounded-full border border-[#172E23]/15 p-1 text-[#172E23] disabled:opacity-35"
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handleDelete(item.id)}
                      aria-label="Remove photo"
                      className="rounded-full border border-red-700/20 p-1 text-red-700 hover:bg-red-50 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={item.caption ?? ""}
                    placeholder="Optional caption..."
                    onChange={(e) => {
                      const val = e.target.value;
                      setItems((prev) =>
                        prev.map((p) =>
                          p.id === item.id ? { ...p, caption: val } : p,
                        ),
                      );
                    }}
                    onBlur={(e) =>
                      void handleMetadataSave(
                        item.id,
                        e.target.value,
                        item.altText ?? "",
                      )
                    }
                    className="rounded-lg border border-[#172E23]/15 px-2.5 py-1.5 text-xs text-[#172E23]"
                  />
                  <input
                    type="text"
                    value={item.altText ?? ""}
                    placeholder="Optional alt text..."
                    onChange={(e) => {
                      const val = e.target.value;
                      setItems((prev) =>
                        prev.map((p) =>
                          p.id === item.id ? { ...p, altText: val } : p,
                        ),
                      );
                    }}
                    onBlur={(e) =>
                      void handleMetadataSave(
                        item.id,
                        item.caption ?? "",
                        e.target.value,
                      )
                    }
                    className="rounded-lg border border-[#172E23]/15 px-2.5 py-1.5 text-xs text-[#172E23]"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
