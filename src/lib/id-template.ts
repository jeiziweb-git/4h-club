import { z } from "zod";

export const ID_CARD_WIDTH = 856;
export const ID_CARD_HEIGHT = 540;
export const ID_CARD_MM_WIDTH = 85.6;
export const ID_CARD_MM_HEIGHT = 53.98;
export const ID_CARD_EXPORT_SCALE = 3; // 2568 x 1620 px high-res export

export const ID_ELEMENT_TYPES = [
  "member_photo",
  "last_name",
  "first_name",
  "middle_name",
  "full_name",
  "birthdate",
  "address",
  "sex_assigned_at_birth",
  "contact_number",
  "chapter_name",
  "date_issued",
  "membership_id",
  "organization_name",
  "organization_logo",
  "qr_code",
  "signature_image",
  "emergency_contact_name",
  "emergency_contact_number",
  "emergency_contact_address",
  "custom_text",
] as const;

export type IdTemplateElementType = (typeof ID_ELEMENT_TYPES)[number];

export const ID_FONT_FAMILIES = ["sans", "serif", "mono"] as const;
export type IdFontFamily = (typeof ID_FONT_FAMILIES)[number];

export const ID_FONT_WEIGHTS = ["400", "500", "600", "700"] as const;
export type IdFontWeight = (typeof ID_FONT_WEIGHTS)[number];

export const ID_TEXT_ALIGNS = ["left", "center", "right"] as const;
export type IdTextAlign = (typeof ID_TEXT_ALIGNS)[number];

export const ID_PHOTO_FITS = ["cover", "contain"] as const;
export type IdPhotoFit = (typeof ID_PHOTO_FITS)[number];

export interface IdTemplateElement {
  id: string;
  type: IdTemplateElementType;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
  text?: string;
  fontFamily?: IdFontFamily;
  fontSize?: number;
  fontWeight?: IdFontWeight;
  color?: string;
  textAlign?: IdTextAlign;
  borderRadius?: number;
  borderEnabled?: boolean;
  borderColor?: string;
  borderWidth?: number;
  photoFit?: IdPhotoFit;
}

export interface IdTemplateSideConfig {
  backgroundColor: string;
  backgroundKey: string | null;
  elements: IdTemplateElement[];
}

export interface IdTemplateConfig {
  front: IdTemplateSideConfig;
  back: IdTemplateSideConfig;
}

export interface IdTemplateRecord {
  id?: number;
  name: string;
  status: "draft" | "active";
  frontBackgroundKey: string | null;
  backBackgroundKey: string | null;
  config: IdTemplateConfig;
  activatedAt?: string | null;
  updatedAt?: string | null;
}

export interface IdCardMemberData {
  membershipNumber: string;
  fullName: string;
  lastName?: string;
  firstName?: string;
  middleName?: string;
  birthDate?: string;
  address?: string;
  sexAssignedAtBirth?: string | null;
  contactNumber?: string;
  chapterName: string;
  dateIssued?: string;
  organizationName?: string;
  province?: string;
  municipality?: string;
  approvalStatus?: string;
  verificationStatus?: string;
  profilePhotoUrl?: string | null;
  qrDataUrl: string;
  createdAt?: string;
  emergencyContactName?: string | null;
  emergencyContactNumber?: string | null;
  emergencyContactAddress?: string | null;
}

