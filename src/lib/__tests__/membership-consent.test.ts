import assert from "node:assert/strict";
import test from "node:test";
import {
  CURRENT_TERMS_VERSION,
  formatConsentSourceLabel,
  PUBLIC_DIRECTORY_CONSENT_TEXT,
} from "../membership-consent";
import { getPublicDirectoryEligibilityStatus } from "../public-directory-eligibility";
import { membershipRegistrationSchema } from "../validation";

const validBaseRegistration = {
  firstName: "Juan",
  middleName: "Santos",
  lastName: "Dela Cruz",
  email: "juan@example.com",
  contactNumber: "09171234567",
  province: "Oriental Mindoro",
  municipality: "City of Calapan",
  barangay: "Ibaba East",
  birthDate: "2002-05-15",
  interestArea: "Crop Production & Gardening",
  emergencyContactName: "Pedro Dela Cruz",
  emergencyContactNumber: "09181234567",
  emergencyContactAddress: "Ibaba East, City of Calapan",
  eligibilityConfirmed: true,
  privacyConsent: true,
  publicDirectoryConsent: false,
  termsVersion: CURRENT_TERMS_VERSION,
};

test("membershipRegistrationSchema requires privacyConsent and keeps publicDirectoryConsent optional", () => {
  const withoutTerms = membershipRegistrationSchema.safeParse({
    ...validBaseRegistration,
    privacyConsent: false,
  });
  assert.equal(withoutTerms.success, false);

  const withoutDirectoryConsent = membershipRegistrationSchema.safeParse(validBaseRegistration);
  assert.equal(withoutDirectoryConsent.success, true);
  if (withoutDirectoryConsent.success) {
    assert.equal(withoutDirectoryConsent.data.publicDirectoryConsent, false);
  }

  const withDirectoryConsent = membershipRegistrationSchema.safeParse({
    ...validBaseRegistration,
    publicDirectoryConsent: true,
  });
  assert.equal(withDirectoryConsent.success, true);
  if (withDirectoryConsent.success) {
    assert.equal(withDirectoryConsent.data.publicDirectoryConsent, true);
  }
});

test("consent constants and source labels match specification", () => {
  assert.match(
    PUBLIC_DIRECTORY_CONSENT_TEXT,
    /I voluntarily agree to have my name, chapter, and approved 4-H affiliations displayed/
  );
  assert.equal(formatConsentSourceLabel("registration"), "Public Registration");
  assert.equal(formatConsentSourceLabel("digital_id"), "Digital ID (Email OTP)");
  assert.equal(formatConsentSourceLabel("admin_recorded"), "Admin Recorded");
  assert.equal(formatConsentSourceLabel(null), "—");
});

test("approval alone does not enable listing and minors/withdrawn members remain excluded", () => {
  const approvedWithoutConsent = getPublicDirectoryEligibilityStatus({
    approvalStatus: "approved",
    isRevoked: false,
    isArchived: false,
    birthDate: "2002-05-15",
    publicDirectoryConsent: false,
    publicDirectoryWithdrawnAt: null,
    publicDirectorySuppressed: false,
    publicDirectorySlug: null,
  });
  assert.equal(approvedWithoutConsent.publicListing, "Disabled");
  assert.equal(approvedWithoutConsent.eligibility, "Ineligible");

  const minorWithConsentFlag = getPublicDirectoryEligibilityStatus({
    approvalStatus: "approved",
    isRevoked: false,
    isArchived: false,
    birthDate: "2012-01-01",
    publicDirectoryConsent: true,
    publicDirectoryWithdrawnAt: null,
    publicDirectorySuppressed: false,
    publicDirectorySlug: "m-123456abcdef",
  });
  assert.equal(minorWithConsentFlag.publicListing, "Disabled");
  assert.equal(minorWithConsentFlag.eligibility, "Ineligible");

  const withdrawnMember = getPublicDirectoryEligibilityStatus({
    approvalStatus: "approved",
    isRevoked: false,
    isArchived: false,
    birthDate: "2002-05-15",
    publicDirectoryConsent: false,
    publicDirectoryWithdrawnAt: new Date(),
    publicDirectorySuppressed: false,
    publicDirectorySlug: "m-123456abcdef",
  });
  assert.equal(withdrawnMember.publicListing, "Disabled");
  assert.equal(withdrawnMember.consent, "Not Granted");
});
