import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getMemberIdSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { mediaUrlForKey } from "@/lib/media-storage";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  deletePrivateStorageObject,
  uploadMemberProfilePhoto,
} from "@/lib/supabase-storage";

export async function POST(request: Request) {
  try {
    const session = await getMemberIdSession();
    if (!session) {
      return NextResponse.json(
        { error: "Email OTP verification is required before uploading a photo." },
        { status: 401 }
      );
    }

    const ip = getClientIp(request);
    const rate = await checkRateLimit(
      `member_id_photo:${session.memberId}:${ip}`,
      8,
      1000 * 60 * 15
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many photo upload attempts. Please wait 15 minutes." },
        { status: 429 }
      );
    }

    const db = await getDb();
    const [member] = await db
      .select()
      .from(schema.members)
      .where(eq(schema.members.id, session.memberId))
      .limit(1);

    if (!member) {
      return NextResponse.json({ error: "Member record not found." }, { status: 404 });
    }
    if (member.isRevoked || member.isArchived) {
      return NextResponse.json(
        { error: "This membership credential is no longer active." },
        { status: 403 }
      );
    }
    if (member.approvalStatus !== "approved" || !member.membershipNumber) {
      return NextResponse.json(
        { error: "Only approved members may submit ID photos." },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Photo file is required." }, { status: 400 });
    }

    let uploaded: { key: string; mime: string; size: number; width: number; height: number };
    try {
      uploaded = await uploadMemberProfilePhoto(file);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "STORAGE_NOT_CONFIGURED") {
        return NextResponse.json(
          { error: "Photo storage is not configured on this server." },
          { status: 503 }
        );
      }
      if (msg === "FILE_TOO_LARGE") {
        return NextResponse.json(
          { error: "Photo exceeds the 5 MB limit." },
          { status: 400 }
        );
      }
      if (msg === "UNSUPPORTED_TYPE") {
        return NextResponse.json(
          { error: "Only valid JPEG, PNG, and WebP images are allowed." },
          { status: 400 }
        );
      }
      if (msg === "CORRUPT_IMAGE" || msg === "INVALID_DIMENSIONS" || msg === "EMPTY_FILE") {
        return NextResponse.json(
          { error: "The selected image appears corrupt or invalid." },
          { status: 400 }
        );
      }
      console.error("Accountless member photo upload failed:", err);
      return NextResponse.json(
        { error: "Failed to upload ID photo." },
        { status: 500 }
      );
    }

    const oldPendingKey = member.pendingProfileImageKey;
    const now = new Date();

    await db
      .update(schema.members)
      .set({
        pendingProfileImageKey: uploaded.key,
        photoReviewStatus: "pending",
        photoReviewNotes: null,
        photoSubmittedAt: now,
        updatedAt: now,
      })
      .where(eq(schema.members.id, member.id));

    if (oldPendingKey && oldPendingKey !== uploaded.key && oldPendingKey.startsWith("member-photos/")) {
      await deletePrivateStorageObject(oldPendingKey);
    }

    await recordAuditLog({
      actorType: "member",
      actorId: member.membershipNumber,
      action: "member.id_photo_submitted",
      entityType: "member",
      entityId: member.id,
      details: {
        mime: uploaded.mime,
        size: uploaded.size,
        width: uploaded.width,
        height: uploaded.height,
      },
      ipAddress: ip,
    });

    return NextResponse.json({
      pendingPhotoUrl: mediaUrlForKey(uploaded.key),
      photoReviewStatus: "pending",
      photoSubmittedAt: now.toISOString(),
      dimensions: { width: uploaded.width, height: uploaded.height },
      size: uploaded.size,
    });
  } catch (err) {
    console.error("Digital ID photo POST error:", err);
    return NextResponse.json(
      { error: "Failed to process ID photo upload." },
      { status: 500 }
    );
  }
}
