import { NextResponse } from "next/server";
import { and, asc, eq, ilike, inArray, isNotNull, or } from "drizzle-orm";
import QRCode from "qrcode";
import { getDb, schema } from "@/db";
import { requireAdminSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";
import {
  createDefaultIdTemplateConfig,
  resolveElementText,
  type IdCardMemberData,
  type IdTemplateConfig,
} from "@/lib/id-template";
import { getActiveIdTemplate } from "@/lib/id-template-server";
import { mediaUrlForKey } from "@/lib/media-storage";
import {
  formatIdCardDate,
  formatMemberAddress,
  resolveMemberIdNameParts,
} from "@/lib/member-id-fields";

const MAX_BULK_PRINT_BATCH = 200;

export async function POST(request: Request) {
  let stage = "auth";
  try {
    const admin = await requireAdminSession(["super_admin", "admin"]);

    stage = "parse_body";
    let body: {
      mode?: "selected" | "all_matching";
      memberIds?: number[];
      query?: string;
      chapterId?: number | null;
    };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request payload." },
        { status: 400 }
      );
    }

    stage = "db_connect";
    const mode = body.mode === "all_matching" ? "all_matching" : "selected";
    const db = await getDb();

    const baseConditions = [
      eq(schema.members.approvalStatus, "approved"),
      eq(schema.members.isRevoked, false),
      eq(schema.members.isArchived, false),
      isNotNull(schema.members.membershipNumber),
    ];

    let rows: Array<typeof schema.members.$inferSelect> = [];

    if (mode === "selected") {
      const requestedIds = Array.from(
        new Set(
          (Array.isArray(body.memberIds) ? body.memberIds : [])
            .map(Number)
            .filter((n) => Number.isInteger(n) && n > 0)
        )
      );
      if (requestedIds.length === 0) {
        return NextResponse.json(
          { error: "Select at least one approved member to export." },
          { status: 400 }
        );
      }
      if (requestedIds.length > MAX_BULK_PRINT_BATCH) {
        return NextResponse.json(
          {
            error: `Batch export is limited to ${MAX_BULK_PRINT_BATCH} members per PDF.`,
          },
          { status: 400 }
        );
      }

      stage = "query_selected";
      const fetched = await db
        .select()
        .from(schema.members)
        .where(and(...baseConditions, inArray(schema.members.id, requestedIds)));

      const byId = new Map(fetched.map((m) => [m.id, m]));
      rows = requestedIds
        .map((id) => byId.get(id))
        .filter((m): m is typeof schema.members.$inferSelect => Boolean(m));

      if (rows.length === 0) {
        return NextResponse.json(
          {
            error:
              "Selected member(s) are not eligible for printable IDs. Only approved, active members with issued Membership IDs can be printed.",
          },
          { status: 422 }
        );
      }
    } else {
      const q = (body.query || "").trim();
      if (q) {
        const pattern = `%${q}%`;
        baseConditions.push(
          or(
            ilike(schema.members.fullName, pattern),
            ilike(schema.members.membershipNumber, pattern),
            ilike(schema.members.email, pattern),
            ilike(schema.members.municipality, pattern)
          )!
        );
      }
      if (body.chapterId && Number.isInteger(body.chapterId) && body.chapterId > 0) {
        baseConditions.push(eq(schema.members.chapterId, body.chapterId));
      }

      rows = await db
        .select()
        .from(schema.members)
        .where(and(...baseConditions))
        .orderBy(asc(schema.members.fullName), asc(schema.members.id))
        .limit(MAX_BULK_PRINT_BATCH + 1);

      if (rows.length > MAX_BULK_PRINT_BATCH) {
        return NextResponse.json(
          {
            error: `More than ${MAX_BULK_PRINT_BATCH} members matched. Narrow your search/chapter filter or select specific members.`,
          },
          { status: 400 }
        );
      }

      if (rows.length === 0) {
        return NextResponse.json(
          {
            error:
              "No approved, active members with issued Membership IDs matched the current filter.",
          },
          { status: 422 }
        );
      }
    }

    // Resolve chapter names in a single query
    stage = "query_chapters";
    const chapterIds = Array.from(
      new Set(rows.map((r) => r.chapterId).filter((id): id is number => Boolean(id)))
    );
    const chapterMap = new Map<number, string>();
    if (chapterIds.length > 0) {
      const chRows = await db
        .select({ id: schema.chapters.id, name: schema.chapters.name })
        .from(schema.chapters)
        .where(inArray(schema.chapters.id, chapterIds));
      for (const ch of chRows) {
        chapterMap.set(ch.id, ch.name);
      }
    }

    stage = "load_active_template";
    const activeTemplate = await getActiveIdTemplate();
    const fallbackConfig = createDefaultIdTemplateConfig();
    const templateConfig: IdTemplateConfig =
      activeTemplate?.config &&
      Array.isArray(activeTemplate.config.front?.elements) &&
      Array.isArray(activeTemplate.config.back?.elements)
        ? activeTemplate.config
        : fallbackConfig;

    const visibleDynamicElements = [
      ...templateConfig.front.elements,
      ...templateConfig.back.elements,
    ].filter(
      (el) =>
        el.visible &&
        el.type !== "custom_text" &&
        el.type !== "organization_name" &&
        el.type !== "organization_logo" &&
        el.type !== "signature_image" &&
        el.type !== "qr_code"
    );

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

    stage = "map_members_and_qr";
    const items: Array<{
      id: number;
      member: IdCardMemberData;
      missingFields: string[];
    }> = await Promise.all(
      rows.map(async (m) => {
        const chapterName =
          (m.chapterId ? chapterMap.get(m.chapterId) : undefined) ||
          m.chapterAffiliationText ||
          "Independent / Provincial Pool";
        const nameParts = resolveMemberIdNameParts(m);
        const verifyUrl = `${baseUrl}/membership/digital-id?verify=${encodeURIComponent(
          m.membershipNumber ?? ""
        )}`;
        const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
          width: 180,
          margin: 1,
          color: { dark: "#18382B", light: "#FFFFFF" },
        });

        const memberData: IdCardMemberData = {
          membershipNumber: m.membershipNumber ?? "",
          fullName: m.fullName,
          lastName: nameParts.lastName,
          firstName: nameParts.firstName,
          middleName: nameParts.middleName,
          birthDate: formatIdCardDate(m.birthDate),
          address: formatMemberAddress({
            barangay: m.barangay,
            municipality: m.municipality,
            province: m.province,
          }),
          sexAssignedAtBirth: m.sexAssignedAtBirth ?? null,
          contactNumber: m.contactNumber,
          province: m.province,
          municipality: m.municipality,
          chapterName,
          dateIssued: formatIdCardDate(m.approvedAt ?? m.createdAt),
          approvalStatus: m.approvalStatus,
          verificationStatus: m.verificationStatus,
          profilePhotoUrl: mediaUrlForKey(m.profileImageKey),
          emergencyContactName: m.emergencyContactName ?? null,
          emergencyContactNumber: m.emergencyContactNumber ?? null,
          emergencyContactAddress: m.emergencyContactAddress ?? null,
          qrDataUrl,
        };

        const missingFields: string[] = [];
        for (const el of visibleDynamicElements) {
          if (el.type === "member_photo") {
            if (!memberData.profilePhotoUrl) {
              missingFields.push("Member Photo");
            }
            continue;
          }
          const val = resolveElementText(el, memberData).trim();
          if (!val) {
            missingFields.push(el.label);
          }
        }

        return { id: m.id, member: memberData, missingFields };
      })
    );

    try {
      await recordAuditLog({
        actorType: "admin",
        actorId: admin.adminId,
        action: "member.printable_ids_prepared",
        entityType: "member",
        details: { mode, count: items.length },
        ipAddress: getClientIp(request),
      });
    } catch (auditErr) {
      console.error("Printable IDs audit log warning:", auditErr);
    }

    return NextResponse.json({
      items,
      activeTemplateName: activeTemplate?.name ?? "Default 4-H ID Layout",
      templateConfig,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json(
        { error: "Printable ID export is restricted to Super Admin and Admin accounts." },
        { status: 403 }
      );
    }
    const code = (err as { code?: string })?.code;
    if (code === "42703") {
      return NextResponse.json(
        {
          error:
            "Database schema is missing required member ID columns. Run manual migration 08_member_id_card_fields.sql in Supabase SQL Editor.",
        },
        { status: 500 }
      );
    }
    if (err instanceof Error && err.message.includes("SESSION_SECRET")) {
      return NextResponse.json(
        { error: "Server session secret is not configured." },
        { status: 500 }
      );
    }
    console.error(`[PRINTABLE_IDS:${stage}] API error:`, err);
    const safeDetail =
      process.env.NODE_ENV !== "production" && err instanceof Error
        ? ` [${stage}: ${err.message}]`
        : "";
    return NextResponse.json(
      {
        error: `Unexpected error while preparing printable Membership IDs.${safeDetail}`,
      },
      { status: 500 }
    );
  }
}
