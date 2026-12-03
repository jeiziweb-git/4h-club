import assert from "node:assert/strict";
import test from "node:test";
import {
  getPublicDirectoryEligibilityStatus,
  hasDocumentedDirectoryConsentEvidence,
  isEligibleForPublicDirectory,
  matchesDirectoryNameTokens,
  tokenizeDirectoryQuery,
} from "../public-directory-eligibility";
import { classifyBulkDirectoryMember } from "../public-directory-bulk";

const baseEligibleMember = {
  approvalStatus: "approved",
  isRevoked: false,
  isArchived: false,
  birthDate: "2003-04-12",
  publicDirectoryConsent: true,
  publicDirectoryWithdrawnAt: null,
  publicDirectorySuppressed: false,
  publicDirectorySlug: "m-abcdef123456",
};

test("tokenizeDirectoryQuery normalizes extra whitespace and splits tokens", () => {
  assert.deepEqual(tokenizeDirectoryQuery("  Juan   Dela   Cruz  "), [
    "Juan",
    "Dela",
    "Cruz",
  ]);
  assert.deepEqual(tokenizeDirectoryQuery(""), []);
});

test("matchesDirectoryNameTokens supports first+last without middle name, partial, case-insensitive, and whitespace", () => {
  const member = {
    fullName: "Juan Santos Dela Cruz",
    firstName: "Juan",
    middleName: "Santos",
    lastName: "Dela Cruz",
  };

  assert.equal(matchesDirectoryNameTokens(member, "Juan Dela Cruz"), true);
  assert.equal(matchesDirectoryNameTokens(member, "juan dela cruz"), true);
  assert.equal(matchesDirectoryNameTokens(member, "  Juan   Cruz  "), true);
  assert.equal(matchesDirectoryNameTokens(member, "Sant"), true);
  assert.equal(matchesDirectoryNameTokens(member, "Juan Santos Dela Cruz"), true);
  assert.equal(matchesDirectoryNameTokens(member, "Maria Cruz"), false);
});

test("getPublicDirectoryEligibilityStatus reports clear status and reasons", () => {
  const eligible = getPublicDirectoryEligibilityStatus(baseEligibleMember);
  assert.equal(eligible.publicListing, "Enabled");
  assert.equal(eligible.consent, "Granted");
  assert.equal(eligible.eligibility, "Eligible");
  assert.deepEqual(eligible.reasons, []);
  assert.equal(isEligibleForPublicDirectory(baseEligibleMember), true);

  const noConsent = getPublicDirectoryEligibilityStatus({
    ...baseEligibleMember,
    publicDirectoryConsent: false,
    publicDirectorySlug: null,
  });
  assert.equal(noConsent.publicListing, "Disabled");
  assert.equal(noConsent.consent, "Not Granted");
  assert.equal(noConsent.eligibility, "Ineligible");
  assert.ok(noConsent.reasons.some((r) => /not granted public directory consent/i.test(r)));

  const withdrawn = getPublicDirectoryEligibilityStatus({
    ...baseEligibleMember,
    publicDirectoryConsent: false,
    publicDirectoryWithdrawnAt: new Date(),
  });
  assert.equal(withdrawn.publicListing, "Disabled");
  assert.equal(withdrawn.consent, "Not Granted");
  assert.equal(withdrawn.eligibility, "Ineligible");
  assert.ok(withdrawn.reasons.some((r) => /withdrew public directory consent/i.test(r)));

  const minor = getPublicDirectoryEligibilityStatus({
    ...baseEligibleMember,
    birthDate: "2012-05-01",
  });
  assert.equal(minor.eligibility, "Ineligible");
  assert.ok(minor.reasons.some((r) => /under 18/i.test(r)));

  const suppressed = getPublicDirectoryEligibilityStatus({
    ...baseEligibleMember,
    publicDirectorySuppressed: true,
  });
  assert.equal(suppressed.eligibility, "Ineligible");
  assert.ok(suppressed.reasons.some((r) => /suppressed/i.test(r)));
});

test("hasDocumentedDirectoryConsentEvidence rejects boolean-only consent lacking source/date", () => {
  assert.equal(
    hasDocumentedDirectoryConsentEvidence({
      publicDirectoryConsent: true,
      publicDirectoryConsentAt: null,
      publicDirectoryConsentSource: null,
      publicDirectoryConsentBasis: null,
      publicDirectoryWithdrawnAt: null,
    }),
    false
  );

  assert.equal(
    hasDocumentedDirectoryConsentEvidence({
      publicDirectoryConsent: true,
      publicDirectoryConsentAt: new Date(),
      publicDirectoryConsentSource: "registration",
      publicDirectoryConsentBasis: null,
      publicDirectoryWithdrawnAt: null,
    }),
    true
  );

  const missingMetaAndSlug = getPublicDirectoryEligibilityStatus({
    ...baseEligibleMember,
    publicDirectoryConsent: true,
    publicDirectoryConsentAt: null,
    publicDirectoryConsentSource: null,
    publicDirectorySlug: null,
  });
  assert.equal(missingMetaAndSlug.eligibility, "Ineligible");
  assert.equal(missingMetaAndSlug.hasDocumentedConsent, false);
  assert.ok(
    missingMetaAndSlug.reasons.some((r) => /Consent source or date is missing/i.test(r))
  );
  assert.ok(
    missingMetaAndSlug.reasons.some((r) => /profile slug has not been generated/i.test(r))
  );
});

test("classifyBulkDirectoryMember categorizes listed, ready, needs_consent, and ineligible members", () => {
  const documented = {
    ...baseEligibleMember,
    publicDirectoryConsentAt: "2026-12-01T00:00:00.000Z",
    publicDirectoryConsentSource: "registration",
  };

  assert.equal(classifyBulkDirectoryMember(documented).category, "listed");
  assert.equal(
    classifyBulkDirectoryMember({ ...documented, publicDirectorySlug: null }).category,
    "ready"
  );
  assert.equal(
    classifyBulkDirectoryMember({ ...documented, publicDirectorySuppressed: true })
      .category,
    "ready"
  );
  assert.equal(
    classifyBulkDirectoryMember({
      ...baseEligibleMember,
      publicDirectoryConsentAt: null,
      publicDirectoryConsentSource: null,
      publicDirectorySlug: null,
    }).category,
    "needs_consent"
  );
  assert.equal(
    classifyBulkDirectoryMember({
      ...documented,
      publicDirectoryWithdrawnAt: "2026-12-02T00:00:00.000Z",
    }).category,
    "needs_consent"
  );
  assert.equal(
    classifyBulkDirectoryMember({ ...documented, approvalStatus: "pending" }).category,
    "ineligible"
  );
  assert.equal(
    classifyBulkDirectoryMember({ ...documented, birthDate: "2012-04-12" }).category,
    "ineligible"
  );
});
