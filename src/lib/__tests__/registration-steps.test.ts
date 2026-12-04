import assert from "node:assert/strict";
import test from "node:test";
import {
  validateRegistrationStep,
  type RegistrationFormState,
} from "../registration-steps";
import { membershipRegistrationSchema } from "../validation";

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
  programsReceived: ["Seedling Distribution", "  "],
  rsbsaRegistered: true,
  ncfrsRegistered: false,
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
  assert.equal(
    validateRegistrationStep(3, { ...validForm, rsbsaRegistered: null }).focusId,
    "rsbsaRegistered-yes"
  );
  assert.equal(
    validateRegistrationStep(3, { ...validForm, ncfrsRegistered: null }).focusId,
    "ncfrsRegistered-yes"
  );
  assert.equal(
    validateRegistrationStep(3, {
      ...validForm,
      programsReceived: ["x".repeat(121)],
    }).focusId,
    "program-entry-0"
  );
  assert.equal(
    validateRegistrationStep(3, { ...validForm, programsReceived: [""] }).valid,
    true
  );
  assert.equal(validateRegistrationStep(3, validForm).valid, true);

  const serverParsed = membershipRegistrationSchema.safeParse({
    firstName: "Maria",
    middleName: "Clara",
    lastName: "Santos",
    email: "maria@example.com",
    contactNumber: "09171234567",
    province: "Oriental Mindoro",
    municipality: "City of Calapan",
    barangay: "Ibaba East",
    birthDate: "2003-04-12",
    interestArea: "Crop Production & Gardening",
    programsReceived: ["  Youth Agri Training  ", "", "   ", "Seed Assistance"],
    rsbsaRegistered: false,
    ncfrsRegistered: true,
    emergencyContactName: "Pedro Santos",
    emergencyContactNumber: "09181234567",
    emergencyContactAddress: "Brgy. Ibaba East, City of Calapan",
    eligibilityConfirmed: true,
    privacyConsent: true,
  });
  assert.equal(serverParsed.success, true);
  if (serverParsed.success) {
    assert.deepEqual(serverParsed.data.programsReceived, [
      "Youth Agri Training",
      "Seed Assistance",
    ]);
    assert.equal(serverParsed.data.rsbsaRegistered, false);
    assert.equal(serverParsed.data.ncfrsRegistered, true);
  }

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
  assert.equal(validateRegistrationStep(4, validForm, false).valid, true);
  assert.equal(validateRegistrationStep(4, validForm, true).valid, true);
  assert.equal(
    validateRegistrationStep(
      4,
      {
        ...validForm,
        eligibilityConfirmed: false,
        privacyConsent: false,
      },
      false
    ).valid,
    true,
    "Step 4 must pass when Emergency Contact fields are valid, even without a photo or Step 5 acknowledgments"
  );

  assert.equal(
    validateRegistrationStep(5, { ...validForm, eligibilityConfirmed: false }, false)
      .focusId,
    "eligibilityConfirmed"
  );
  assert.equal(
    validateRegistrationStep(5, { ...validForm, privacyConsent: false }, false).focusId,
    "privacyConsent"
  );
  assert.equal(validateRegistrationStep(5, validForm, false).valid, true);
  assert.equal(
    validateRegistrationStep(5, { ...validForm, publicDirectoryConsent: false }, true)
      .valid,
    true
  );
  assert.equal(validateRegistrationStep(5, validForm, true).valid, true);
});
