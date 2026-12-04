import { z } from "zod";

export const RESOURCE_CATEGORIES = [
  "Government Agencies",
  "Agricultural Training",
  "Research & Innovation",
  "Educational Resources",
  "Other Resources",
] as const;

export function normalizeAndValidateResourceUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export const externalResourceSchema = z.object({
  title: z.string().trim().min(2, "Resource name must be at least 2 characters").max(140),
  url: z
    .string()
    .trim()
    .transform((val) => normalizeAndValidateResourceUrl(val))
    .refine((val): val is string => val !== null, {
      message: "Enter a valid HTTPS URL (e.g. https://example.gov.ph)",
    }),
  description: z.string().trim().max(500).optional().default(""),
  category: z.string().trim().max(80).optional().default("Other Resources"),
  sortOrder: z.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
});

export const INTEREST_AREAS = [
  "Sustainable Crop Production",
  "Agroforestry & Soil Stewardship",
  "Livestock & Poultry Management",
  "Agri-Enterprise & Cooperative Leadership",
  "Food Processing & Nutrition",
  "Youth Civic Governance",
] as const;

export function calculateAgeFromBirthDate(
  birthDate: string,
  now: Date = new Date()
): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dob = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(dob.getTime()) ||
    dob.getUTCFullYear() !== year ||
    dob.getUTCMonth() !== month - 1 ||
    dob.getUTCDate() !== day
  ) {
    return null;
  }
  let age = now.getUTCFullYear() - year;
  const mDiff = now.getUTCMonth() + 1 - month;
  if (mDiff < 0 || (mDiff === 0 && now.getUTCDate() < day)) {
    age -= 1;
  }
  return age;
}

export const SEX_ASSIGNED_AT_BIRTH_OPTIONS = [
  "Female",
  "Male",
  "Prefer not to disclose",
] as const;

export function buildFullName(
  firstName?: string | null,
  middleName?: string | null,
  lastName?: string | null,
  fallbackFullName?: string | null
): string {
  const parts = [firstName, middleName, lastName]
    .map((p) => (p ?? "").trim())
    .filter(Boolean);
  if (parts.length > 0) {
    return parts.join(" ");
  }
  return (fallbackFullName ?? "").trim();
}

export const MAX_PROGRAM_ENTRIES = 20;
export const MAX_PROGRAM_ENTRY_LENGTH = 120;

export function normalizeProgramsReceived(entries: unknown): string[] {
  if (!Array.isArray(entries)) return [];
  return entries
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .slice(0, MAX_PROGRAM_ENTRIES);
}

export const membershipBaseObjectSchema = z.object({
  fullName: z.string().trim().max(120).optional().default(""),
  firstName: z.string().trim().max(60).optional().nullable(),
  middleName: z.string().trim().max(60).optional().nullable(),
  lastName: z.string().trim().max(60).optional().nullable(),
  email: z.string().trim().email("Please enter a valid email address").max(160),
  contactNumber: z
    .string()
    .trim()
    .min(7, "Please enter a valid contact number")
    .max(30),
  province: z.string().trim().min(2, "Province is required").max(80),
  municipality: z.string().trim().min(2, "City or municipality is required").max(80),
  barangay: z.string().trim().min(1, "Barangay is required").max(80),
  provinceCode: z.string().trim().max(20).optional().nullable(),
  cityCode: z.string().trim().max(20).optional().nullable(),
  barangayCode: z.string().trim().max(20).optional().nullable(),
  addressDetails: z.string().trim().max(80).optional().nullable(),
  manualAddressFallback: z.boolean().optional().default(false),
  chapterId: z.number().int().positive().nullable().optional(),
  chapterAffiliationText: z.string().trim().max(120).optional().default(""),
  birthDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Birth date must be in YYYY-MM-DD format"),
  sexAssignedAtBirth: z.string().trim().max(40).optional().nullable(),
  interestArea: z.string().trim().min(2, "Select a primary interest area").max(100),
  programsReceived: z
    .array(
      z
        .string()
        .trim()
        .max(
          MAX_PROGRAM_ENTRY_LENGTH,
          `Each program entry must be ${MAX_PROGRAM_ENTRY_LENGTH} characters or fewer`
        )
    )
    .max(MAX_PROGRAM_ENTRIES, `You can list up to ${MAX_PROGRAM_ENTRIES} programs`)
    .optional()
    .default([])
    .transform((arr) => arr.filter((item) => item.length > 0)),
  rsbsaRegistered: z.boolean().nullable().optional(),
  ncfrsRegistered: z.boolean().nullable().optional(),
  eligibilityConfirmed: z.boolean().optional().default(false),
  guardianName: z.string().trim().max(120).optional().nullable(),
  guardianContact: z.string().trim().max(30).optional().nullable(),
  guardianConsent: z.boolean().optional().default(false),
  emergencyContactName: z.string().trim().max(120).optional().nullable(),
  emergencyContactNumber: z.string().trim().max(30).optional().nullable(),
  emergencyContactAddress: z.string().trim().max(240).optional().nullable(),
  publicDirectoryConsent: z.boolean().optional().default(false),
});

