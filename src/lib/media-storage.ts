import crypto from "crypto";
import fs from "fs";
import path from "path";
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const MEDIA_DIR = path.join(process.cwd(), ".data", "media");
const SAFE_KEY_REGEX = /^(?:[mf]_[a-f0-9-]+|(?:member-photos|articles\/\d+|events\/\d+)\/[a-f0-9-]+)\.(jpg|png|webp)$/i;

export type DetectedImageType = {
  ext: "jpg" | "png" | "webp";
  mime: "image/jpeg" | "image/png" | "image/webp";
};

export function detectImageType(buffer: Buffer): DetectedImageType | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: "jpg", mime: "image/jpeg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: "png", mime: "image/png" };
  }

  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { ext: "webp", mime: "image/webp" };
  }

  return null;
}

export function isValidMediaKey(key: string): boolean {
  return SAFE_KEY_REGEX.test(key);
}

export function mediaUrlForKey(key: string | null | undefined): string | null {
  if (!key || !isValidMediaKey(key)) return null;
  return `/api/media/${encodeURIComponent(key)}`;
}

export function getMimeTypeForKey(key: string): string {
  const lower = key.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export async function saveUploadedImage(
  file: File,
  prefix: "m" | "f"
): Promise<{ key: string; mime: string; size: number }> {
  if (!file || typeof file.arrayBuffer !== "function") {
    throw new Error("NO_FILE");
  }
  if (file.size <= 0) {
    throw new Error("EMPTY_FILE");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error("FILE_TOO_LARGE");
  }

  const rawBuffer = Buffer.from(await file.arrayBuffer());
  const { optimizeImageBuffer } = await import("@/lib/image-optimization");
  const optimized = await optimizeImageBuffer(
    rawBuffer,
    prefix === "f" ? "farm_gallery" : "member_photo"
  );

  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  const key = `${prefix}_${crypto.randomUUID()}.${optimized.ext}`;
  const fullPath = path.join(MEDIA_DIR, key);
  fs.writeFileSync(fullPath, optimized.buffer);

  return { key, mime: optimized.mime, size: optimized.optimizedSize };
}

export function readMediaFile(key: string): Buffer | null {
  if (!isValidMediaKey(key)) return null;
  const fullPath = path.join(MEDIA_DIR, key);
  if (!fullPath.startsWith(MEDIA_DIR + path.sep)) return null;
  if (!fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath);
}

export async function deleteMediaFileIfUnreferenced(key: string | null | undefined): Promise<void> {
  if (!key || !isValidMediaKey(key)) return;
  const db = await getDb();

  const [memberRefs, farmRefs, articleRefs, eventRefs] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.members)
      .where(eq(schema.members.profileImageKey, key)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.farmImages)
      .where(eq(schema.farmImages.imageKey, key)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.articleImages)
      .where(eq(schema.articleImages.imageKey, key)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.eventImages)
      .where(eq(schema.eventImages.imageKey, key)),
  ]);

  const totalRefs =
    (memberRefs[0]?.count ?? 0) +
    (farmRefs[0]?.count ?? 0) +
    (articleRefs[0]?.count ?? 0) +
    (eventRefs[0]?.count ?? 0);
  if (totalRefs > 0) return;

  if (key.startsWith("articles/") || key.startsWith("events/")) {
    const { deletePrivateStorageObject, isSupabaseStorageConfigured } = await import(
      "@/lib/supabase-storage"
    );
    if (isSupabaseStorageConfigured()) {
      await deletePrivateStorageObject(key);
      return;
    }
  }

  const fullPath = path.join(MEDIA_DIR, key);
  if (fullPath.startsWith(MEDIA_DIR + path.sep) && fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}
