import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdminSession } from "@/lib/auth";
import { hasDocumentedDirectoryConsentEvidence } from "@/lib/public-directory-eligibility";
import { generateUniqueOpaqueDirectorySlug } from "@/lib/public-member-directory";
import { calculateAgeFromBirthDate } from "@/lib/validation";

export interface BulkPublicDirectoryResultItem {
  memberId: number;
  fullName: string;
  status: "updated" | "skipped";
  reason?: string;
  slug?: string | null;
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdminSession(["super_admin"]);
    const body = (await request.json()) as {
      action?: "enable" | "disable";
      memberIds?: number[];
      perMemberBasis?: Record<string, string>;
      confirmPostWithdrawalIds?: number[];
    };

    if (body.action !== "enable" && body.action !== "disable") {
      return NextResponse.json(
        { error: "Action must be either 'enable' or 'disable'." },
        { status: 400 }
      );
    }

    const rawIds = Array.isArray(body.memberIds) ? body.memberIds : [];
    const memberIds = Array.from(
      new Set(rawIds.filter((id) => Number.isInteger(id) && id > 0))
    );

    if (memberIds.length === 0) {
      return NextResponse.json(
        { error: "Select at least one member." },
        { status: 400 }
      );
    }
    if (memberIds.length > 100) {
      return NextResponse.json(
        { error: "Bulk directory updates are limited to 100 members per request." },
        { status: 400 }
      );
    }

    const perMemberBasis =
      body.perMemberBasis && typeof body.perMemberBasis === "object"
        ? body.perMemberBasis
        : {};
    const confirmPostWithdrawalSet = new Set(
      Array.isArray(body.confirmPostWithdrawalIds)
        ? body.confirmPostWithdrawalIds.filter((id) => Number.isInteger(id) && id > 0)
        : []
    );

    const db = await getDb();
    const now = new Date();
    const action = body.action;

    const results = await db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(schema.members)
        .where(inArray(schema.members.id, memberIds));

      const rowById = new Map(rows.map((r) => [r.id, r]));
      const items: BulkPublicDirectoryResultItem[] = [];

