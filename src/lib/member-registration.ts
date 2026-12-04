import { and, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { allocateMembershipNumber } from "@/lib/membership-number";
import {
  findBestDuplicateMatch,
  type DuplicateCandidateInput,
} from "@/lib/duplicate-detection";
import { generateUniqueOpaqueDirectorySlug } from "@/lib/public-member-directory";
import { hasDocumentedDirectoryConsentEvidence } from "@/lib/public-directory-eligibility";
import { CURRENT_TERMS_VERSION } from "@/lib/membership-consent";
import { calculateAgeFromBirthDate } from "@/lib/validation";

export class ExactDuplicateError extends Error {
  matchedMemberId: number;
  matchedMembershipNumber: string | null;
  reason: string;

  constructor(
    matchedMemberId: number,
    matchedMembershipNumber: string | null,
    reason: string
  ) {
    super("Exact duplicate membership detected.");
    this.name = "ExactDuplicateError";
    this.matchedMemberId = matchedMemberId;
    this.matchedMembershipNumber = matchedMembershipNumber;
    this.reason = reason;
  }
}

export class UnresolvedDuplicateFlagError extends Error {
  constructor() {
    super("Resolve pending duplicate flags before approving this application.");
    this.name = "UnresolvedDuplicateFlagError";
  }
}

export class InvalidApprovalStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidApprovalStateError";
  }
}

export interface CreateMemberInput extends DuplicateCandidateInput {
  firstName?: string | null;
  middleName?: string | null;
  lastName?: string | null;
  sexAssignedAtBirth?: string | null;
  chapterAffiliationText?: string;
  interestArea: string;
  programsReceived?: string[];
  rsbsaRegistered?: boolean | null;
  ncfrsRegistered?: boolean | null;
  eligibilityConfirmed?: boolean;
  guardianName?: string | null;
  guardianContact?: string | null;
  guardianConsent?: boolean;
  emergencyContactName?: string | null;
  emergencyContactNumber?: string | null;
  emergencyContactAddress?: string | null;
  profileImageKey?: string | null;
  publicDirectoryConsent?: boolean;
  termsVersion?: string | null;
  approvalStatus?: "pending" | "approved" | "declined";
  adminNotes?: string;
  createdByAdminId?: number;
  createdByAdminName?: string;
}

type DbInstance = Awaited<ReturnType<typeof getDb>>;
type DbTransaction = Parameters<Parameters<DbInstance["transaction"]>[0]>[0];

/**
 * Single authorized entry point for approving a membership application and
 * atomically issuing its official 4H-{YYYY}{MM}{DD}{NNN} Membership ID.
 */
