export const CURRENT_TERMS_VERSION = "2026-v1";
export const POLICY_EFFECTIVE_DATE = "December 2026";

export const PUBLIC_DIRECTORY_CONSENT_TEXT =
  "I voluntarily agree to have my name, chapter, and approved 4-H affiliations displayed in the Public Member Directory.";

export type DirectoryConsentSource = "registration" | "digital_id" | "admin_recorded";

export function formatConsentSourceLabel(source?: string | null): string {
  switch (source) {
    case "registration":
      return "Public Registration";
    case "digital_id":
      return "Digital ID (Email OTP)";
    case "admin_recorded":
      return "Admin Recorded";
    default:
      return "—";
  }
}

export const MEMBERSHIP_TERMS_SECTIONS = [
  {
    title: "1. Eligibility & Participation Rules",
    body: "Membership in the 4-H Club Calapan City Federation is open and voluntary for single Filipino youth aged 12 to 30 years old. Applicants must accomplish the official registration form, attend the scheduled orientation program, and actively participate in community-based agricultural projects, meetings, and federation events.",
  },
  {
    title: "2. Membership Responsibilities",
    body: "Members are expected to uphold the 4-H motto ('Make the Best Better') and slogan ('Learning by Doing'), provide accurate personal information, respect fellow members and officers, and follow chapter and federation guidelines.",
  },
  {
    title: "3. How Membership Information Is Processed",
    body: "Submitted registration details (including personal, address, emergency contact, and optional ID photo) are processed solely for membership administration, duplicate screening, chapter coordination, official ID issuance, and Digital Membership ID verification via registered-email OTP.",
  },
  {
    title: "4. Membership Review & Approval",
    body: "Submitting an application does not automatically grant approved membership or an official Membership ID. Applications undergo administrative review and orientation verification. Official 4-H Membership IDs are issued only upon approval.",
  },
  {
    title: "5. Privacy & Member Rights",
    body: "In accordance with applicable Philippine Data Privacy principles, private contact details, birthdates, residential addresses, emergency contacts, and private ID photos are never published in the public Member Directory. Public Directory listing is strictly optional for adult members (18+) and may be granted or withdrawn at any time via Digital ID email OTP verification. Minors under 18 remain unlisted.",
  },
  {
    title: "6. Organization Contact Information",
    body: "For questions, data correction requests, or privacy concerns, contact the 4-H Club Calapan City Federation Secretariat at Calapan City, Oriental Mindoro, or through the official Contact page (/contact).",
  },
] as const;
