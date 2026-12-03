import sharp, { type Metadata } from "sharp";
import { detectImageType, MAX_IMAGE_BYTES } from "@/lib/media-storage";

export type ImageOptimizationPreset =
  | "member_photo"
  | "admin_avatar"
  | "farm_gallery"
  | "id_template_background";

interface PresetConfig {
  maxWidth: number;
  maxHeight: number;
  quality: number;
}

export const IMAGE_PRESET_CONFIG: Record<ImageOptimizationPreset, PresetConfig> = {
  member_photo: { maxWidth: 600, maxHeight: 800, quality: 82 },
  admin_avatar: { maxWidth: 400, maxHeight: 400, quality: 82 },
  farm_gallery: { maxWidth: 1600, maxHeight: 1200, quality: 82 },
  // Preserve print resolution for CR80 3x backgrounds without blurring text/graphics
  id_template_background: { maxWidth: 2568, maxHeight: 1620, quality: 92 },
};

export interface OptimizedImageResult {
  buffer: Buffer;
  mime: "image/webp";
  ext: "webp";
  width: number;
  height: number;
  originalSize: number;
  optimizedSize: number;
}

export async function optimizeImageBuffer(
  inputBuffer: Buffer,
  preset: ImageOptimizationPreset
): Promise<OptimizedImageResult> {
  if (!inputBuffer || inputBuffer.length === 0) {
    throw new Error("EMPTY_FILE");
  }
  if (inputBuffer.length > MAX_IMAGE_BYTES) {
    throw new Error("FILE_TOO_LARGE");
  }

  const detected = detectImageType(inputBuffer);
  if (!detected) {
    throw new Error("UNSUPPORTED_TYPE");
  }

  const cfg = IMAGE_PRESET_CONFIG[preset];

  let meta: Metadata;
  try {
    meta = await sharp(inputBuffer, { failOn: "error" }).metadata();
  } catch {
    throw new Error("CORRUPT_IMAGE");
  }

  if (
    !meta.width ||
    !meta.height ||
    meta.width <= 0 ||
    meta.height <= 0 ||
    meta.width > 12000 ||
    meta.height > 12000
  ) {
    throw new Error("INVALID_DIMENSIONS");
  }

  try {
    // .rotate() applies EXIF orientation; .webp() strips EXIF/location metadata by default
    const { data, info } = await sharp(inputBuffer, { failOn: "error" })
      .rotate()
      .resize({
        width: cfg.maxWidth,
        height: cfg.maxHeight,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: cfg.quality })
      .toBuffer({ resolveWithObject: true });

    return {
      buffer: data,
      mime: "image/webp",
      ext: "webp",
      width: info.width,
      height: info.height,
      originalSize: inputBuffer.length,
      optimizedSize: data.length,
    };
  } catch {
    throw new Error("CORRUPT_IMAGE");
  }
}