export async function approveMemberInTransaction(
  tx: DbTransaction,
  memberId: number,
  adminId: number,
  adminName: string,
  now: Date = new Date()
) {
  const rows = await tx
    .select()
    .from(schema.members)
    .where(eq(schema.members.id, memberId))
    .limit(1);

  const member = rows[0];
  if (!member) {
    throw new InvalidApprovalStateError("Member application not found.");
  }
  if (member.isRevoked || member.isArchived) {
    throw new InvalidApprovalStateError(
      "Cannot approve a revoked or archived membership record."
    );
  }

  const pendingFlags = await tx
    .select({ id: schema.duplicateFlags.id })
    .from(schema.duplicateFlags)
    .where(
      and(
        eq(schema.duplicateFlags.memberId, memberId),
        eq(schema.duplicateFlags.reviewStatus, "pending")
      )
    )
    .limit(1);

  if (pendingFlags.length > 0) {
    throw new UnresolvedDuplicateFlagError();
  }

  // Idempotent guard: repeated approval requests never issue a second ID
  if (member.approvalStatus === "approved" && member.membershipNumber) {
    return {
      member,
      newlyIssued: false,
      newlyApproved: false,
      approvalRecordId: null as number | null,
    };
  }

  const issuedNumber =
    member.membershipNumber ?? (await allocateMembershipNumber(tx, now));

  const applicantAge = calculateAgeFromBirthDate(member.birthDate);
  const shouldEnsureDirectorySlug =
    !member.publicDirectorySlug &&
    applicantAge !== null &&
    applicantAge >= 18 &&
    !member.publicDirectorySuppressed &&
    hasDocumentedDirectoryConsentEvidence(member);

  const ensuredDirectorySlug = shouldEnsureDirectorySlug
    ? await generateUniqueOpaqueDirectorySlug(tx)
    : member.publicDirectorySlug;

  const updated = await tx
    .update(schema.members)
    .set({
      membershipNumber: issuedNumber,
      approvalStatus: "approved",
      registrationStatus: "submitted",
      approvedAt: now,
      approvedByAdminId: adminId,
      publicDirectorySlug: ensuredDirectorySlug,
      ...(shouldEnsureDirectorySlug ? { publicDirectoryUpdatedAt: now } : {}),
      updatedAt: now,
    })
    .where(eq(schema.members.id, memberId))
    .returning();

  const insertedApprovalRecord = await tx
    .insert(schema.membershipRecords)
    .values({
      memberId,
      recordType: "approval",
      notes: `Application approved by ${adminName}. Official Membership ID issued: ${issuedNumber}.`,
      issuedByAdminId: adminId,
    })
    .returning({ id: schema.membershipRecords.id });

  if (member.chapterId) {
    const existingActiveHistory = await tx
      .select({ id: schema.chapterMembershipHistory.id })
      .from(schema.chapterMembershipHistory)
      .where(
        and(
          eq(schema.chapterMembershipHistory.memberId, memberId),
          eq(schema.chapterMembershipHistory.chapterId, member.chapterId),
          isNull(schema.chapterMembershipHistory.leftAt)
        )
      )
      .limit(1);

    if (existingActiveHistory.length === 0) {
      await tx.insert(schema.chapterMembershipHistory).values({
        memberId,
        chapterId: member.chapterId,
        joinedAt: now,
        leftAt: null,
        assignmentReason: "Initial chapter assignment upon membership approval",
        assignedByAdminId: adminId,
      });
    }
  }

  return {
    member: updated[0],
    newlyIssued: !member.membershipNumber,
    newlyApproved: true,
    approvalRecordId: insertedApprovalRecord[0]?.id ?? null,
  };
}

