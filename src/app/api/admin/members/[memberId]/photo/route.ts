import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdminSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import {
  deleteMediaFileIfUnreferenced,
  mediaUrlForKey,
  saveUploadedImage,
} from "@/lib/media-storage";
import { deletePrivateStorageObject } from "@/lib/supabase-storage";

export async function POST(
  request: Request,
  context: { params: Promise<{ memberId: string }> }
) {
  try {
    const admin = await requireAdminSession(["super_admin", "admin", "staff"]);
    const { memberId: rawId } = await context.params;
    const memberId = Number(rawId);
    if (!Number.isInteger(memberId) || memberId <= 0) {
      return NextResponse.json({ error: "Invalid member ID." }, { status: 400 });
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Image file is required." }, { status: 400 });
    }

    const db = await getDb();
    const [member] = await db
      .select({
        id: schema.members.id,
        profileImageKey: schema.members.profileImageKey,
      })
      .from(schema.members)
      .where(eq(schema.members.id, memberId))
      .limit(1);

    if (!member) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    let saved: { key: string; mime: string; size: number };
    try {
      saved = await saveUploadedImage(file, "m");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "FILE_TOO_LARGE") {
        return NextResponse.json({ error: "Image exceeds 5 MB limit." }, { status: 400 });
      }
      if (msg === "UNSUPPORTED_TYPE") {
        return NextResponse.json(
          { error: "Only valid JPEG, PNG, and WebP images are allowed." },
          { status: 400 }
        );
      }
      return NextResponse.json({ error: "Invalid image upload." }, { status: 400 });
    }

    const oldKey = member.profileImageKey;
    const now = new Date();
    await db
      .update(schema.members)
      .set({
        profileImageKey: saved.key,
        photoReviewStatus: "approved",
        photoReviewNotes: null,
        photoReviewedAt: now,
        photoReviewedByAdminId: admin.adminId,
        photoUpdatedAt: now,
        updatedAt: now,
      })
      .where(eq(schema.members.id, memberId));

    if (oldKey && oldKey !== saved.key) {
      if (oldKey.startsWith("member-photos/")) {
        await deletePrivateStorageObject(oldKey);
      } else {
        await deleteMediaFileIfUnreferenced(oldKey);
      }
    }

    await recordAuditLog({
      actorType: "admin",
      actorId: admin.adminId,
      action: "member.photo_uploaded",
      entityType: "member",
      entityId: memberId,
      details: { mime: saved.mime, size: saved.size },
    });

    revalidatePath("/organization");
    revalidatePath("/api/org-chart");

    return NextResponse.json({
      profileImageKey: saved.key,
      profilePhotoUrl: mediaUrlForKey(saved.key),
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Member photo upload error:", err);
    return NextResponse.json({ error: "Failed to upload member photo." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ memberId: string }> }
) {
  try {
    const admin = await requireAdminSession(["super_admin", "admin", "staff"]);
    const { memberId: rawId } = await context.params;
    const memberId = Number(rawId);
    if (!Number.isInteger(memberId) || memberId <= 0) {
      return NextResponse.json({ error: "Invalid member ID." }, { status: 400 });
    }

    const db = await getDb();
    const [member] = await db
      .select({
        id: schema.members.id,
        profileImageKey: schema.members.profileImageKey,
      })
      .from(schema.members)
      .where(eq(schema.members.id, memberId))
      .limit(1);

    if (!member) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    const oldKey = member.profileImageKey;
    await db
      .update(schema.members)
      .set({
        profileImageKey: null,
        photoPublicConsent: false,
        photoUpdatedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.members.id, memberId));

    if (oldKey) {
      if (oldKey.startsWith("member-photos/")) {
        await deletePrivateStorageObject(oldKey);
      } else {
        await deleteMediaFileIfUnreferenced(oldKey);
      }
    }

    await recordAuditLog({
      actorType: "admin",
      actorId: admin.adminId,
      action: "member.photo_removed",
      entityType: "member",
      entityId: memberId,
    });

    revalidatePath("/organization");
    revalidatePath("/api/org-chart");

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Member photo delete error:", err);
    return NextResponse.json({ error: "Failed to remove member photo." }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ memberId: string }> }
) {
  try {
    const admin = await requireAdminSession(["super_admin", "admin"]);
    const { memberId: rawId } = await context.params;
    const memberId = Number(rawId);
    if (!Number.isInteger(memberId) || memberId <= 0) {
      return NextResponse.json({ error: "Invalid member ID." }, { status: 400 });
    }

    const body = (await request.json()) as {
      action?: "approve_pending" | "reject_pending";
      notes?: string;
    };

    if (body.action !== "approve_pending" && body.action !== "reject_pending") {
      return NextResponse.json({ error: "Invalid photo review action." }, { status: 400 });
    }

    const db = await getDb();
    const [member] = await db
      .select({
        id: schema.members.id,
        profileImageKey: schema.members.profileImageKey,
        pendingProfileImageKey: schema.members.pendingProfileImageKey,
      })
      .from(schema.members)
      .where(eq(schema.members.id, memberId))
      .limit(1);

    if (!member) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }
    if (!member.pendingProfileImageKey) {
      return NextResponse.json(
        { error: "No pending photo submission found for this member." },
        { status: 400 }
      );
    }

    const now = new Date();

    if (body.action === "approve_pending") {
      const oldActiveKey = member.profileImageKey;
      const newActiveKey = member.pendingProfileImageKey;

      // Never automatically enable photoPublicConsent when approving an ID photo
      await db
        .update(schema.members)
        .set({
          profileImageKey: newActiveKey,
          pendingProfileImageKey: null,
          photoReviewStatus: "approved",
          photoReviewNotes: body.notes?.trim() || null,
          photoReviewedAt: now,
          photoReviewedByAdminId: admin.adminId,
          photoUpdatedAt: now,
          updatedAt: now,
        })
        .where(eq(schema.members.id, memberId));

      if (oldActiveKey && oldActiveKey !== newActiveKey) {
        if (oldActiveKey.startsWith("member-photos/")) {
          await deletePrivateStorageObject(oldActiveKey);
        } else {
          await deleteMediaFileIfUnreferenced(oldActiveKey);
        }
      }

      await recordAuditLog({
        actorType: "admin",
        actorId: admin.adminId,
        action: "member.photo_approved",
        entityType: "member",
        entityId: memberId,
      });

      revalidatePath("/organization");
      revalidatePath("/api/org-chart");

      return NextResponse.json({
        profilePhotoUrl: mediaUrlForKey(newActiveKey),
        pendingPhotoUrl: null,
        photoReviewStatus: "approved",
      });
    }

    const rejectedKey = member.pendingProfileImageKey;
    await db
      .update(schema.members)
      .set({
        pendingProfileImageKey: null,
        photoReviewStatus: "rejected",
        photoReviewNotes: body.notes?.trim() || "Photo did not meet ID photo guidelines.",
        photoReviewedAt: now,
        photoReviewedByAdminId: admin.adminId,
        updatedAt: now,
      })
      .where(eq(schema.members.id, memberId));

    if (rejectedKey.startsWith("member-photos/")) {
      await deletePrivateStorageObject(rejectedKey);
    } else {
      await deleteMediaFileIfUnreferenced(rejectedKey);
    }

    await recordAuditLog({
      actorType: "admin",
      actorId: admin.adminId,
      action: "member.photo_rejected",
      entityType: "member",
      entityId: memberId,
      details: { notes: body.notes?.trim() || null },
    });

    return NextResponse.json({
      profilePhotoUrl: mediaUrlForKey(member.profileImageKey),
      pendingPhotoUrl: null,
      photoReviewStatus: "rejected",
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    console.error("Member photo PATCH error:", err);
    return NextResponse.json(
      { error: "Failed to process photo review action." },
      { status: 500 }
    );
  }
}