export const SAMPLE_ID_MEMBER: IdCardMemberData = {
  membershipNumber: "4H-20261128001",
  fullName: "Juan Santos Dela Cruz",
  lastName: "Dela Cruz",
  firstName: "Juan",
  middleName: "Santos",
  birthDate: "May 14, 2004",
  address: "Brgy. Balite, Calapan City, Oriental Mindoro",
  sexAssignedAtBirth: "Male",
  contactNumber: "0917 555 0148",
  chapterName: "4-H Club Balite",
  dateIssued: "Nov 28, 2026",
  organizationName: "4-H CLUB CALAPAN CITY FEDERATION",
  province: "Oriental Mindoro",
  municipality: "Calapan City",
  approvalStatus: "approved",
  verificationStatus: "email_verified",
  profilePhotoUrl: null,
  qrDataUrl: "",
  emergencyContactName: "Maria Dela Cruz",
  emergencyContactNumber: "0918 555 0192",
  emergencyContactAddress: "Brgy. Balite, Calapan City, Oriental Mindoro",
};

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export const idTemplateElementSchema = z.object({
  id: z.string().trim().min(1).max(80),
  type: z.enum(ID_ELEMENT_TYPES),
  label: z.string().trim().min(1).max(80),
  x: z.number().finite().min(0).max(ID_CARD_WIDTH),
  y: z.number().finite().min(0).max(ID_CARD_HEIGHT),
  width: z.number().finite().min(16).max(ID_CARD_WIDTH),
  height: z.number().finite().min(16).max(ID_CARD_HEIGHT),
  visible: z.boolean(),
  text: z.string().max(400).optional(),
  fontFamily: z.enum(ID_FONT_FAMILIES).optional(),
  fontSize: z.number().finite().min(8).max(96).optional(),
  fontWeight: z.enum(ID_FONT_WEIGHTS).optional(),
  color: z.string().regex(HEX_COLOR_REGEX, "Invalid hex color").optional(),
  textAlign: z.enum(ID_TEXT_ALIGNS).optional(),
  borderRadius: z.number().finite().min(0).max(500).optional(),
  borderEnabled: z.boolean().optional(),
  borderColor: z.string().regex(HEX_COLOR_REGEX, "Invalid border color").optional(),
  borderWidth: z.number().finite().min(0).max(12).optional(),
  photoFit: z.enum(ID_PHOTO_FITS).optional(),
});

export const idTemplateSideSchema = z.object({
  backgroundColor: z.string().regex(HEX_COLOR_REGEX, "Invalid background color"),
  backgroundKey: z.string().trim().max(300).nullable(),
  elements: z.array(idTemplateElementSchema).max(60),
});

export const idTemplateConfigSchema = z.object({
  front: idTemplateSideSchema,
  back: idTemplateSideSchema,
});

export const idTemplateSavePayloadSchema = z.object({
  action: z.enum(["save_draft", "apply"]),
  name: z.string().trim().min(2, "Template name is required.").max(120),
  config: idTemplateConfigSchema,
});

export function isTextElementType(type: IdTemplateElementType): boolean {
  return (
    type !== "member_photo" &&
    type !== "organization_logo" &&
    type !== "qr_code" &&
    type !== "signature_image"
  );
}

export function isValidIdTemplateBackgroundKey(key: string | null | undefined): key is string {
  if (!key) return false;
  return /^id-templates\/(front|back)\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(key);
}

export function idTemplateBackgroundUrl(key: string | null | undefined): string | null {
  if (!isValidIdTemplateBackgroundKey(key)) return null;
  return `/api/id-template/background?key=${encodeURIComponent(key)}`;
}

export function clampElementToCard(el: IdTemplateElement): IdTemplateElement {
  const width = Math.max(16, Math.min(ID_CARD_WIDTH, Math.round(el.width)));
  const height = Math.max(16, Math.min(ID_CARD_HEIGHT, Math.round(el.height)));
  const x = Math.max(0, Math.min(ID_CARD_WIDTH - width, Math.round(el.x)));
  const y = Math.max(0, Math.min(ID_CARD_HEIGHT - height, Math.round(el.y)));
  return { ...el, x, y, width, height };
}

