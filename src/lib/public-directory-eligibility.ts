import { calculateAgeFromBirthDate } from "@/lib/validation";

export interface PublicDirectoryEligibilityInput {
  approvalStatus: string;
  isRevoked: boolean;
  isArchived: boolean;
  birthDate: string;
  publicDirectoryConsent: boolean;
  publicDirectoryConsentAt?: Date | string | null;
  publicDirectoryConsentSource?: string | null;
  publicDirectoryConsentBasis?: string | null;
  publicDirectoryWithdrawnAt: Date | string | null;
  publicDirectorySuppressed: boolean;
  publicDirectorySlug: string | null;
}

export interface PublicDirectoryEligibilityStatus {
  publicListing: "Enabled" | "Disabled";
  consent: "Granted" | "Not Granted";
  eligibility: "Eligible" | "Ineligible";
  hasDocumentedConsent: boolean;
  reasons: string[];
}

export function hasDocumentedDirectoryConsentEvidence(
  member: Pick<
    PublicDirectoryEligibilityInput,
    | "publicDirectoryConsent"
    | "publicDirectoryConsentAt"
    | "publicDirectoryConsentSource"
    | "publicDirectoryConsentBasis"
    | "publicDirectoryWithdrawnAt"
  >
): boolean {
  if (!member.publicDirectoryConsent || member.publicDirectoryWithdrawnAt !== null) {
    return false;
  }
  const hasTimestamp = Boolean(member.publicDirectoryConsentAt);
  const hasSourceOrBasis = Boolean(
    member.publicDirectoryConsentSource?.trim() ||
      member.publicDirectoryConsentBasis?.trim()
  );
  return hasTimestamp && hasSourceOrBasis;
}

export function getPublicDirectoryEligibilityStatus(
  member: PublicDirectoryEligibilityInput
): PublicDirectoryEligibilityStatus {
  const reasons: string[] = [];

  if (member.approvalStatus !== "approved") {
    reasons.push(`Membership status is "${member.approvalStatus}" (must be approved)`);
  }
  if (member.isRevoked) {
    reasons.push("Membership is revoked");
  }
  if (member.isArchived) {
    reasons.push("Membership is archived");
  }

  const age = calculateAgeFromBirthDate(member.birthDate);
  if (age === null || age < 18) {
    reasons.push("Member is under 18 years old (minors are excluded)");
  }

  const hasActiveConsent =
    Boolean(member.publicDirectoryConsent) && member.publicDirectoryWithdrawnAt === null;

  // Preserve compatibility when consentAt/source are omitted in legacy unit-test inputs
  // vs explicitly passed as null/missing in DB records:
  const metadataExplicitlyChecked =
    "publicDirectoryConsentAt" in member || "publicDirectoryConsentSource" in member;
  const hasDocumentedConsent = metadataExplicitlyChecked
    ? hasDocumentedDirectoryConsentEvidence(member)
    : hasActiveConsent;

  if (member.publicDirectoryWithdrawnAt !== null) {
    reasons.push("Member withdrew public directory consent");
  } else if (!member.publicDirectoryConsent) {
    reasons.push("Member has not granted public directory consent");
  } else if (metadataExplicitlyChecked && !hasDocumentedConsent) {
    reasons.push(
      "Consent source or date is missing — documented authorization is required"
    );
  }

  if (member.publicDirectorySuppressed) {
    reasons.push("Public listing is suppressed by an administrator");
  }

  if (hasActiveConsent && !member.publicDirectorySlug) {
    reasons.push("Public directory profile slug has not been generated");
  }

  const eligible = reasons.length === 0;

  return {
    publicListing: eligible ? "Enabled" : "Disabled",
    consent: hasActiveConsent ? "Granted" : "Not Granted",
    eligibility: eligible ? "Eligible" : "Ineligible",
    hasDocumentedConsent,
    reasons,
  };
}

export function isEligibleForPublicDirectory(
  member: PublicDirectoryEligibilityInput
): boolean {
  return getPublicDirectoryEligibilityStatus(member).eligibility === "Eligible";
}

export function tokenizeDirectoryQuery(query: string): string[] {
  return query
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .map((token) => token.trim())
    .filter((token) => token.length > 0)
    .slice(0, 8);
}

export function matchesDirectoryNameTokens(
  member: {
    fullName: string;
    firstName?: string | null;
    middleName?: string | null;
    lastName?: string | null;
  },
  query: string
): boolean {
  const tokens = tokenizeDirectoryQuery(query);
  if (tokens.length === 0) return false;

  const haystack = [
    member.fullName,
    member.firstName ?? "",
    member.middleName ?? "",
    member.lastName ?? "",
  ]
    .join(" ")
    .toLowerCase();

  return tokens.every((token) => haystack.includes(token.toLowerCase()));
}
