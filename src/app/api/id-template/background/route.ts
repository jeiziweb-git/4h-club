import { NextResponse } from "next/server";
import { getAdminSession, getMemberIdSession } from "@/lib/auth";
import { isValidIdTemplateBackgroundKey } from "@/lib/id-template";
import { getActiveIdTemplate } from "@/lib/id-template-server";
import { downloadPrivateStorageObject } from "@/lib/supabase-storage";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const key = searchParams.get("key");

    if (!isValidIdTemplateBackgroundKey(key)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const admin = await getAdminSession();
    if (!admin) {
      const memberSession = await getMemberIdSession();
      if (!memberSession) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const active = await getActiveIdTemplate();
      if (
        !active ||
        (active.frontBackgroundKey !== key && active.backBackgroundKey !== key)
      ) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const file = await downloadPrivateStorageObject(key);
    if (!file) {
      return NextResponse.json({ error: "Background image not found." }, { status: 404 });
    }

    return new NextResponse(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        "Content-Type": file.mime,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof Error && err.message === "STORAGE_NOT_CONFIGURED") {
      return NextResponse.json(
        { error: "Supabase Storage is not configured on this server." },
        { status: 503 }
      );
    }
    console.error("ID template background GET error:", err);
    return NextResponse.json(
      { error: "Failed to load background image." },
      { status: 500 }
    );
  }
}
