import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";
import { idTemplateBackgroundUrl } from "@/lib/id-template";
import { uploadIdTemplateBackground } from "@/lib/supabase-storage";

export async function POST(request: Request) {
  try {
    const admin = await requireAdminSession(["super_admin"]);
    const formData = await request.formData();
    const file = formData.get("file");
    const sideRaw = formData.get("side");
    const side = sideRaw === "back" ? "back" : sideRaw === "front" ? "front" : null;

    if (!side) {
      return NextResponse.json({ error: "Invalid card side." }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Background image file is required." }, { status: 400 });
    }

    let uploaded: { key: string; mime: string; size: number };
    try {
      uploaded = await uploadIdTemplateBackground(side, file);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "STORAGE_NOT_CONFIGURED") {
        return NextResponse.json(
          { error: "Supabase Storage is not configured on this server." },
          { status: 503 }
        );
      }
      if (msg === "FILE_TOO_LARGE") {
        return NextResponse.json(
          { error: "Background image exceeds the 5 MB limit." },
          { status: 400 }
        );
      }
      if (msg === "UNSUPPORTED_TYPE") {
        return NextResponse.json(
          { error: "Only PNG, JPEG, and WebP images are allowed." },
          { status: 400 }
        );
      }
      if (msg === "EMPTY_FILE" || msg === "NO_FILE") {
        return NextResponse.json(
          { error: "Please select a non-empty image file." },
          { status: 400 }
        );
      }
      console.error("ID template background upload failed:", err);
      return NextResponse.json(
        { error: "Failed to upload background image to Supabase Storage." },
        { status: 500 }
      );
    }

    await recordAuditLog({
      actorType: "admin",
      actorId: admin.adminId,
      action: "id_template.background_uploaded",
      entityType: "membership_id_template",
      details: { side, key: uploaded.key, mime: uploaded.mime, size: uploaded.size },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({
      key: uploaded.key,
      url: idTemplateBackgroundUrl(uploaded.key),
      mime: uploaded.mime,
      size: uploaded.size,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json(
        { error: "ID Template Studio is restricted to Super Admin accounts." },
        { status: 403 }
      );
    }
    console.error("ID template background POST error:", err);
    return NextResponse.json(
      { error: "Failed to upload background image." },
      { status: 500 }
    );
  }
}