export const membershipBaseSchema = membershipBaseObjectSchema
  .transform((data) => ({
    ...data,
    fullName: buildFullName(data.firstName, data.middleName, data.lastName, data.fullName),
  }))
  .refine((data) => data.fullName.length >= 3, {
    message: "Full name (or First and Last Name) must be at least 3 characters",
    path: ["firstName"],
  });

export const membershipRegistrationSchema = membershipBaseObjectSchema
  .extend({
    emergencyContactName: z
      .string()
      .trim()
      .min(2, "Emergency contact full name is required")
      .max(120),
    emergencyContactNumber: z
      .string()
      .trim()
      .min(7, "Please enter a valid emergency contact number")
      .max(30),
    emergencyContactAddress: z
      .string()
      .trim()
      .min(5, "Emergency contact address is required")
      .max(240),
    rsbsaRegistered: z.boolean({
      error: "Please indicate whether you are RSBSA registered",
    }),
    ncfrsRegistered: z.boolean({
      error: "Please indicate whether you are NCFRS registered",
    }),
    eligibilityConfirmed: z.literal(true, {
      error: "Please confirm that you meet the 4-H Club membership eligibility requirements.",
    }),
    privacyConsent: z.literal(true, {
      error: "You must agree to the Membership Terms & Conditions and Privacy Notice to register.",
    }),
    termsVersion: z.string().trim().max(40).optional(),
    website: z.string().max(0).optional(), // Honeypot field
  })
  .transform((data) => ({
    ...data,
    fullName: buildFullName(data.firstName, data.middleName, data.lastName, data.fullName),
  }))
  .superRefine((data, ctx) => {
    if (data.fullName.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["firstName"],
        message: "Full name (or First and Last Name) must be at least 3 characters",
      });
    }
    const age = calculateAgeFromBirthDate(data.birthDate);
    if (age === null || age < 12 || age > 30) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["birthDate"],
        message: "4-H Club membership is open to Filipino youth aged 12 to 30 years old.",
      });
      return;
    }
    if (age < 18) {
      if (!data.guardianName || data.guardianName.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["guardianName"],
          message: "Parent or guardian full name is required for applicants aged 12–17.",
        });
      }
      if (data.guardianConsent !== true) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["guardianConsent"],
          message: "Parent or guardian consent is required for applicants aged 12–17.",
        });
      }
    }
  });

export const adminCreateMemberSchema = membershipBaseObjectSchema
  .extend({
    approvalStatus: z.enum(["pending", "approved", "declined"]).default("pending"),
    adminNotes: z.string().trim().max(500).optional().default(""),
  })
  .transform((data) => ({
    ...data,
    fullName: buildFullName(data.firstName, data.middleName, data.lastName, data.fullName),
  }))
  .refine((data) => data.fullName.length >= 3, {
    message: "Full name (or First and Last Name) must be at least 3 characters",
    path: ["firstName"],
  });

export const adminUpdateMemberDetailsSchema = z
  .object({
    firstName: z.string().trim().max(60).optional().nullable(),
    middleName: z.string().trim().max(60).optional().nullable(),
    lastName: z.string().trim().max(60).optional().nullable(),
    fullName: z.string().trim().max(120).optional().default(""),
    email: z.string().trim().email("Please enter a valid email address").max(160),
    contactNumber: z.string().trim().min(7, "Please enter a valid contact number").max(30),
    province: z.string().trim().min(2, "Province is required").max(80),
    municipality: z.string().trim().min(2, "City or municipality is required").max(80),
    barangay: z.string().trim().min(1, "Barangay is required").max(80),
    provinceCode: z.string().trim().max(20).optional().nullable(),
    cityCode: z.string().trim().max(20).optional().nullable(),
    barangayCode: z.string().trim().max(20).optional().nullable(),
    addressDetails: z.string().trim().max(80).optional().nullable(),
    manualAddressFallback: z.boolean().optional().default(false),
    birthDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Birth date must be in YYYY-MM-DD format"),
    sexAssignedAtBirth: z.string().trim().max(40).optional().nullable(),
    interestArea: z.string().trim().min(2, "Select a primary interest area").max(100),
    guardianName: z.string().trim().max(120).optional().nullable(),
    guardianContact: z.string().trim().max(30).optional().nullable(),
    emergencyContactName: z.string().trim().max(120).optional().nullable(),
    emergencyContactNumber: z.string().trim().max(30).optional().nullable(),
    emergencyContactAddress: z.string().trim().max(240).optional().nullable(),
  })
  .transform((data) => ({
    ...data,
    fullName: buildFullName(data.firstName, data.middleName, data.lastName, data.fullName),
  }))
  .refine((data) => data.fullName.length >= 3, {
    message: "Member name must be at least 3 characters",
    path: ["fullName"],
  });