      for (const id of memberIds) {
        const m = rowById.get(id);
        if (!m) {
          items.push({
            memberId: id,
            fullName: `Member #${id}`,
            status: "skipped",
            reason: "Member record not found.",
          });
          continue;
        }

        if (action === "disable") {
          if (m.publicDirectorySuppressed) {
            items.push({
              memberId: m.id,
              fullName: m.fullName,
              status: "skipped",
              reason: "Public listing is already disabled/hidden.",
            });
            continue;
          }

          await tx
            .update(schema.members)
            .set({
              publicDirectorySuppressed: true,
              publicDirectoryUpdatedAt: now,
              updatedAt: now,
            })
            .where(eq(schema.members.id, m.id));

          await tx.insert(schema.auditLogs).values({
            actorType: "admin",
            actorId: String(admin.adminId),
            action: "member.directory_suppression_updated",
            entityType: "member",
            entityId: String(m.id),
            details: {
              suppressed: true,
              bulk: true,
              adminName: admin.name,
            },
          });

          items.push({
            memberId: m.id,
            fullName: m.fullName,
            status: "updated",
            slug: m.publicDirectorySlug,
          });
          continue;
        }

        // action === "enable"
        if (m.approvalStatus !== "approved") {
          items.push({
            memberId: m.id,
            fullName: m.fullName,
            status: "skipped",
            reason: `Membership status is "${m.approvalStatus}" (must be approved).`,
          });
          continue;
        }
        if (m.isRevoked) {
          items.push({
            memberId: m.id,
            fullName: m.fullName,
            status: "skipped",
            reason: "Membership is revoked.",
          });
          continue;
        }
        if (m.isArchived) {
          items.push({
            memberId: m.id,
            fullName: m.fullName,
            status: "skipped",
            reason: "Membership is archived.",
          });
          continue;
        }

        const age = calculateAgeFromBirthDate(m.birthDate);
        if (age === null || age < 18) {
          items.push({
            memberId: m.id,
            fullName: m.fullName,
            status: "skipped",
            reason: "Member is under 18 years old (minors are excluded).",
          });
          continue;
        }

        const hasDocumentedConsent = hasDocumentedDirectoryConsentEvidence(m);
        if (hasDocumentedConsent && m.publicDirectoryWithdrawnAt === null) {
          if (!m.publicDirectorySuppressed && m.publicDirectorySlug) {
            items.push({
              memberId: m.id,
              fullName: m.fullName,
              status: "skipped",
              reason: "Already publicly listed.",
              slug: m.publicDirectorySlug,
            });
            continue;
          }

          const slug =
            m.publicDirectorySlug || (await generateUniqueOpaqueDirectorySlug(tx));

          await tx
            .update(schema.members)
            .set({
              publicDirectorySlug: slug,
              publicDirectorySuppressed: false,
              publicDirectoryUpdatedAt: now,
              updatedAt: now,
            })
            .where(eq(schema.members.id, m.id));

          await tx.insert(schema.auditLogs).values({
            actorType: "admin",
            actorId: String(admin.adminId),
            action: "member.directory_listing_activated",
            entityType: "member",
            entityId: String(m.id),
            details: {
              activatedByAdminName: admin.name,
              consentSource: m.publicDirectoryConsentSource ?? null,
              unsuppressed: m.publicDirectorySuppressed,
              bulk: true,
            },
          });

          items.push({
            memberId: m.id,
            fullName: m.fullName,
            status: "updated",
            slug,
          });
          continue;
        }

        // Member needs documented consent (missing metadata, no consent, or withdrawn)
        if (
          m.publicDirectoryWithdrawnAt !== null &&
          !confirmPostWithdrawalSet.has(m.id)
        ) {
          items.push({
            memberId: m.id,
            fullName: m.fullName,
            status: "skipped",
            reason:
              "Member withdrew consent; explicit post-withdrawal confirmation is required.",
          });
          continue;
        }

        const basisRaw = perMemberBasis[String(m.id)];
        const basis = typeof basisRaw === "string" ? basisRaw.trim() : "";
        if (basis.length < 10 || basis.length > 300) {
          items.push({
            memberId: m.id,
            fullName: m.fullName,
            status: "skipped",
            reason:
              "Documented permission basis (10–300 characters) is required for this member.",
          });
          continue;
        }

        const slug =
          m.publicDirectorySlug || (await generateUniqueOpaqueDirectorySlug(tx));

        await tx
          .update(schema.members)
          .set({
            publicDirectorySlug: slug,
            publicDirectoryConsent: true,
            publicDirectoryConsentAt: now,
            publicDirectoryWithdrawnAt: null,
            publicDirectorySuppressed: false,
            publicDirectoryUpdatedAt: now,
            publicDirectoryConsentSource: "admin_recorded",
            publicDirectoryConsentBasis: basis,
            publicDirectoryRecordedByAdminId: admin.adminId,
            updatedAt: now,
          })
          .where(eq(schema.members.id, m.id));

        await tx.insert(schema.auditLogs).values({
          actorType: "admin",
          actorId: String(admin.adminId),
          action: "member.directory_consent_recorded_by_admin",
          entityType: "member",
          entityId: String(m.id),
          details: {
            basis,
            recordedByAdminName: admin.name,
            hadPriorWithdrawal: m.publicDirectoryWithdrawnAt !== null,
            bulk: true,
          },
        });

        items.push({
          memberId: m.id,
          fullName: m.fullName,
          status: "updated",
          slug,
        });
      }

      return items;
    });

    revalidatePath("/members");
    for (const item of results) {
      if (item.status === "updated" && item.slug) {
        revalidatePath(`/members/${item.slug}`);
      }
    }

    const updatedCount = results.filter((r) => r.status === "updated").length;
    const skippedCount = results.filter((r) => r.status === "skipped").length;

    return NextResponse.json({
      action,
      updatedCount,
      skippedCount,
      results,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json(
        { error: "Only a Super Admin can manage bulk Public Directory listings." },
        { status: 403 }
      );
    }
    console.error("Bulk public directory POST error:", err);
    return NextResponse.json(
      { error: "Failed to process bulk Public Directory update." },
      { status: 500 }
    );
  }
}
