import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";
import {
  optimizeImageBuffer,
  type ImageOptimizationPreset,
} from "@/lib/image-optimization";
import { MAX_IMAGE_BYTES } from "@/lib/media-storage";

const MEDIA_BUCKET = "media";

export function isSupabaseStorageConfigured(): boolean {
  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  return Boolean(supabaseUrl && serviceKey);
}

function getStorageAdminClient() {
  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !serviceKey) {
    throw new Error("STORAGE_NOT_CONFIGURED");
  }

  return createClient(supabaseUrl, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export async function uploadPrivateAdminAvatar(
  adminId: number,
  file: File
): Promise<{ key: string; mime: string; size: number; width: number; height: number }> {
  return uploadImageToStorage(`admin-avatars/${adminId}`, file, "admin_avatar");
}

export async function uploadIdTemplateBackground(
  side: "front" | "back",
  file: File
): Promise<{ key: string; mime: string; size: number; width: number; height: number }> {
  return uploadImageToStorage(`id-templates/${side}`, file, "id_template_background");
}

export async function uploadMemberProfilePhoto(
  file: File
): Promise<{ key: string; mime: string; size: number; width: number; height: number }> {
  return uploadImageToStorage("member-photos", file, "member_photo");
}

export async function uploadContentImage(
  kind: "articles" | "events",
  recordId: number,
  file: File
): Promise<{ key: string; mime: string; size: number; width: number; height: number }> {
  return uploadImageToStorage(`${kind}/${recordId}`, file, "farm_gallery");
}

async function uploadImageToStorage(
  folder: string,
  file: File,
  preset: ImageOptimizationPreset
): Promise<{ key: string; mime: string; size: number; width: number; height: number }> {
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
  const optimized = await optimizeImageBuffer(rawBuffer, preset);

  const client = getStorageAdminClient();
  const key = `${folder}/${crypto.randomUUID()}.${optimized.ext}`;

  const { error } = await client.storage.from(MEDIA_BUCKET).upload(key, optimized.buffer, {
    contentType: optimized.mime,
    upsert: false,
  });

  if (error) {
    throw new Error(`STORAGE_UPLOAD_FAILED: ${error.message}`);
  }

  return {
    key,
    mime: optimized.mime,
    size: optimized.optimizedSize,
    width: optimized.width,
    height: optimized.height,
  };
}

export async function downloadPrivateStorageObject(
  key: string
): Promise<{ buffer: Buffer; mime: string } | null> {
  const client = getStorageAdminClient();
  const { data, error } = await client.storage.from(MEDIA_BUCKET).download(key);
  if (error || !data) {
    return null;
  }

  const arrayBuffer = await data.arrayBuffer();
  const lower = key.toLowerCase();
  const mime = lower.endsWith(".png")
    ? "image/png"
    : lower.endsWith(".webp")
      ? "image/webp"
      : "image/jpeg";

  return { buffer: Buffer.from(arrayBuffer), mime };
}

export async function deletePrivateStorageObject(
  key: string | null | undefined
): Promise<void> {
  if (!key) return;
  try {
    const client = getStorageAdminClient();
    await client.storage.from(MEDIA_BUCKET).remove([key]);
  } catch (err) {
    console.error("Failed to remove old Supabase Storage object:", err);
  }
}