export const MEMBERSHIP_NUMBER_REGEX = /^4H-(?:\d{11}|\d{4}-\d{6})$/;

export const otpRequestSchema = z.object({
  membershipNumber: z
    .string()
    .trim()
    .toUpperCase()
    .regex(MEMBERSHIP_NUMBER_REGEX, "Enter a valid membership number (e.g. 4H-20260000001)"),
  email: z.string().trim().email("Enter your registered email address"),
});

export const otpVerifySchema = z.object({
  membershipNumber: z
    .string()
    .trim()
    .toUpperCase()
    .regex(MEMBERSHIP_NUMBER_REGEX, "Invalid membership number format"),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit verification code"),
});

export const contactSubmissionSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(120),
  email: z.string().trim().email("Valid email is required").max(160),
  subject: z.string().trim().min(3, "Subject is required").max(160),
  message: z.string().trim().min(10, "Message must be at least 10 characters").max(3000),
  website: z.string().max(0).optional(), // Honeypot
});

export function normalizeAdminLoginIdentifier(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return "";
  return trimmed.includes("@") ? trimmed : `${trimmed}@gmail.com`;
}

export const adminLoginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1)
    .transform((val) => normalizeAdminLoginIdentifier(val))
    .pipe(z.string().email()),
  password: z.string().min(6),
});

export const chapterSchema = z.object({
  name: z.string().trim().min(2).max(140),
  province: z.string().trim().min(2).max(80),
  municipality: z.string().trim().min(2).max(80),
  barangay: z.string().trim().max(80).optional().nullable(),
  description: z.string().trim().min(10).max(4000),
  coordinatorName: z.string().trim().max(120).optional().nullable(),
  contactEmail: z.string().trim().email().optional().or(z.literal("")).nullable(),
  contactPhone: z.string().trim().max(40).optional().nullable(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  status: z.enum(["active", "inactive"]).default("active"),
});

export const eventSchema = z.object({
  title: z.string().trim().min(3).max(160),
  summary: z.string().trim().min(10).max(400),
  description: z.string().trim().min(15).max(8000),
  eventDate: z.string().min(1),
  endDate: z.string().optional().nullable(),
  location: z.string().trim().min(2).max(160),
  province: z.string().trim().min(2).max(80),
  category: z.enum(["training", "assembly", "field_day", "community"]).default("training"),
  imageUrl: z.string().trim().max(500).optional().nullable(),
  isPublished: z.boolean().default(false),
});

export const articleSchema = z.object({
  title: z.string().trim().min(3).max(180),
  excerpt: z.string().trim().min(10).max(500),
  content: z.string().trim().min(20).max(20000),
  category: z.enum(["story", "announcement", "field_note", "initiative"]).default("story"),
  authorName: z.string().trim().min(2).max(100),
  imageUrl: z.string().trim().max(500).optional().nullable(),
  isFeatured: z.boolean().default(false),
  isPublished: z.boolean().default(false),
});

export const farmSchema = z.object({
  name: z.string().trim().min(2).max(160),
  chapterId: z.number().int().positive().optional().nullable(),
  ownerDisplayName: z.string().trim().min(2).max(120),
  description: z.string().trim().min(10).max(4000),
  province: z.string().trim().min(2).max(80),
  municipality: z.string().trim().min(2).max(80),
  publicLocationLabel: z.string().trim().min(2).max(160),
  approximateLat: z.number().min(-90).max(90).optional().nullable(),
  approximateLng: z.number().min(-180).max(180).optional().nullable(),
  productCategories: z.array(z.string().trim().min(1)).default([]),
  offerings: z
    .array(
      z.object({
        name: z.string().trim().min(1),
        category: z.string().trim().min(1),
        seasonality: z.string().trim().optional(),
        notes: z.string().trim().optional(),
      })
    )
    .default([]),
  imageUrl: z.string().trim().max(500).optional().nullable(),
  publicContact: z.string().trim().max(160).optional().nullable(),
  locationConsent: z.boolean().default(false),
  isPublished: z.boolean().default(false),
  primaryMemberId: z.number().int().positive().optional().nullable(),
  primaryRelationshipType: z
    .enum(["owner", "steward", "member_affiliated"])
    .optional()
    .nullable(),
});

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);
}