export function getFontFamilyCss(family: IdFontFamily | undefined): string {
  switch (family) {
    case "serif":
      return "Georgia, 'Times New Roman', serif";
    case "mono":
      return "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
    default:
      return "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  }
}

export function resolveElementText(
  el: IdTemplateElement,
  member: IdCardMemberData
): string {
  switch (el.type) {
    case "last_name":
      return member.lastName ?? "";
    case "first_name":
      return member.firstName ?? "";
    case "middle_name":
      return member.middleName ?? "";
    case "full_name":
      return member.fullName;
    case "birthdate":
      return member.birthDate ?? "";
    case "address":
      return member.address ?? "";
    case "sex_assigned_at_birth":
      return member.sexAssignedAtBirth ?? "";
    case "contact_number":
      return member.contactNumber ?? "";
    case "chapter_name":
      return member.chapterName;
    case "date_issued":
      return member.dateIssued ?? "";
    case "membership_id":
      return member.membershipNumber;
    case "organization_name":
      return el.text?.trim() || member.organizationName || "4-H CLUB CALAPAN CITY FEDERATION";
    case "emergency_contact_name":
      return member.emergencyContactName ?? "";
    case "emergency_contact_number":
      return member.emergencyContactNumber ?? "";
    case "emergency_contact_address":
      return member.emergencyContactAddress ?? "";
    case "custom_text":
      return el.text ?? "";
    default:
      return "";
  }
}

export function createDefaultIdTemplateConfig(): IdTemplateConfig {
  return {
    front: {
      backgroundColor: "#FFFFFF",
      backgroundKey: null,
      elements: [
        {
          id: "front-photo",
          type: "member_photo",
          label: "Member Photo",
          x: 42,
          y: 138,
          width: 190,
          height: 230,
          visible: true,
          borderEnabled: true,
          borderColor: "#172E23",
          borderWidth: 2,
          borderRadius: 10,
          photoFit: "cover",
        },
        {
          id: "front-last-name",
          type: "last_name",
          label: "Last Name",
          x: 260,
          y: 146,
          width: 240,
          height: 30,
          visible: true,
          fontFamily: "sans",
          fontSize: 20,
          fontWeight: "700",
          color: "#172E23",
          textAlign: "left",
        },
        {
          id: "front-first-name",
          type: "first_name",
          label: "First Name",
          x: 260,
          y: 186,
          width: 240,
          height: 30,
          visible: true,
          fontFamily: "sans",
          fontSize: 20,
          fontWeight: "700",
          color: "#172E23",
          textAlign: "left",
        },
        {
          id: "front-middle-name",
          type: "middle_name",
          label: "Middle Name",
          x: 516,
          y: 186,
          width: 220,
          height: 30,
          visible: true,
          fontFamily: "sans",
          fontSize: 18,
          fontWeight: "600",
          color: "#172E23",
          textAlign: "left",
        },
        {
          id: "front-birthdate",
          type: "birthdate",
          label: "Birthdate",
          x: 260,
          y: 230,
          width: 180,
          height: 26,
          visible: true,
          fontFamily: "sans",
          fontSize: 15,
          fontWeight: "500",
          color: "#202520",
          textAlign: "left",
        },
        {
          id: "front-sex",
          type: "sex_assigned_at_birth",
          label: "Sex Assigned at Birth",
          x: 460,
          y: 230,
          width: 140,
          height: 26,
          visible: true,
          fontFamily: "sans",
          fontSize: 15,
          fontWeight: "500",
          color: "#202520",
          textAlign: "left",
        },
        {
          id: "front-contact",
          type: "contact_number",
          label: "Contact Number",
          x: 616,
          y: 230,
          width: 200,
          height: 26,
          visible: true,
          fontFamily: "sans",
          fontSize: 15,
          fontWeight: "500",
          color: "#202520",
          textAlign: "left",
        },
        {
          id: "front-address",
          type: "address",
          label: "Address",
          x: 260,
          y: 270,
          width: 556,
          height: 44,
          visible: true,
          fontFamily: "sans",
          fontSize: 15,
          fontWeight: "500",
          color: "#202520",
          textAlign: "left",
        },
        {
          id: "front-chapter",
          type: "chapter_name",
          label: "Chapter",
          x: 260,
          y: 326,
          width: 340,
          height: 28,
          visible: true,
          fontFamily: "sans",
          fontSize: 16,
          fontWeight: "600",
          color: "#172E23",
          textAlign: "left",
        },
        {
          id: "front-date-issued",
          type: "date_issued",
          label: "Date Issued",
          x: 616,
          y: 326,
          width: 200,
          height: 28,
          visible: true,
          fontFamily: "sans",
          fontSize: 15,
          fontWeight: "500",
          color: "#202520",
          textAlign: "left",
        },
        {
          id: "front-membership-id",
          type: "membership_id",
          label: "Membership ID Number",
          x: 42,
          y: 394,
          width: 280,
          height: 32,
          visible: true,
          fontFamily: "mono",
          fontSize: 18,
          fontWeight: "700",
          color: "#172E23",
          textAlign: "left",
        },
      ],
    },
    back: {
      backgroundColor: "#FFFFFF",
      backgroundKey: null,
      elements: [
        {
          id: "back-emergency-name",
          type: "emergency_contact_name",
          label: "Emergency Contact Name",
          x: 72,
          y: 300,
          width: 360,
          height: 28,
          visible: true,
          fontFamily: "sans",
          fontSize: 16,
          fontWeight: "600",
          color: "#172E23",
          textAlign: "left",
        },
        {
          id: "back-emergency-number",
          type: "emergency_contact_number",
          label: "Emergency Contact Number",
          x: 456,
          y: 300,
          width: 320,
          height: 28,
          visible: true,
          fontFamily: "sans",
          fontSize: 16,
          fontWeight: "600",
          color: "#172E23",
          textAlign: "left",
        },
        {
          id: "back-emergency-address",
          type: "emergency_contact_address",
          label: "Emergency Contact Address",
          x: 72,
          y: 344,
          width: 704,
          height: 46,
          visible: true,
          fontFamily: "sans",
          fontSize: 15,
          fontWeight: "500",
          color: "#202520",
          textAlign: "left",
        },
      ],
    },
  };
}

export interface IdPhotoCropSpec {
  aspectRatio: number;
  cropBoxWidth: number;
  cropBoxHeight: number;
  exportWidth: number;
  exportHeight: number;
}

/**
 * Reads the Member Photo element dimensions from an ID template configuration
 * and returns width / height. Falls back to 1 (1:1) if unavailable.
 */
export function resolvePhotoSlotAspectRatio(
  templateConfig?: IdTemplateConfig | null
): number {
  if (!templateConfig) return 1;
  const allElements = [
    ...(templateConfig.front?.elements ?? []),
    ...(templateConfig.back?.elements ?? []),
  ];
  const photoEl =
    allElements.find((el) => el.type === "member_photo" && el.visible !== false) ??
    allElements.find((el) => el.type === "member_photo");

  if (
    !photoEl ||
    !Number.isFinite(photoEl.width) ||
    !Number.isFinite(photoEl.height) ||
    photoEl.width <= 0 ||
    photoEl.height <= 0
  ) {
    return 1;
  }

  return photoEl.width / photoEl.height;
}

/**
 * Computes proportional crop box dimensions and high-resolution export dimensions
 * from a target photo aspect ratio (defaults to 1:1 when omitted or invalid).
 */
export function computeIdPhotoCropSpec(
  aspectRatioInput?: number | null
): IdPhotoCropSpec {
  const aspectRatio =
    typeof aspectRatioInput === "number" &&
    Number.isFinite(aspectRatioInput) &&
    aspectRatioInput > 0
      ? aspectRatioInput
      : 1;

  const maxBoxDim = 240;
  const cropBoxWidth =
    aspectRatio >= 1 ? maxBoxDim : Math.max(120, Math.round(maxBoxDim * aspectRatio));
  const cropBoxHeight =
    aspectRatio >= 1 ? Math.max(120, Math.round(maxBoxDim / aspectRatio)) : maxBoxDim;

  const maxExportDim = 720;
  const exportWidth =
    aspectRatio >= 1 ? maxExportDim : Math.max(240, Math.round(maxExportDim * aspectRatio));
  const exportHeight =
    aspectRatio >= 1 ? Math.max(240, Math.round(maxExportDim / aspectRatio)) : maxExportDim;

  return {
    aspectRatio,
    cropBoxWidth,
    cropBoxHeight,
    exportWidth,
    exportHeight,
  };
}
