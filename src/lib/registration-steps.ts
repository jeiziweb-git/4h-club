import {
  calculateAgeFromBirthDate,
  MAX_PROGRAM_ENTRIES,
  MAX_PROGRAM_ENTRY_LENGTH,
  normalizeProgramsReceived,
} from "@/lib/validation";

export type RegistrationStep = 1 | 2 | 3 | 4 | 5;

export interface RegistrationFormState {
  firstName: string;
  middleName: string;
  lastName: string;
  email: string;
  contactNumber: string;
  province: string;
  municipality: string;
  barangay: string;
  provinceCode: string;
  cityCode: string;
  barangayCode: string;
  addressDetails: string;
  manualAddressFallback: boolean;
  chapterId: string;
  chapterAffiliationText: string;
  birthDate: string;
  sexAssignedAtBirth: string;
  interestArea: string;
  programsReceived: string[];
  rsbsaRegistered: boolean | null;
  ncfrsRegistered: boolean | null;
  emergencyContactName: string;
  emergencyContactNumber: string;
  emergencyContactAddress: string;
  eligibilityConfirmed: boolean;
  guardianName: string;
  guardianContact: string;
  guardianConsent: boolean;
  publicDirectoryConsent: boolean;
  privacyConsent: boolean;
  website: string;
}

export interface StepValidationResult {
  valid: boolean;
  error?: string;
  focusId?: string;
}

export function validateRegistrationStep(
  step: RegistrationStep,
  form: RegistrationFormState,
  hasPhoto = false
): StepValidationResult {
  if (step === 1) {
    if (form.firstName.trim().length < 1) {
      return {
        valid: false,
        error: "Please enter your first name.",
        focusId: "firstName",
      };
    }
    if (form.lastName.trim().length < 1) {
      return {
        valid: false,
        error: "Please enter your last name.",
        focusId: "lastName",
      };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.birthDate.trim())) {
      return {
        valid: false,
        error: "Please enter your date of birth.",
        focusId: "birthDate",
      };
    }
    const age = calculateAgeFromBirthDate(form.birthDate.trim());
    if (age === null || age < 12 || age > 30) {
      return {
        valid: false,
        error: "4-H Club membership is open to Filipino youth aged 12 to 30 years old.",
        focusId: "birthDate",
      };
    }
    if (age < 18) {
      if (form.guardianName.trim().length < 2) {
        return {
          valid: false,
          error: "Parent or guardian full name is required for applicants aged 12–17.",
          focusId: "guardianName",
        };
      }
      if (!form.guardianConsent) {
        return {
          valid: false,
          error: "Parental or guardian consent confirmation is required for minor applicants.",
          focusId: "guardianConsent",
        };
      }
    }
    return { valid: true };
  }

  if (step === 2) {
    const email = form.email.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return {
        valid: false,
        error: "Please enter a valid email address.",
        focusId: "email",
      };
    }
    if (form.contactNumber.trim().length < 7) {
      return {
        valid: false,
        error: "Please enter a valid contact number.",
        focusId: "contactNumber",
      };
    }
    if (form.province.trim().length < 2) {
      return {
        valid: false,
        error: "Please select your province.",
        focusId: form.manualAddressFallback ? "reg-province-manual" : "reg-province",
      };
    }
    if (form.municipality.trim().length < 2) {
      return {
        valid: false,
        error: "Please select your city or municipality.",
        focusId: form.manualAddressFallback ? "reg-city-manual" : "reg-city",
      };
    }
    if (form.barangay.trim().length < 1) {
      return {
        valid: false,
        error: "Please select your barangay.",
        focusId: form.manualAddressFallback ? "reg-barangay-manual" : "reg-barangay",
      };
    }
    return { valid: true };
  }

  if (step === 3) {
    if (form.interestArea.trim().length < 2) {
      return {
        valid: false,
        error: "Please select a primary interest area.",
        focusId: "interestArea",
      };
    }
    const rawEntries = Array.isArray(form.programsReceived) ? form.programsReceived : [];
    const tooLongIdx = rawEntries.findIndex(
      (entry) => entry.trim().length > MAX_PROGRAM_ENTRY_LENGTH
    );
    if (tooLongIdx !== -1) {
      return {
        valid: false,
        error: `Each program entry must be ${MAX_PROGRAM_ENTRY_LENGTH} characters or fewer.`,
        focusId: `program-entry-${tooLongIdx}`,
      };
    }
    if (normalizeProgramsReceived(rawEntries).length > MAX_PROGRAM_ENTRIES) {
      return {
        valid: false,
        error: `You can list up to ${MAX_PROGRAM_ENTRIES} programs or benefits.`,
        focusId: "program-entry-0",
      };
    }
    if (form.rsbsaRegistered !== true && form.rsbsaRegistered !== false) {
      return {
        valid: false,
        error: "Please indicate whether you are RSBSA registered.",
        focusId: "rsbsaRegistered-yes",
      };
    }
    if (form.ncfrsRegistered !== true && form.ncfrsRegistered !== false) {
      return {
        valid: false,
        error: "Please indicate whether you are NCFRS registered.",
        focusId: "ncfrsRegistered-yes",
      };
    }
    return { valid: true };
  }

  if (step === 4) {
    if (form.emergencyContactName.trim().length < 2) {
      return {
        valid: false,
        error: "Please enter your emergency contact's full name.",
        focusId: "emergencyContactName",
      };
    }
    if (form.emergencyContactNumber.trim().length < 7) {
      return {
        valid: false,
        error: "Please enter a valid emergency contact number.",
        focusId: "emergencyContactNumber",
      };
    }
    if (form.emergencyContactAddress.trim().length < 5) {
      return {
        valid: false,
        error: "Please enter your emergency contact's address.",
        focusId: "emergencyContactAddress",
      };
    }
    return { valid: true };
  }

  if (step === 5) {
    const step4Check = validateRegistrationStep(4, form, hasPhoto);
    if (!step4Check.valid) {
      return step4Check;
    }
    if (!form.eligibilityConfirmed) {
      return {
        valid: false,
        error: "Please confirm that you meet the 4-H Club membership eligibility requirements.",
        focusId: "eligibilityConfirmed",
      };
    }
    if (!form.privacyConsent) {
      return {
        valid: false,
        error: "You must agree to the Terms of Use and acknowledge the Privacy Policy to submit.",
        focusId: "privacyConsent",
      };
    }
    return { valid: true };
  }

  return { valid: true };
}