export async function registerMemberWithDuplicateCheck(input: CreateMemberInput) {
  const db = await getDb();
  const normalizedEmail = input.email.trim().toLowerCase();

  return db.transaction(async (tx) => {
    const activeMembers = await tx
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

    const match = findBestDuplicateMatch(
      {
        fullName: input.fullName,
        birthDate: input.birthDate,
        email: normalizedEmail,
        contactNumber: input.contactNumber,
        province: input.province,
        municipality: input.municipality,
        barangay: input.barangay,
        chapterId: input.chapterId ?? null,
      },
      activeMembers
    );

    if (match.outcome === "exact_duplicate" && match.matchedMemberId) {
      const matched = activeMembers.find((m) => m.id === match.matchedMemberId);
      throw new ExactDuplicateError(
        match.matchedMemberId,
        matched?.membershipNumber ?? null,
        match.reason
      );
    }

    let resolvedChapterId: number | null = null;
    if (input.chapterId) {
      const ch = await tx
        .select({ id: schema.chapters.id })
        .from(schema.chapters)
        .where(eq(schema.chapters.id, input.chapterId))
        .limit(1);
      if (ch[0]) {
        resolvedChapterId = ch[0].id;
      }
    }

    const isFlagged = match.outcome === "possible_duplicate" && match.matchedMemberId;
    const applicantAge = calculateAgeFromBirthDate(input.birthDate.trim());
    const canOptInDirectory =
      Boolean(input.publicDirectoryConsent) &&
      applicantAge !== null &&
      applicantAge >= 18;
    const now = new Date();
    const initialDirectorySlug = canOptInDirectory
      ? await generateUniqueOpaqueDirectorySlug(tx)
      : null;

    // Applications NEVER receive an official Membership ID at registration time
    const inserted = await tx
      .insert(schema.members)
      .values({
        membershipNumber: null,
        fullName: input.fullName.trim(),
        firstName: input.firstName?.trim() || null,
        middleName: input.middleName?.trim() || null,
        lastName: input.lastName?.trim() || null,
        email: normalizedEmail,
        contactNumber: input.contactNumber.trim(),
        province: input.province.trim(),
        municipality: input.municipality.trim(),
        barangay: input.barangay.trim(),
        chapterId: resolvedChapterId,
        chapterAffiliationText: input.chapterAffiliationText?.trim() || null,
        birthDate: input.birthDate.trim(),
        sexAssignedAtBirth: input.sexAssignedAtBirth?.trim() || null,
        interestArea: input.interestArea.trim(),
        programsReceived: Array.isArray(input.programsReceived)
          ? input.programsReceived.map((s) => s.trim()).filter((s) => s.length > 0)
          : [],
        rsbsaRegistered:
          typeof input.rsbsaRegistered === "boolean" ? input.rsbsaRegistered : null,
        ncfrsRegistered:
          typeof input.ncfrsRegistered === "boolean" ? input.ncfrsRegistered : null,
        eligibilityConfirmed: Boolean(input.eligibilityConfirmed),
        guardianName: input.guardianName?.trim() || null,
        guardianContact: input.guardianContact?.trim() || null,
        guardianConsent: Boolean(input.guardianConsent),
        emergencyContactName: input.emergencyContactName?.trim() || null,
        emergencyContactNumber: input.emergencyContactNumber?.trim() || null,
        emergencyContactAddress: input.emergencyContactAddress?.trim() || null,
        profileImageKey: null,
        pendingProfileImageKey: input.profileImageKey ?? null,
        photoReviewStatus: input.profileImageKey ? "pending" : "none",
        photoSubmittedAt: input.profileImageKey ? now : null,
        photoPublicConsent: false,
        photoUpdatedAt: null,
        publicDirectorySlug: initialDirectorySlug,
        publicDirectoryConsent: canOptInDirectory,
        publicDirectoryConsentAt: canOptInDirectory ? now : null,
        publicDirectoryWithdrawnAt: null,
        publicDirectorySuppressed: false,
        publicDirectoryUpdatedAt: canOptInDirectory ? now : null,
        publicDirectoryConsentSource: canOptInDirectory ? "registration" : null,
        publicDirectoryConsentBasis: canOptInDirectory
          ? "Member opted in during public registration"
          : null,
        orientationStatus: "pending",
        privacyConsent: true,
        privacyConsentAt: now,
        termsVersion: input.termsVersion?.trim() || CURRENT_TERMS_VERSION,
        registrationStatus: isFlagged ? "under_review" : "submitted",
        verificationStatus: "unverified",
        approvalStatus: isFlagged
          ? "pending"
          : input.approvalStatus === "declined"
            ? "declined"
            : "pending",
      })
      .returning();

    let member = inserted[0];

    if (isFlagged && match.matchedMemberId) {
      await tx.insert(schema.duplicateFlags).values({
        memberId: member.id,
        matchedMemberId: match.matchedMemberId,
        severity: "possible",
        confidenceScore: match.confidenceScore,
        flagReason: match.reason,
        matchingFields: match.matchingFields,
        reviewStatus: "pending",
      });
    }

    const baseNote = input.createdByAdminName
      ? `Manual admin registration by ${input.createdByAdminName}.${
          input.adminNotes ? ` Notes: ${input.adminNotes}` : ""
        }`
      : "Accountless membership application submitted.";

    await tx.insert(schema.membershipRecords).values({
      memberId: member.id,
      recordType: "registration",
      notes: isFlagged ? `${baseNote} Flagged for duplicate review.` : baseNote,
      issuedByAdminId: input.createdByAdminId ?? null,
    });

    // If an authorized admin explicitly created with immediate approval (and not flagged),
    // issue the official ID through the single approval service.
    if (
      !isFlagged &&
      input.approvalStatus === "approved" &&
      input.createdByAdminId &&
      input.createdByAdminName
    ) {
      const approved = await approveMemberInTransaction(
        tx,
        member.id,
        input.createdByAdminId,
        input.createdByAdminName
      );
      member = approved.member;
    }

    return {
      member,
      flagged: Boolean(isFlagged),
      flagReason: isFlagged ? match.reason : null,
    };
  });
}
