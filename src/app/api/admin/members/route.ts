import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { mediaUrlForKey } from "@/lib/media-storage";
import { requireAdminSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { suspendInvalidOfficerAssignmentsForMember } from "@/lib/org-chart";
import { adminCreateMemberSchema } from "@/lib/validation";
import { resolveAndValidatePsgcAddress } from "@/lib/psgc";
import { DailyMembershipLimitError } from "@/lib/membership-number";
import {
  approveMemberInTransaction,
  ExactDuplicateError,
  InvalidApprovalStateError,
  registerMemberWithDuplicateCheck,
  UnresolvedDuplicateFlagError,
} from "@/lib/member-registration";
import { findBestDuplicateMatch } from "@/lib/duplicate-detection";
import { getClientIp } from "@/lib/rate-limit";
import {
  MemberDeletionValidationError,
  MemberNotFoundError,
  permanentlyDeleteMembers,
} from "@/lib/member-deletion";
import { sendApprovalNotificationForEvent } from "@/lib/approval-email-notification";

export async function GET(request: Request) {
  try {
    await requireAdminSession();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() || "";
    const filter = searchParams.get("filter") || searchParams.get("approval") || "all";
    const archiveReason = searchParams.get("archiveReason")?.trim() || "";
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = 20;

    const db = await getDb();
    const conditions = [];

    if (filter === "pending") {
      conditions.push(
        and(
          eq(schema.members.approvalStatus, "pending"),
          eq(schema.members.isArchived, false),
          eq(schema.members.isRevoked, false)
        )
      );
    } else if (filter === "approved" || filter === "declined") {
      conditions.push(
        and(
          eq(schema.members.approvalStatus, filter),
          eq(schema.members.isArchived, false),
          eq(schema.members.isRevoked, false)
        )
      );
    } else if (filter === "revoked") {
      conditions.push(eq(schema.members.isRevoked, true));
    } else if (filter === "archived") {
      conditions.push(eq(schema.members.isArchived, true));
      if (archiveReason) {
        conditions.push(ilike(schema.members.archiveReason, `%${archiveReason}%`));
      }
    } else if (filter === "flagged") {
      const pendingFlagRows = await db
        .select({ memberId: schema.duplicateFlags.memberId })
        .from(schema.duplicateFlags)
        .where(eq(schema.duplicateFlags.reviewStatus, "pending"));
      const flaggedIds = Array.from(new Set(pendingFlagRows.map((r) => r.memberId)));
      if (flaggedIds.length === 0) {
        return NextResponse.json({ items: [], total: 0, page, pageSize });
      }
      conditions.push(inArray(schema.members.id, flaggedIds));
    } else {
      // "all" shows non-archived members by default
      conditions.push(eq(schema.members.isArchived, false));
    }

    if (q) {
      conditions.push(
        or(
          ilike(schema.members.fullName, `%${q}%`),
          ilike(schema.members.membershipNumber, `%${q}%`),
          ilike(schema.members.email, `%${q}%`),
          ilike(schema.members.province, `%${q}%`)
        )
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [rows, countRows] = await Promise.all([
      db
        .select({
          id: schema.members.id,
          membershipNumber: schema.members.membershipNumber,
          fullName: schema.members.fullName,
          email: schema.members.email,
          contactNumber: schema.members.contactNumber,
          birthDate: schema.members.birthDate,
          province: schema.members.province,
          municipality: schema.members.municipality,
          barangay: schema.members.barangay,
          chapterId: schema.members.chapterId,
          chapterAffiliationText: schema.members.chapterAffiliationText,
          interestArea: schema.members.interestArea,
          eligibilityConfirmed: schema.members.eligibilityConfirmed,
          guardianName: schema.members.guardianName,
          guardianConsent: schema.members.guardianConsent,
          orientationStatus: schema.members.orientationStatus,
          registrationStatus: schema.members.registrationStatus,
          verificationStatus: schema.members.verificationStatus,
          approvalStatus: schema.members.approvalStatus,
          isRevoked: schema.members.isRevoked,
          revokedAt: schema.members.revokedAt,
          revocationReason: schema.members.revocationReason,
          isArchived: schema.members.isArchived,
          archivedAt: schema.members.archivedAt,
          archiveReason: schema.members.archiveReason,
          duplicateOfMemberId: schema.members.duplicateOfMemberId,
          profileImageKey: schema.members.profileImageKey,
          publicDirectorySlug: schema.members.publicDirectorySlug,
          publicDirectoryConsent: schema.members.publicDirectoryConsent,
          publicDirectoryConsentAt: schema.members.publicDirectoryConsentAt,
          publicDirectoryConsentSource: schema.members.publicDirectoryConsentSource,
          publicDirectoryConsentBasis: schema.members.publicDirectoryConsentBasis,
          publicDirectoryWithdrawnAt: schema.members.publicDirectoryWithdrawnAt,
          publicDirectorySuppressed: schema.members.publicDirectorySuppressed,
          createdAt: schema.members.createdAt,
        })
        .from(schema.members)
        .where(whereClause)
        .orderBy(desc(schema.members.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.members)
        .where(whereClause),
    ]);

    const memberIds = rows.map((r) => r.id);
    const flagsByMember = new Map<number, Array<Record<string, unknown>>>();

    if (memberIds.length > 0) {
      const flags = await db
        .select()
        .from(schema.duplicateFlags)
        .where(inArray(schema.duplicateFlags.memberId, memberIds))
        .orderBy(desc(schema.duplicateFlags.createdAt));

      const matchedIds = Array.from(new Set(flags.map((f) => f.matchedMemberId)));
      const matchedMap = new Map<number, Record<string, unknown>>();

      if (matchedIds.length > 0) {
        const matchedRows = await db
          .select({
            id: schema.members.id,
            membershipNumber: schema.members.membershipNumber,
            fullName: schema.members.fullName,
            birthDate: schema.members.birthDate,
            email: schema.members.email,
            contactNumber: schema.members.contactNumber,
            province: schema.members.province,
            municipality: schema.members.municipality,
            barangay: schema.members.barangay,
            chapterId: schema.members.chapterId,
            chapterAffiliationText: schema.members.chapterAffiliationText,
            approvalStatus: schema.members.approvalStatus,
            isRevoked: schema.members.isRevoked,
            isArchived: schema.members.isArchived,
          })
          .from(schema.members)
          .where(inArray(schema.members.id, matchedIds));

        for (const mr of matchedRows) {
          matchedMap.set(mr.id, mr);
        }
      }

      for (const f of flags) {
        const list = flagsByMember.get(f.memberId) ?? [];
        list.push({
          ...f,
          matchedMember: matchedMap.get(f.matchedMemberId) ?? null,
        });
        flagsByMember.set(f.memberId, list);
      }
    }

    const enriched = rows.map((row) => {
      const flags = flagsByMember.get(row.id) ?? [];
      const pendingFlag = flags.find((f) => f.reviewStatus === "pending") ?? null;
      return {
        ...row,
        profilePhotoUrl: mediaUrlForKey(row.profileImageKey),
        pendingFlag,
        flags,
      };
    });

    return NextResponse.json({
      items: enriched,
      total: countRows[0]?.count ?? 0,
      page,
      pageSize,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to fetch members" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdminSession(["super_admin", "admin", "staff"]);
    const body = (await request.json()) as {
      id: number;
      action?:
        | "confirm_unique"
        | "confirm_duplicate"
        | "dismiss_flag"
        | "revoke_and_archive"
        | "archive"
        | "restore"
        | "set_orientation";
      flagId?: number;
      reason?: string;
      orientationStatus?: "pending" | "attended";
      approvalStatus?: "pending" | "approved" | "declined";
      registrationStatus?: "submitted" | "under_review" | "archived";
    };

    if (!body.id) {
      return NextResponse.json({ error: "Member ID is required." }, { status: 400 });
    }

    // Staff cannot approve/decline/revoke/archive/resolve duplicate flags
    const requiresAdminApproval =
      body.action !== "set_orientation" &&
      (body.action !== undefined ||
        body.approvalStatus === "approved" ||
        body.approvalStatus === "declined");
    if (requiresAdminApproval && admin.role === "staff") {
      return NextResponse.json(
        { error: "Staff cannot approve, decline, revoke, or archive memberships." },
        { status: 403 }
      );
    }

    const db = await getDb();
    const target = await db.query.members.findFirst({
      where: (m) => eq(m.id, body.id),
    });

    if (!target) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    if (body.action === "set_orientation") {
      const nextOrientation =
        body.orientationStatus === "attended" ? "attended" : "pending";
      const updated = await db
        .update(schema.members)
        .set({
          orientationStatus: nextOrientation,
          updatedAt: new Date(),
        })
        .where(eq(schema.members.id, target.id))
        .returning();

      await db.insert(schema.membershipRecords).values({
        memberId: target.id,
        recordType: "status_update",
        notes: `Orientation status marked '${nextOrientation}' by ${admin.name}. (Separate from membership approval.)`,
        issuedByAdminId: admin.adminId,
      });

      await recordAuditLog({
        actorType: "admin",
        actorId: admin.adminId,
        action: "member.orientation_updated",
        entityType: "member",
        entityId: target.id,
        details: { orientationStatus: nextOrientation },
      });

      return NextResponse.json({ item: updated[0] });
    }

    // Handle duplicate review & lifecycle actions atomically
    if (body.action === "confirm_unique" || body.action === "dismiss_flag") {
      const result = await db.transaction(async (tx) => {
        const nextStatus =
          body.action === "confirm_unique" ? "confirmed_unique" : "dismissed";

        await tx
          .update(schema.duplicateFlags)
          .set({
            reviewStatus: nextStatus,
            resolutionNotes: body.reason || `Resolved as ${nextStatus} by ${admin.name}.`,
            reviewedByAdminId: admin.adminId,
            reviewedAt: new Date(),
          })
          .where(
            and(
              eq(schema.duplicateFlags.memberId, target.id),
              eq(schema.duplicateFlags.reviewStatus, "pending")
            )
          );

        const updated = await tx
          .update(schema.members)
          .set({
            registrationStatus: "submitted",
            updatedAt: new Date(),
          })
          .where(eq(schema.members.id, target.id))
          .returning();

        await tx.insert(schema.membershipRecords).values({
          memberId: target.id,
          recordType: "status_update",
          notes: `Duplicate flag ${nextStatus} by ${admin.name}. Ready for normal approval.`,
          issuedByAdminId: admin.adminId,
        });

        return updated[0];
      });

      await recordAuditLog({
        actorType: "admin",
        actorId: admin.adminId,
        action: `member.${body.action}`,
        entityType: "member",
        entityId: target.id,
      });

      return NextResponse.json({ item: result });
    }

    if (body.action === "confirm_duplicate") {
      const result = await db.transaction(async (tx) => {
        const pendingFlag = await tx
          .select()
          .from(schema.duplicateFlags)
          .where(
            and(
              eq(schema.duplicateFlags.memberId, target.id),
              eq(schema.duplicateFlags.reviewStatus, "pending")
            )
          )
          .limit(1);

        const matchedId = pendingFlag[0]?.matchedMemberId ?? null;

        await tx
          .update(schema.duplicateFlags)
          .set({
            reviewStatus: "confirmed_duplicate",
            resolutionNotes: body.reason || `Confirmed duplicate by ${admin.name}.`,
            reviewedByAdminId: admin.adminId,
            reviewedAt: new Date(),
          })
          .where(
            and(
              eq(schema.duplicateFlags.memberId, target.id),
              eq(schema.duplicateFlags.reviewStatus, "pending")
            )
          );

        const updated = await tx
          .update(schema.members)
          .set({
            duplicateOfMemberId: matchedId,
            isArchived: true,
            archivedAt: new Date(),
            archiveReason: body.reason || "Confirmed duplicate",
            archivedByAdminId: admin.adminId,
            registrationStatus: "archived",
            updatedAt: new Date(),
          })
          .where(eq(schema.members.id, target.id))
          .returning();

        await tx.insert(schema.membershipRecords).values({
          memberId: target.id,
          recordType: "status_update",
          notes: `Confirmed duplicate of member #${matchedId ?? "N/A"} and archived by ${admin.name}.`,
          issuedByAdminId: admin.adminId,
        });

        return updated[0];
      });

      await recordAuditLog({
        actorType: "admin",
        actorId: admin.adminId,
        action: "member.confirm_duplicate",
        entityType: "member",
        entityId: target.id,
      });

      return NextResponse.json({ item: result });
    }

    if (body.action === "revoke_and_archive") {
      const reason = body.reason?.trim();
      if (!reason || reason.length < 3) {
        return NextResponse.json(
          { error: "A revocation reason (at least 3 characters) is required." },
          { status: 400 }
        );
      }

      const result = await db.transaction(async (tx) => {
        await tx
          .update(schema.duplicateFlags)
          .set({
            reviewStatus: "confirmed_duplicate",
            resolutionNotes: `Revoked & archived: ${reason}`,
            reviewedByAdminId: admin.adminId,
            reviewedAt: new Date(),
          })
          .where(
            and(
              eq(schema.duplicateFlags.memberId, target.id),
              eq(schema.duplicateFlags.reviewStatus, "pending")
            )
          );

        const updated = await tx
          .update(schema.members)
          .set({
            approvalStatus: "pending",
            isRevoked: true,
            revokedAt: new Date(),
            revocationReason: reason,
            revokedByAdminId: admin.adminId,
            isArchived: true,
            archivedAt: new Date(),
            archiveReason: reason,
            archivedByAdminId: admin.adminId,
            registrationStatus: "archived",
            otpCodeHash: null,
            otpExpiresAt: null,
            updatedAt: new Date(),
          })
          .where(eq(schema.members.id, target.id))
          .returning();

        await tx.insert(schema.membershipRecords).values({
          memberId: target.id,
          recordType: "status_update",
          notes: `Membership revoked and archived by ${admin.name}. Reason: ${reason}`,
          issuedByAdminId: admin.adminId,
        });

        await suspendInvalidOfficerAssignmentsForMember(tx, {
          memberId: target.id,
          reason: `Membership revoked and archived: ${reason}`,
          adminId: admin.adminId,
        });

        return updated[0];
      });

      await recordAuditLog({
        actorType: "admin",
        actorId: admin.adminId,
        action: "member.revoked_and_archived",
        entityType: "member",
        entityId: target.id,
        details: { membershipNumber: target.membershipNumber, reason },
      });

      return NextResponse.json({ item: result });
    }

    if (body.action === "archive") {
      const reason = body.reason?.trim() || "Archived by administrator";
      const updated = await db
        .update(schema.members)
        .set({
          isArchived: true,
          archivedAt: new Date(),
          archiveReason: reason,
          archivedByAdminId: admin.adminId,
          registrationStatus: "archived",
          updatedAt: new Date(),
        })
        .where(eq(schema.members.id, target.id))
        .returning();

      await db.insert(schema.membershipRecords).values({
        memberId: target.id,
        recordType: "status_update",
        notes: `Record archived (without revocation) by ${admin.name}. Reason: ${reason}`,
        issuedByAdminId: admin.adminId,
      });

      await db.transaction((tx) =>
        suspendInvalidOfficerAssignmentsForMember(tx, {
          memberId: target.id,
          reason: `Member record archived: ${reason}`,
          adminId: admin.adminId,
        })
      );

      await recordAuditLog({
        actorType: "admin",
        actorId: admin.adminId,
        action: "member.archived",
        entityType: "member",
        entityId: target.id,
        details: { reason },
      });

      return NextResponse.json({ item: updated[0] });
    }

    if (body.action === "restore") {
      if (target.isRevoked && admin.role !== "super_admin") {
        return NextResponse.json(
          { error: "Only Super Admin can restore a revoked member." },
          { status: 403 }
        );
      }

      const activeMembers = await db
        .select({
          id: schema.members.id,
          membershipNumber: schema.members.membershipNumber,
          fullName: schema.members.fullName,
          birthDate: schema.members.birthDate,
          email: schema.members.email,
          contactNumber: schema.members.contactNumber,
          province: schema.members.province,
          municipality: schema.members.municipality,
          barangay: schema.members.barangay,
          chapterId: schema.members.chapterId,
          approvalStatus: schema.members.approvalStatus,
          isRevoked: schema.members.isRevoked,
          isArchived: schema.members.isArchived,
        })
        .from(schema.members);

      const resolvedFlags = await db
        .select({ matchedMemberId: schema.duplicateFlags.matchedMemberId })
        .from(schema.duplicateFlags)
        .where(
          and(
            eq(schema.duplicateFlags.memberId, target.id),
            or(
              eq(schema.duplicateFlags.reviewStatus, "confirmed_unique"),
              eq(schema.duplicateFlags.reviewStatus, "dismissed")
            )
          )
        );
      const ignoreIds = new Set<number>([
        target.id,
        ...resolvedFlags.map((f) => f.matchedMemberId),
      ]);

      const dupCheck = findBestDuplicateMatch(
        {
          fullName: target.fullName,
          birthDate: target.birthDate,
          email: target.email,
          contactNumber: target.contactNumber,
          province: target.province,
          municipality: target.municipality,
          barangay: target.barangay,
          chapterId: target.chapterId,
        },
        activeMembers,
        ignoreIds
      );

      if (dupCheck.outcome === "exact_duplicate") {
        return NextResponse.json(
          {
            error: `Cannot restore: conflicts with an active duplicate member (${dupCheck.reason}).`,
          },
          { status: 409 }
        );
      }

      const updated = await db
        .update(schema.members)
        .set({
          isArchived: false,
          isRevoked: false,
          approvalStatus: "pending",
          registrationStatus: target.membershipNumber ? "submitted" : "under_review",
          otpCodeHash: null,
          otpExpiresAt: null,
          updatedAt: new Date(),
        })
        .where(eq(schema.members.id, target.id))
        .returning();

      await db.insert(schema.membershipRecords).values({
        memberId: target.id,
        recordType: "status_update",
        notes: target.isRevoked
          ? `Revoked member restored to pending review by ${admin.name}.`
          : `Record restored from archive by ${admin.name}.`,
        issuedByAdminId: admin.adminId,
      });

      await recordAuditLog({
        actorType: "admin",
        actorId: admin.adminId,
        action: "member.restored",
        entityType: "member",
        entityId: target.id,
        details: { wasRevoked: target.isRevoked },
      });

      return NextResponse.json({ item: updated[0] });
    }

    // Approval triggers atomic server-side ID issuance and per-event email notification
    if (body.approvalStatus === "approved") {
      const {
        member: approvedMember,
        newlyIssued,
        newlyApproved,
        approvalRecordId,
      } = await db.transaction((tx) =>
        approveMemberInTransaction(tx, target.id, admin.adminId, admin.name)
      );

      await recordAuditLog({
        actorType: "admin",
        actorId: admin.adminId,
        action: "member.approved",
        entityType: "member",
        entityId: target.id,
        details: {
          membershipNumber: approvedMember.membershipNumber,
          newlyIssued,
          newlyApproved,
          approvalRecordId,
        },
      });

      const emailNotification = newlyApproved
        ? await sendApprovalNotificationForEvent(
            approvedMember.id,
            approvalRecordId
          )
        : {
            status: "already_processed" as const,
            messageId: null,
            failureCategory: null,
            attemptCount: 1,
          };

      return NextResponse.json({
        item: approvedMember,
        newlyIssued,
        newlyApproved,
        emailNotification,
      });
    }

    const updates: Partial<typeof schema.members.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (body.approvalStatus) updates.approvalStatus = body.approvalStatus;
    if (body.registrationStatus) updates.registrationStatus = body.registrationStatus;

    const updated = await db
      .update(schema.members)
      .set(updates)
      .where(eq(schema.members.id, body.id))
      .returning();

    await db.insert(schema.membershipRecords).values({
      memberId: body.id,
      recordType: "status_update",
      notes: `Status updated by ${admin.name}: approval=${updated[0].approvalStatus}, registration=${updated[0].registrationStatus}`,
      issuedByAdminId: admin.adminId,
    });

    await recordAuditLog({
      actorType: "admin",
      actorId: admin.adminId,
      action: "member.status_updated",
      entityType: "member",
      entityId: body.id,
      details: {
        approvalStatus: updated[0].approvalStatus,
        registrationStatus: updated[0].registrationStatus,
      },
    });

    return NextResponse.json({ item: updated[0] });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (err instanceof UnresolvedDuplicateFlagError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    if (err instanceof InvalidApprovalStateError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    if (err instanceof DailyMembershipLimitError) {
      return NextResponse.json({ error: err.message }, { status: 429 });
    }
    return NextResponse.json({ error: "Failed to update member" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdminSession(["super_admin", "admin", "staff"]);
    const body = await request.json();
    const parsed = adminCreateMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid member details." },
        { status: 400 }
      );
    }

    if (admin.role === "staff" && parsed.data.approvalStatus !== "pending") {
      return NextResponse.json(
        { error: "Staff can only submit pending member records." },
        { status: 403 }
      );
    }

    const addressCheck = await resolveAndValidatePsgcAddress(parsed.data);
    if (!addressCheck.ok) {
      return NextResponse.json({ error: addressCheck.error }, { status: 400 });
    }

    const { member, flagged } = await registerMemberWithDuplicateCheck({
      fullName: parsed.data.fullName,
      firstName: parsed.data.firstName ?? null,
      middleName: parsed.data.middleName ?? null,
      lastName: parsed.data.lastName ?? null,
      email: parsed.data.email,
      contactNumber: parsed.data.contactNumber,
      province: addressCheck.province,
      municipality: addressCheck.municipality,
      barangay: addressCheck.barangay,
      chapterId: parsed.data.chapterId ?? null,
      chapterAffiliationText: parsed.data.chapterAffiliationText,
      birthDate: parsed.data.birthDate,
      sexAssignedAtBirth: parsed.data.sexAssignedAtBirth ?? null,
      interestArea: parsed.data.interestArea,
      guardianName: parsed.data.guardianName ?? null,
      guardianContact: parsed.data.guardianContact ?? null,
      guardianConsent: parsed.data.guardianConsent ?? false,
      emergencyContactName: parsed.data.emergencyContactName ?? null,
      emergencyContactNumber: parsed.data.emergencyContactNumber ?? null,
      emergencyContactAddress: parsed.data.emergencyContactAddress ?? null,
      approvalStatus: parsed.data.approvalStatus,
      adminNotes: parsed.data.adminNotes,
      createdByAdminId: admin.adminId,
      createdByAdminName: admin.name,
    });

    await recordAuditLog({
      actorType: "admin",
      actorId: admin.adminId,
      action: flagged ? "member.created_flagged_by_admin" : "member.created_by_admin",
      entityType: "member",
      entityId: member.id,
      details: {
        membershipNumber: member.membershipNumber,
        approvalStatus: member.approvalStatus,
        flagged,
      },
      ipAddress: getClientIp(request),
    });

    const emailNotification =
      member.approvalStatus === "approved"
        ? await sendApprovalNotificationForEvent(member.id)
        : null;

    return NextResponse.json(
      { item: member, flagged, emailNotification },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (err instanceof ExactDuplicateError) {
      return NextResponse.json(
        {
          error: `Duplicate member detected (${
            err.matchedMembershipNumber ?? `ID #${err.matchedMemberId}`
          }): ${err.reason}`,
        },
        { status: 409 }
      );
    }
    if (err instanceof DailyMembershipLimitError) {
      return NextResponse.json(
        {
          error:
            "Daily membership registration capacity (999) has been reached. Please try again tomorrow.",
        },
        { status: 429 }
      );
    }
    console.error("Admin create member error:", err);
    return NextResponse.json(
      { error: "Failed to create member record." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const admin = await requireAdminSession(["super_admin"]);

    let body: { memberIds?: unknown; confirmation?: unknown } = {};
    try {
      body = (await request.json()) as {
        memberIds?: unknown;
        confirmation?: unknown;
      };
    } catch {
      return NextResponse.json(
        { error: "Request body is required." },
        { status: 400 }
      );
    }

    const result = await permanentlyDeleteMembers({
      memberIds: body.memberIds,
      confirmation: body.confirmation,
      actorAdminId: admin.adminId,
      mode: "bulk",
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
    console.error("Admin bulk DELETE members error:", err);
    return NextResponse.json(
      { error: "Failed to permanently delete selected members." },
      { status: 500 }
    );
  }
}
