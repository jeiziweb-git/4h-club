import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { getDb, schema } from "@/db";
import { requireAdminSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";
import {
  SAMPLE_ID_MEMBER,
  clampElementToCard,
  idTemplateSavePayloadSchema,
  type IdTemplateConfig,
} from "@/lib/id-template";
import {
  cleanupUnusedTemplateBackgrounds,
  getIdTemplateStudioRows,
} from "@/lib/id-template-server";
import { isSupabaseStorageConfigured } from "@/lib/supabase-storage";

function sanitizeConfig(config: IdTemplateConfig): IdTemplateConfig {
  return {
    front: {
      ...config.front,
      elements: config.front.elements.map(clampElementToCard),
    },
    back: {
      ...config.back,
      elements: config.back.elements.map(clampElementToCard),
    },
  };
}

export async function GET() {
  try {
    await requireAdminSession(["super_admin"]);
    const state = await getIdTemplateStudioRows();
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const sampleVerifyUrl = `${baseUrl}/membership/digital-id?verify=${encodeURIComponent(
      SAMPLE_ID_MEMBER.membershipNumber
    )}`;
    const sampleQrDataUrl = await QRCode.toDataURL(sampleVerifyUrl, {
      width: 180,
      margin: 1,
      color: { dark: "#18382B", light: "#FFFFFF" },
    });

    return NextResponse.json({
      draft: state.draft,
      active: state.active,
      hasActiveTemplate: Boolean(state.active),
      migrationMissing: state.migrationMissing,
      storageConfigured: isSupabaseStorageConfigured(),
      sampleQrDataUrl,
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
    console.error("ID template GET error:", err);
    return NextResponse.json(
      { error: "Failed to load Membership ID template." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const admin = await requireAdminSession(["super_admin"]);
    const body = await request.json();
    const parsed = idTemplateSavePayloadSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid template configuration." },
        { status: 400 }
      );
    }

    const { action, name } = parsed.data;
    const config = sanitizeConfig(parsed.data.config);
    const frontBackgroundKey = config.front.backgroundKey || null;
    const backBackgroundKey = config.back.backgroundKey || null;

    if (action === "apply") {
      const hasVisibleMemberField =
        config.front.elements.some((e) => e.visible) ||
        config.back.elements.some((e) => e.visible);
      if (!hasVisibleMemberField) {
        return NextResponse.json(
          { error: "At least one visible element is required before applying the template." },
          { status: 400 }
        );
      }
    }

    const db = await getDb();
    const existingRows = await db.select().from(schema.membershipIdTemplates);
    const existingDraft = existingRows.find((r) => r.status === "draft");
    const existingActive = existingRows.find((r) => r.status === "active");
    const oldKeys = [
      existingDraft?.frontBackgroundKey,
      existingDraft?.backBackgroundKey,
      existingActive?.frontBackgroundKey,
      existingActive?.backBackgroundKey,
    ];

    const now = new Date();

    const upsertStatus = async (status: "draft" | "active", activatedAt: Date | null) => {
      const existing = existingRows.find((r) => r.status === status);
      if (existing) {
        const [updated] = await db
          .update(schema.membershipIdTemplates)
          .set({
            name,
            frontBackgroundKey,
            backBackgroundKey,
            config,
            updatedByAdminId: admin.adminId,
            activatedAt: activatedAt ?? existing.activatedAt,
            updatedAt: now,
          })
          .where(eq(schema.membershipIdTemplates.id, existing.id))
          .returning();
        return updated;
      }

      const [inserted] = await db
        .insert(schema.membershipIdTemplates)
        .values({
          name,
          status,
          frontBackgroundKey,
          backBackgroundKey,
          config,
          updatedByAdminId: admin.adminId,
          activatedAt,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      return inserted;
    };

    const savedDraft = await upsertStatus("draft", null);
    const savedActive =
      action === "apply" ? await upsertStatus("active", now) : existingActive ?? null;

    await cleanupUnusedTemplateBackgrounds(oldKeys);

    await recordAuditLog({
      actorType: "admin",
      actorId: admin.adminId,
      action: action === "apply" ? "id_template.applied" : "id_template.draft_saved",
      entityType: "membership_id_template",
      entityId: action === "apply" ? savedActive?.id : savedDraft.id,
      details: { name, status: action === "apply" ? "active" : "draft" },
      ipAddress: getClientIp(request),
    });

    if (action === "apply") {
      revalidatePath("/membership/digital-id");
    }

    return NextResponse.json({
      ok: true,
      action,
      draft: {
        id: savedDraft.id,
        name: savedDraft.name,
        status: "draft" as const,
        frontBackgroundKey: savedDraft.frontBackgroundKey,
        backBackgroundKey: savedDraft.backBackgroundKey,
        config: savedDraft.config,
        activatedAt: null,
        updatedAt: savedDraft.updatedAt.toISOString(),
      },
      active: savedActive
        ? {
            id: savedActive.id,
            name: savedActive.name,
            status: "active" as const,
            frontBackgroundKey: savedActive.frontBackgroundKey,
            backBackgroundKey: savedActive.backBackgroundKey,
            config: savedActive.config,
            activatedAt: savedActive.activatedAt
              ? savedActive.activatedAt.toISOString()
              : null,
            updatedAt: savedActive.updatedAt.toISOString(),
          }
        : null,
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
    console.error("ID template PUT error:", err);
    return NextResponse.json(
      { error: "Failed to save Membership ID template to database." },
      { status: 500 }
    );
  }
}
