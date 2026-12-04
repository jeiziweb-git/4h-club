import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdminSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { mediaUrlForKey } from "@/lib/media-storage";
import { generateUniqueOpaqueDirectorySlug } from "@/lib/public-member-directory";
import { hasDocumentedDirectoryConsentEvidence } from "@/lib/public-directory-eligibility";
import {
  adminUpdateMemberDetailsSchema,
  calculateAgeFromBirthDate,
} from "@/lib/validation";
import { resolveAndValidatePsgcAddress } from "@/lib/psgc";
import {
  MemberDeletionValidationError,
  MemberNotFoundError,
  permanentlyDeleteMembers,
} from "@/lib/member-deletion";
import { getClientIp } from "@/lib/rate-limit";
import { getApprovalNotificationSummary } from "@/lib/approval-email-notification";

const VALID_RELATIONSHIPS = new Set(["owner", "steward", "member_affiliated"]);

export async function GET(
  _request: Request,
  context: { params: Promise<{ memberId: string }> }
) {
  try {
    await requireAdminSession(["super_admin", "admin", "staff"]);
    const { memberId: rawId } = await context.params;
    const memberId = Number(rawId);
    if (!Number.isInteger(memberId) || memberId <= 0) {
      return NextResponse.json({ error: "Invalid member ID." }, { status: 400 });
    }

    const db = await getDb();
    const [member] = await db
      .select()
      .from(schema.members)
      .where(eq(schema.members.id, memberId))
      .limit(1);

    if (!member) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    const [
      chapterRows,
      chapterHistory,
      officerAssignments,
      linkedFarms,
      membershipRecords,
      allFarms,
      consentHistory,
      approvalNotification,
    ] = await Promise.all([
      member.chapterId
        ? db
            .select({
              id: schema.chapters.id,
              name: schema.chapters.name,
              slug: schema.chapters.slug,
              municipality: schema.chapters.municipality,
              province: schema.chapters.province,
            })
            .from(schema.chapters)
            .where(eq(schema.chapters.id, member.chapterId))
            .limit(1)
        : Promise.resolve([]),
      db
        .select({
          id: schema.chapterMembershipHistory.id,
          chapterId: schema.chapterMembershipHistory.chapterId,
          chapterName: schema.chapters.name,
          joinedAt: schema.chapterMembershipHistory.joinedAt,
          leftAt: schema.chapterMembershipHistory.leftAt,
          assignmentReason: schema.chapterMembershipHistory.assignmentReason,
          leftReason: schema.chapterMembershipHistory.leftReason,
        })
        .from(schema.chapterMembershipHistory)
        .innerJoin(
          schema.chapters,
          eq(schema.chapterMembershipHistory.chapterId, schema.chapters.id)
        )
        .where(eq(schema.chapterMembershipHistory.memberId, memberId))
        .orderBy(desc(schema.chapterMembershipHistory.joinedAt)),
      db
        .select({
          id: schema.organizationOfficerAssignments.id,
          positionId: schema.organizationOfficerAssignments.positionId,
          positionTitle: schema.organizationPositions.title,
          chartId: schema.organizationCharts.id,
          chartTitle: schema.organizationCharts.title,
          scopeType: schema.organizationCharts.scopeType,
          chapterId: schema.organizationCharts.chapterId,
          startDate: schema.organizationOfficerAssignments.startDate,
          endDate: schema.organizationOfficerAssignments.endDate,
          termLabel: schema.organizationOfficerAssignments.termLabel,
          publicConsent: schema.organizationOfficerAssignments.publicConsent,
          status: schema.organizationOfficerAssignments.status,
          notes: schema.organizationOfficerAssignments.notes,
        })
        .from(schema.organizationOfficerAssignments)
        .innerJoin(
          schema.organizationPositions,
          eq(schema.organizationOfficerAssignments.positionId, schema.organizationPositions.id)
        )
        .innerJoin(
          schema.organizationCharts,
          eq(schema.organizationPositions.chartId, schema.organizationCharts.id)
        )
        .where(eq(schema.organizationOfficerAssignments.memberId, memberId))
        .orderBy(desc(schema.organizationOfficerAssignments.startDate)),
      db
        .select({
          linkId: schema.farmMemberLinks.id,
          relationshipType: schema.farmMemberLinks.relationshipType,
          isPrimary: schema.farmMemberLinks.isPrimary,
          isVerified: schema.farmMemberLinks.isVerified,
          publicConsent: schema.farmMemberLinks.publicConsent,
          notes: schema.farmMemberLinks.notes,
          farmId: schema.farms.id,
          slug: schema.farms.slug,
          name: schema.farms.name,
          publicLocationLabel: schema.farms.publicLocationLabel,
          municipality: schema.farms.municipality,
          province: schema.farms.province,
          offerings: schema.farms.offerings,
          imageUrl: schema.farms.imageUrl,
          isPublished: schema.farms.isPublished,
        })
        .from(schema.farmMemberLinks)
        .innerJoin(schema.farms, eq(schema.farmMemberLinks.farmId, schema.farms.id))
        .where(eq(schema.farmMemberLinks.memberId, memberId))
        .orderBy(asc(schema.farms.name)),
      db
        .select()
        .from(schema.membershipRecords)
        .where(eq(schema.membershipRecords.memberId, memberId))
        .orderBy(desc(schema.membershipRecords.createdAt)),
      db
        .select({
          id: schema.farms.id,
          name: schema.farms.name,
          municipality: schema.farms.municipality,
          province: schema.farms.province,
          isPublished: schema.farms.isPublished,
        })
        .from(schema.farms)
        .orderBy(asc(schema.farms.name)),
      db
        .select({
          id: schema.auditLogs.id,
          actorType: schema.auditLogs.actorType,
          actorId: schema.auditLogs.actorId,
          action: schema.auditLogs.action,
          details: schema.auditLogs.details,
          createdAt: schema.auditLogs.createdAt,
        })
        .from(schema.auditLogs)
        .where(
          and(
            eq(schema.auditLogs.entityType, "member"),
            eq(schema.auditLogs.entityId, String(memberId)),
            inArray(schema.auditLogs.action, [
              "membership.registered",
              "membership.flagged_duplicate",
              "member.directory_consent_enabled",
              "member.directory_consent_withdrawn",
              "member.directory_consent_recorded_by_admin",
              "member.directory_listing_activated",
              "member.directory_suppression_updated",
            ])
          )
        )
        .orderBy(desc(schema.auditLogs.createdAt))
        .limit(20),
      getApprovalNotificationSummary(memberId),
    ]);

    const age = calculateAgeFromBirthDate(member.birthDate);
    const isMinor = age !== null && age < 18;

    return NextResponse.json({
      member: {
        ...member,
        profilePhotoUrl: mediaUrlForKey(member.profileImageKey),
        pendingPhotoUrl: mediaUrlForKey(member.pendingProfileImageKey),
        age,
        isMinor,
        chapter: chapterRows[0] ?? null,
      },
      chapterHistory,
      officerAssignments,
      farms: linkedFarms,
      membershipRecords,
      allFarms,
      consentHistory,
      approvalNotification,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Member profile GET error:", err);
    return NextResponse.json({ error: "Failed to load member profile." }, { status: 500 });
  }
}

export async function PATCH(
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

    const body = (await request.json()) as {
      action?:
        | "update_photo_consent"
        | "update_details"
        | "update_directory_suppression"
        | "record_directory_consent"
        | "activate_directory_listing"
        | "update_farm_link_visibility"
        | "link_farm"
        | "unlink_farm";
      basis?: string;
      confirmPostWithdrawal?: boolean;
      photoPublicConsent?: boolean;
      suppressed?: boolean;
      unsuppress?: boolean;
      enableListing?: boolean;
      linkId?: number;
      isVerified?: boolean;
      publicConsent?: boolean;
      farmId?: number;
      relationshipType?: string;
      notes?: string;
      [key: string]: unknown;
    };

    const db = await getDb();
    const [member] = await db
      .select()
      .from(schema.members)
      .where(eq(schema.members.id, memberId))
      .limit(1);

    if (!member) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    if (body.action === "update_photo_consent") {
      const age = calculateAgeFromBirthDate(member.birthDate);
      const isMinor = age !== null && age < 18;
      if (body.photoPublicConsent && isMinor) {
        return NextResponse.json(
          { error: "Minor member photos cannot be authorized for public publication." },
          { status: 400 }
        );
      }
      const nextConsent = Boolean(body.photoPublicConsent);
      await db
        .update(schema.members)
        .set({ photoPublicConsent: nextConsent, updatedAt: new Date() })
        .where(eq(schema.members.id, memberId));

      await recordAuditLog({
        actorType: "admin",
        actorId: admin.adminId,
        action: "member.photo_consent_updated",
        entityType: "member",
        entityId: memberId,
        details: { photoPublicConsent: nextConsent },
      });

      revalidatePath("/organization");
      revalidatePath("/api/org-chart");
      return NextResponse.json({ photoPublicConsent: nextConsent });
    }

    if (body.action === "update_details") {
      if (admin.role !== "super_admin" && admin.role !== "admin") {
        return NextResponse.json(
          { error: "Only Super Admin or Admin can edit member profile details." },
          { status: 403 }
        );
      }

      const parsed = adminUpdateMemberDetailsSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid member details." },
          { status: 400 }
        );
      }

      const addressCheck = await resolveAndValidatePsgcAddress(parsed.data);
      if (!addressCheck.ok) {
        return NextResponse.json({ error: addressCheck.error }, { status: 400 });
      }

      const [updated] = await db
        .update(schema.members)
        .set({
          firstName: parsed.data.firstName?.trim() || null,
          middleName: parsed.data.middleName?.trim() || null,
          lastName: parsed.data.lastName?.trim() || null,
          fullName: parsed.data.fullName,
          email: parsed.data.email.toLowerCase(),
          contactNumber: parsed.data.contactNumber,
          province: addressCheck.province,
          municipality: addressCheck.municipality,
          barangay: addressCheck.barangay,
          birthDate: parsed.data.birthDate,
          sexAssignedAtBirth: parsed.data.sexAssignedAtBirth?.trim() || null,
          interestArea: parsed.data.interestArea,
          guardianName: parsed.data.guardianName?.trim() || null,
          guardianContact: parsed.data.guardianContact?.trim() || null,
          emergencyContactName: parsed.data.emergencyContactName?.trim() || null,
          emergencyContactNumber: parsed.data.emergencyContactNumber?.trim() || null,
          emergencyContactAddress: parsed.data.emergencyContactAddress?.trim() || null,
          updatedAt: new Date(),
        })
        .where(eq(schema.members.id, memberId))
        .returning();

      await recordAuditLog({
        actorType: "admin",
        actorId: admin.adminId,
        action: "member.details_updated",
        entityType: "member",
        entityId: memberId,
      });

      return NextResponse.json({ member: updated });
    }

    if (body.action === "update_directory_suppression") {
      if (admin.role !== "super_admin" && admin.role !== "admin") {
        return NextResponse.json(
          { error: "Only Super Admin or Admin can manage directory suppression." },
          { status: 403 }
        );
      }
      const nextSuppressed = Boolean(body.suppressed);
      const now = new Date();
      await db
        .update(schema.members)
        .set({
          publicDirectorySuppressed: nextSuppressed,
          publicDirectoryUpdatedAt: now,
          updatedAt: now,
        })
        .where(eq(schema.members.id, memberId));

      await recordAuditLog({
        actorType: "admin",
        actorId: admin.adminId,
        action: "member.directory_suppression_updated",
        entityType: "member",
        entityId: memberId,
        details: { suppressed: nextSuppressed },
      });

      revalidatePath("/members");
      if (member.publicDirectorySlug) {
        revalidatePath(`/members/${member.publicDirectorySlug}`);
      }
      return NextResponse.json({
        publicDirectorySuppressed: nextSuppressed,
        publicDirectoryUpdatedAt: now.toISOString(),
      });
    }

    if (body.action === "record_directory_consent") {
      if (admin.role !== "super_admin") {
        return NextResponse.json(
          { error: "Only a Super Admin can record documented directory consent." },
          { status: 403 }
        );
      }

      if (member.approvalStatus !== "approved" || member.isRevoked || member.isArchived) {
        return NextResponse.json(
          { error: "Only active, approved members can have public directory consent recorded." },
          { status: 400 }
        );
      }

      const age = calculateAgeFromBirthDate(member.birthDate);
      if (age === null || age < 18) {
        return NextResponse.json(
          { error: "Members under 18 years old cannot be listed in the public Member Directory." },
          { status: 400 }
        );
      }

      const basis = typeof body.basis === "string" ? body.basis.trim() : "";
      if (basis.length < 10 || basis.length > 300) {
        return NextResponse.json(
          { error: "Please provide the documented authorization basis (10 to 300 characters)." },
          { status: 400 }
        );
      }

      if (member.publicDirectoryWithdrawnAt !== null && body.confirmPostWithdrawal !== true) {
        return NextResponse.json(
          {
            error:
              "This member previously withdrew public directory consent. Confirm new documented authorization before recording consent.",
          },
          { status: 400 }
        );
      }

      const now = new Date();
      const slug =
        member.publicDirectorySlug || (await generateUniqueOpaqueDirectorySlug(db));

      await db
        .update(schema.members)
        .set({
          publicDirectorySlug: slug,
          publicDirectoryConsent: true,
          publicDirectoryConsentAt: now,
          publicDirectoryWithdrawnAt: null,
          ...(body.enableListing === true ? { publicDirectorySuppressed: false } : {}),
          publicDirectoryUpdatedAt: now,
          publicDirectoryConsentSource: "admin_recorded",
          publicDirectoryConsentBasis: basis,
          publicDirectoryRecordedByAdminId: admin.adminId,
          updatedAt: now,
        })
        .where(eq(schema.members.id, memberId));

      await recordAuditLog({
        actorType: "admin",
        actorId: admin.adminId,
        action: "member.directory_consent_recorded_by_admin",
        entityType: "member",
        entityId: memberId,
        details: {
          basis,
          recordedByAdminName: admin.name,
          hadPriorWithdrawal: member.publicDirectoryWithdrawnAt !== null,
        },
      });

      revalidatePath("/members");
      revalidatePath(`/members/${slug}`);

      return NextResponse.json({
        publicDirectoryConsent: true,
        publicDirectoryConsentSource: "admin_recorded",
        publicDirectoryConsentAt: now.toISOString(),
        publicDirectorySlug: slug,
      });
    }

    if (body.action === "activate_directory_listing") {
      if (admin.role !== "super_admin") {
        return NextResponse.json(
          { error: "Only a Super Admin can activate a public directory listing." },
          { status: 403 }
        );
      }

      if (member.approvalStatus !== "approved" || member.isRevoked || member.isArchived) {
        return NextResponse.json(
          { error: "Only active, approved members can be listed in the Public Member Directory." },
          { status: 400 }
        );
      }

      const age = calculateAgeFromBirthDate(member.birthDate);
      if (age === null || age < 18) {
        return NextResponse.json(
          { error: "Members under 18 years old cannot be listed in the Public Member Directory." },
          { status: 400 }
        );
      }

      if (member.publicDirectorySuppressed && body.unsuppress !== true) {
        return NextResponse.json(
          { error: "This member's public listing is currently suppressed by an administrator." },
          { status: 400 }
        );
      }

      if (member.publicDirectoryWithdrawnAt !== null) {
        return NextResponse.json(
          {
            error:
              "This member withdrew public directory consent. Record new documented authorization first.",
          },
          { status: 400 }
        );
      }

      if (!hasDocumentedDirectoryConsentEvidence(member)) {
        return NextResponse.json(
          {
            error:
              "Existing consent is missing documented source or date. Use 'Record Documented Consent' to document actual authorization first.",
          },
          { status: 400 }
        );
      }

      const now = new Date();
      const slug =
        member.publicDirectorySlug || (await generateUniqueOpaqueDirectorySlug(db));

      await db
        .update(schema.members)
        .set({
          publicDirectorySlug: slug,
          ...(body.unsuppress === true ? { publicDirectorySuppressed: false } : {}),
          publicDirectoryUpdatedAt: now,
          updatedAt: now,
        })
        .where(eq(schema.members.id, memberId));

      await recordAuditLog({
        actorType: "admin",
        actorId: admin.adminId,
        action: "member.directory_listing_activated",
        entityType: "member",
        entityId: memberId,
        details: {
          activatedByAdminName: admin.name,
          consentSource: member.publicDirectoryConsentSource ?? null,
        },
      });

      revalidatePath("/members");
      revalidatePath(`/members/${slug}`);

      return NextResponse.json({
        publicDirectorySlug: slug,
        publicDirectoryUpdatedAt: now.toISOString(),
      });
    }

    if (body.action === "update_farm_link_visibility") {
      if (admin.role !== "super_admin" && admin.role !== "admin") {
        return NextResponse.json(
          { error: "Only Super Admin or Admin can update farm affiliation visibility." },
          { status: 403 }
        );
      }
      const linkId = Number(body.linkId);
      if (!Number.isInteger(linkId) || linkId <= 0) {
        return NextResponse.json({ error: "Valid farm link ID is required." }, { status: 400 });
      }
      await db
        .update(schema.farmMemberLinks)
        .set({
          ...(body.isVerified !== undefined ? { isVerified: Boolean(body.isVerified) } : {}),
          ...(body.publicConsent !== undefined
            ? { publicConsent: Boolean(body.publicConsent) }
            : {}),
        })
        .where(
          and(
            eq(schema.farmMemberLinks.id, linkId),
            eq(schema.farmMemberLinks.memberId, memberId)
          )
        );
      return NextResponse.json({ ok: true });
    }

    if (body.action === "link_farm") {
      const farmId = Number(body.farmId);
      const rel = body.relationshipType || "steward";
      if (!Number.isInteger(farmId) || farmId <= 0 || !VALID_RELATIONSHIPS.has(rel)) {
        return NextResponse.json({ error: "Valid farm and relationship type required." }, { status: 400 });
      }
      const [farm] = await db
        .select({ id: schema.farms.id, primaryMemberId: schema.farms.primaryMemberId })
        .from(schema.farms)
        .where(eq(schema.farms.id, farmId))
        .limit(1);
      if (!farm) {
        return NextResponse.json({ error: "Farm not found." }, { status: 404 });
      }

      const existing = await db
        .select({ id: schema.farmMemberLinks.id })
        .from(schema.farmMemberLinks)
        .where(
          and(
            eq(schema.farmMemberLinks.farmId, farmId),
            eq(schema.farmMemberLinks.memberId, memberId)
          )
        )
        .limit(1);

      if (existing.length > 0) {
        await db
          .update(schema.farmMemberLinks)
          .set({
            relationshipType: rel,
            notes: body.notes?.trim() || null,
          })
          .where(eq(schema.farmMemberLinks.id, existing[0].id));
      } else {
        await db.insert(schema.farmMemberLinks).values({
          farmId,
          memberId,
          relationshipType: rel,
          isPrimary: !farm.primaryMemberId,
          notes: body.notes?.trim() || null,
        });
      }

      if (!farm.primaryMemberId) {
        await db
          .update(schema.farms)
          .set({
            primaryMemberId: memberId,
            primaryRelationshipType: rel,
            updatedAt: new Date(),
          })
          .where(eq(schema.farms.id, farmId));
      }

      await recordAuditLog({
        actorType: "admin",
        actorId: admin.adminId,
        action: "farm.member_linked",
        entityType: "farm",
        entityId: farmId,
        details: { memberId, relationshipType: rel },
      });

      return NextResponse.json({ ok: true });
    }

    if (body.action === "unlink_farm") {
      const farmId = Number(body.farmId);
      if (!Number.isInteger(farmId) || farmId <= 0) {
        return NextResponse.json({ error: "Valid farm ID required." }, { status: 400 });
      }
      await db
        .delete(schema.farmMemberLinks)
        .where(
          and(
            eq(schema.farmMemberLinks.farmId, farmId),
            eq(schema.farmMemberLinks.memberId, memberId)
          )
        );
      await db
        .update(schema.farms)
        .set({
          primaryMemberId: null,
          primaryRelationshipType: null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(schema.farms.id, farmId),
            eq(schema.farms.primaryMemberId, memberId)
          )
        );

      await recordAuditLog({
        actorType: "admin",
        actorId: admin.adminId,
        action: "farm.member_unlinked",
        entityType: "farm",
        entityId: farmId,
        details: { memberId },
      });

      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Member profile PATCH error:", err);
    return NextResponse.json({ error: "Failed to update member profile." }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ memberId: string }> }
) {
  try {
    const admin = await requireAdminSession(["super_admin"]);
    const { memberId: rawId } = await context.params;
    const memberId = Number(rawId);
    if (!Number.isInteger(memberId) || memberId <= 0) {
      return NextResponse.json({ error: "Invalid member ID." }, { status: 400 });
    }

    let body: { confirmation?: unknown } = {};
    try {
      body = (await request.json()) as { confirmation?: unknown };
    } catch {
      return NextResponse.json(
        { error: "Confirmation payload is required." },
        { status: 400 }
      );
    }

    const result = await permanentlyDeleteMembers({
      memberIds: [memberId],
      confirmation: body.confirmation,
      actorAdminId: admin.adminId,
      mode: "individual",
      ipAddress: getClientIp(request),
    });

    revalidatePath("/admin");
    revalidatePath("/admin/members");
    revalidatePath("/members");
    revalidatePath("/organization");
    revalidatePath("/chapters");
    revalidatePath("/farms");

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json(
        { error: "Forbidden: Super Admin access required." },
        { status: 403 }
      );
    }
    if (err instanceof MemberDeletionValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    if (err instanceof MemberNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    console.error("Member DELETE error:", err);
    return NextResponse.json(
      { error: "Failed to permanently delete member record." },
      { status: 500 }
    );
  }
}
