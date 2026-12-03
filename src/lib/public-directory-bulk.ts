import {
  getPublicDirectoryEligibilityStatus,
  hasDocumentedDirectoryConsentEvidence,
  type PublicDirectoryEligibilityInput,
} from "@/lib/public-directory-eligibility";
import { calculateAgeFromBirthDate } from "@/lib/validation";

export type BulkDirectoryCategory =
  | "listed"
  | "ready"
  | "needs_consent"
  | "ineligible";

export interface BulkDirectoryMemberSummary {
  category: BulkDirectoryCategory;
  isPubliclyListed: boolean;
  hasDocumentedConsent: boolean;
  hasWithdrawnConsent: boolean;
  isSuppressed: boolean;
  hasSlug: boolean;
  ineligibilityReasons: string[];
}

export function classifyBulkDirectoryMember(
  member: PublicDirectoryEligibilityInput
): BulkDirectoryMemberSummary {
  const status = getPublicDirectoryEligibilityStatus(member);
  const age = calculateAgeFromBirthDate(member.birthDate);
  const isBaseEligible =
    member.approvalStatus === "approved" &&
    !member.isRevoked &&
    !member.isArchived &&
    age !== null &&
    age >= 18;

  const hasWithdrawnConsent = member.publicDirectoryWithdrawnAt !== null;
  const hasDocumentedConsent = hasDocumentedDirectoryConsentEvidence(member);

  if (!isBaseEligible) {
    const baseReasons: string[] = [];
    if (member.approvalStatus !== "approved") {
      baseReasons.push(`Membership status is "${member.approvalStatus}" (must be approved)`);
    }
    if (member.isRevoked) baseReasons.push("Membership is revoked");
    if (member.isArchived) baseReasons.push("Membership is archived");
    if (age === null || age < 18) {
      baseReasons.push("Member is under 18 years old (minors are excluded)");
    }
    return {
      category: "ineligible",
      isPubliclyListed: false,
      hasDocumentedConsent,
      hasWithdrawnConsent,
      isSuppressed: member.publicDirectorySuppressed,
      hasSlug: Boolean(member.publicDirectorySlug),
      ineligibilityReasons: baseReasons,
    };
  }

  if (status.publicListing === "Enabled") {
    return {
      category: "listed",
      isPubliclyListed: true,
      hasDocumentedConsent: true,
      hasWithdrawnConsent: false,
      isSuppressed: false,
      hasSlug: Boolean(member.publicDirectorySlug),
      ineligibilityReasons: [],
    };
  }

  if (hasDocumentedConsent && !hasWithdrawnConsent) {
    return {
      category: "ready",
      isPubliclyListed: false,
      hasDocumentedConsent: true,
      hasWithdrawnConsent: false,
      isSuppressed: member.publicDirectorySuppressed,
      hasSlug: Boolean(member.publicDirectorySlug),
      ineligibilityReasons: status.reasons,
    };
  }

  return {
    category: "needs_consent",
    isPubliclyListed: false,
    hasDocumentedConsent: false,
    hasWithdrawnConsent,
    isSuppressed: member.publicDirectorySuppressed,
    hasSlug: Boolean(member.publicDirectorySlug),
    ineligibilityReasons: status.reasons,
  };
}
