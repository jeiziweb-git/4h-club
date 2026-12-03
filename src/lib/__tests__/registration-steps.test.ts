import assert from "node:assert/strict";
import test from "node:test";
import {
  validateRegistrationStep,
  type RegistrationFormState,
} from "../registration-steps";

const validForm: RegistrationFormState = {
  firstName: "Maria",
  middleName: "Clara",
  lastName: "Santos",
  email: "maria@example.com",
  contactNumber: "09171234567",
  province: "Oriental Mindoro",
  municipality: "City of Calapan",
  barangay: "Ibaba East",
  provinceCode: "175200000",
  cityCode: "175205000",
  barangayCode: "175205001",
  addressDetails: "",
  manualAddressFallback: false,
  chapterId: "",
  chapterAffiliationText: "",
  birthDate: "2003-04-12",
  sexAssignedAtBirth: "",
  interestArea: "Crop Production & Gardening",
  emergencyContactName: "Pedro Santos",
  emergencyContactNumber: "09181234567",
  emergencyContactAddress: "Brgy. Ibaba East, City of Calapan",
  eligibilityConfirmed: true,
  guardianName: "",
  guardianContact: "",
  guardianConsent: false,
  publicDirectoryConsent: false,
  privacyConsent: true,
  website: "",
};

test("Step 1 validates required personal info, age range, and minor guardian consent", () => {
  assert.equal(
    validateRegistrationStep(1, { ...validForm, firstName: "" }).focusId,
    "firstName"
  );
  assert.equal(
    validateRegistrationStep(1, { ...validForm, lastName: "" }).focusId,
    "lastName"
  );
  assert.equal(
    validateRegistrationStep(1, { ...validForm, birthDate: "1990-01-01" }).valid,
    false
  );
  assert.equal(
    validateRegistrationStep(1, { ...validForm, birthDate: "2012-01-01" }).focusId,
    "guardianName"
  );
  assert.equal(
    validateRegistrationStep(1, {
      ...validForm,
      birthDate: "2012-01-01",
      guardianName: "Elena Santos",
      guardianConsent: true,
    }).valid,
    true
  );
  assert.equal(validateRegistrationStep(1, validForm).valid, true);
});

test("Step 2 validates contact and PSGC address fields", () => {
  assert.equal(
    validateRegistrationStep(2, { ...validForm, email: "bad-email" }).focusId,
    "email"
  );
  assert.equal(
    validateRegistrationStep(2, { ...validForm, contactNumber: "123" }).focusId,
    "contactNumber"
  );
  assert.equal(
    validateRegistrationStep(2, { ...validForm, barangay: "" }).focusId,
    "reg-barangay"
  );
  assert.equal(validateRegistrationStep(2, validForm).valid, true);
});

test("Step 3, Step 4 (required emergency contact & photo), and Step 5 validate properly", () => {
  assert.equal(
    validateRegistrationStep(3, { ...validForm, interestArea: "" }).focusId,
    "interestArea"
  );
  assert.equal(validateRegistrationStep(3, validForm).valid, true);

  assert.equal(
    validateRegistrationStep(4, { ...validForm, emergencyContactName: "" }, true).focusId,
    "emergencyContactName"
  );
  assert.equal(
    validateRegistrationStep(4, { ...validForm, emergencyContactNumber: "123" }, true)
      .focusId,
    "emergencyContactNumber"
  );
  assert.equal(
    validateRegistrationStep(4, { ...validForm, emergencyContactAddress: "" }, true)
      .focusId,
    "emergencyContactAddress"
  );
  assert.equal(validateRegistrationStep(4, validForm, false).focusId, "step4-photo-upload");
  assert.equal(validateRegistrationStep(4, validForm, true).valid, true);
  assert.equal(
    validateRegistrationStep(
      4,
      {
        ...validForm,
        eligibilityConfirmed: false,
        privacyConsent: false,
      },
      true
    ).valid,
    true,
    "Step 4 must pass when Step 4 fields and photo are valid, even if Step 5 acknowledgments are unchecked"
  );

  assert.equal(
    validateRegistrationStep(5, { ...validForm, eligibilityConfirmed: false }, true)
      .focusId,
    "eligibilityConfirmed"
  );
  assert.equal(
    validateRegistrationStep(5, { ...validForm, privacyConsent: false }, true).focusId,
    "privacyConsent"
  );
  assert.equal(validateRegistrationStep(5, validForm, false).focusId, "step4-photo-upload");
  assert.equal(
    validateRegistrationStep(5, { ...validForm, publicDirectoryConsent: false }, true)
      .valid,
    true
  );
  assert.equal(validateRegistrationStep(5, validForm, true).valid, true);
});
