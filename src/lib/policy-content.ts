import type { PolicySection } from "@/components/PolicyPageLayout";
import { CURRENT_TERMS_VERSION, POLICY_EFFECTIVE_DATE } from "@/lib/membership-consent";

export interface PolicySettingsInput {
  org_name: string;
  office_address: string;
  contact_email: string;
  contact_phone: string;
}

export function getTermsSections(settings: PolicySettingsInput): PolicySection[] {
  return [
    {
      id: "introduction",
      title: "1. Introduction and Organization Information",
      paragraphs: [
        `These Terms of Use govern your access to and use of the official website and online services of the ${settings.org_name}, located at ${settings.office_address}.`,
        "Our mission is to empower in-school and out-of-school youth across Calapan City through community-based agricultural programs, leadership development, and experiential learning ('Learning by Doing').",
      ],
    },
    {
      id: "acceptance",
      title: "2. Acceptance of Website Terms",
      paragraphs: [
        "By browsing this website, submitting a membership application, accessing a Digital Membership ID, or contacting the Federation through online forms, you agree to comply with these Terms of Use and acknowledge our Privacy Policy.",
        "If you do not agree with these terms, please refrain from submitting personal information or using restricted portal features.",
      ],
    },
    {
      id: "services",
      title: "3. Website Services and Proper Usage",
      paragraphs: [
        "This website provides public information on 4-H programs, chapters, events, news, farm directories, and resources, as well as online membership registration, Digital Membership ID access via email OTP, and membership verification.",
        "You agree to use these services solely for lawful, legitimate 4-H Club purposes.",
      ],
    },
    {
      id: "eligibility",
      title: "4. Membership Eligibility and Application Guidelines",
      paragraphs: [
        "Membership in the 4-H Club Calapan City Federation is open and voluntary for single Filipino youth aged 12 to 30 years old.",
      ],
      bullets: [
        "Applicants aged 12 to 17 (minors) must provide parent or legal guardian contact details and confirm parental/guardian consent before submitting an application.",
        "Applications are submitted without creating a user password or account.",
        "Establishing a new community 4-H Club requires a minimum of 15 active members, while individual applications are accepted at any time.",
      ],
    },
    {
      id: "review-approval",
      title: "5. Membership Review and Approval",
      paragraphs: [
        "Submitting a membership registration form does NOT automatically make an applicant an approved member or grant an official 4-H Membership ID.",
        "All applications undergo administrative review, duplicate screening, and orientation program verification. Official 4-H Membership ID numbers are issued only after administrative approval.",
      ],
    },
    {
      id: "responsibilities",
      title: "6. Member Responsibilities",
      paragraphs: ["Approved members and applicants are expected to:"],
      bullets: [
        "Uphold the 4-H motto ('Make the Best Better') and slogan ('Learning by Doing').",
        "Attend the required orientation program and participate in chapter and federation activities.",
        "Keep registration and contact information accurate so chapter coordination and Digital ID OTP verification remain reliable.",
      ],
    },
    {
      id: "digital-id",
      title: "7. Digital Membership ID Usage",
      paragraphs: [
        "Approved members may access their Digital Membership ID using one-time password (OTP) verification sent to their registered email address.",
        "Digital Membership IDs are personal credentials intended to verify active membership in 4-H activities and must not be altered, forged, or shared for unauthorized use.",
      ],
    },
    {
      id: "verification",
      title: "8. Membership Verification",
      paragraphs: [
        "The website provides a public QR and Membership ID number verification lookup that confirms only whether a Membership ID is currently active/approved, pending, revoked, or archived, without exposing private personal details.",
      ],
    },
    {
      id: "public-directory",
      title: "9. Public Member Directory Usage",
      paragraphs: [
        "The Public Member Directory is strictly opt-in for approved adult members (aged 18 and above) who have explicitly granted consent. Minors under 18 are never listed publicly.",
        "Visitors may use the Public Member Directory solely to verify publicly listed members and their chapter or separately authorized affiliations. Scraping, harvesting, or commercial misuse of directory records is prohibited.",
      ],
    },
    {
      id: "accuracy",
      title: "10. Accuracy of Submitted Information",
      paragraphs: [
        "Applicants and members are responsible for ensuring that all information, photos, and supporting details submitted through this website are truthful, accurate, and belong to them.",
        "Submitting false identities, fabricated guardian consent, or misleading records may result in application rejection or revocation of membership credentials.",
      ],
    },
    {
      id: "prohibited",
      title: "11. Prohibited Activities and Misuse",
      paragraphs: ["Users must not:"],
      bullets: [
        "Attempt unauthorized access to administrative portals, APIs, private storage, or other members' records.",
        "Submit automated spam, malicious files, or repeated duplicate applications.",
        "Impersonate another person, 4-H officer, or Federation administrator.",
      ],
    },
    {
      id: "ip",
      title: "12. Website Content and Intellectual Property",
      paragraphs: [
        "4-H Club branding, official graphics, ID templates, and Federation publications displayed on this site belong to the 4-H Club Calapan City Federation or their respective contributors and may not be reproduced for commercial or misleading purposes without authorization.",
      ],
    },
    {
      id: "third-party",
      title: "13. Third-Party Links and Services",
      paragraphs: [
        "This website may link to external resources or use third-party geographic and mapping services (such as PSGC location data, OpenStreetMap, and satellite imagery providers). The Federation is not responsible for the availability or independent policies of external websites.",
      ],
    },
    {
      id: "availability",
      title: "14. Service Availability",
      paragraphs: [
        "We strive to keep the website, OTP verification, and Digital Membership ID services available, but access may be temporarily interrupted for maintenance, updates, or circumstances beyond our control.",
      ],
    },
    {
      id: "changes",
      title: "15. Changes to These Terms",
      paragraphs: [
        "The Federation may update these Terms of Use from time to time. Each update carries a version identifier and effective date. Historical acceptance records are preserved as originally recorded.",
      ],
    },
    {
      id: "contact",
      title: "16. Contact Information",
      paragraphs: [
        `For questions regarding these Terms of Use, please contact the ${settings.org_name} at ${settings.office_address}, by email at ${settings.contact_email}, or by phone at ${settings.contact_phone}.`,
      ],
    },
  ];
}

export function getPrivacySections(settings: PolicySettingsInput): PolicySection[] {
  return [
    {
      id: "responsible-org",
      title: "1. Organization Responsible for Personal Information",
      paragraphs: [
        `The ${settings.org_name}, with office at ${settings.office_address}, is responsible for the personal information collected and processed through this website.`,
        "This Privacy Policy is structured in alignment with the principles of the Philippine Data Privacy Act of 2012 (Republic Act No. 10173). This policy explains our current practices transparently and does not constitute a legal compliance guarantee.",
      ],
    },
    {
      id: "information-collected",
      title: "2. Types of Information Collected",
      paragraphs: [
        "When you apply for membership or interact with our services, we collect only the information needed for 4-H membership administration:",
      ],
      bullets: [
        "Identity and demographic details: full name (first, middle, last), birth date, and optional sex assigned at birth.",
        "Contact and location details: email address, contact number, province, city/municipality, and barangay.",
        "Membership details: preferred 4-H chapter, primary agricultural/youth interest area, and orientation/approval records.",
        "Emergency and guardian information: emergency contact details, and parent/legal guardian name, contact, and consent confirmation for minor applicants (aged 12–17).",
        "Optional ID photo: portrait image uploaded during registration or via Digital Membership ID OTP verification.",
        "Consent metadata: terms version accepted, acceptance timestamp, and optional Public Member Directory consent/withdrawal timestamps and source.",
      ],
    },
    {
      id: "purpose-basis",
      title: "3. Purpose and Basis of Processing",
      paragraphs: [
        "Personal information is processed based on your explicit consent and acknowledgment during registration, as well as the Federation's legitimate organizational administration of youth membership programs, ID issuance, and event/chapter coordination.",
      ],
    },
    {
      id: "registration-admin",
      title: "4. Membership Registration and Administration",
      paragraphs: [
        "Registration details are used to review eligibility (ages 12–30), screen for duplicate applications, assign chapters, track orientation completion, and issue official 4-H Membership ID numbers upon administrative approval.",
      ],
    },
    {
      id: "member-profile",
      title: "5. Member Profile Information",
      paragraphs: [
        "Approved member records are maintained in the Federation's internal Member Profile system so authorized administrators can manage chapter assignments, officer roles, farm affiliations, and printable Membership IDs.",
      ],
    },
    {
      id: "id-photos",
      title: "6. Member and ID Photo Processing",
      paragraphs: [
        "Uploaded ID photos are compressed/optimized and stored in private storage buckets. Pending photos are reviewed by authorized administrators before appearing on official Digital or printable Membership IDs.",
        "Member ID photos are NOT automatically published to the Public Member Directory or public website.",
      ],
    },
    {
      id: "digital-id-otp",
      title: "7. Digital Membership ID and Email Verification",
      paragraphs: [
        "Our system is accountless for members. To view your Digital Membership ID, upload/update your ID photo, or manage your Public Directory visibility, we send a time-limited one-time password (OTP) to your registered email address.",
      ],
    },
    {
      id: "public-directory",
      title: "8. Public Member Directory and Optional Consent",
      paragraphs: [
        "Listing in the Public Member Directory is strictly optional and available only to approved adult members (aged 18 and above) who explicitly opt in.",
        "When listed, only your full name, verified chapter, published officer position (if any), and separately authorized farm affiliations are shown. Contact numbers, email addresses, birth dates, residential addresses, emergency contacts, private ID photos, and Membership ID numbers are never shown in the Public Member Directory.",
        "Members under 18 remain unlisted at all times. Members who registered as minors must provide fresh adult consent after turning 18 before appearing in the public directory.",
      ],
    },
    {
      id: "affiliations-farms",
      title: "9. Organizational Affiliations and Farm Information",
      paragraphs: [
        "Officer positions and farm affiliations appear publicly only when the relevant chart or farm is published and separate public consent/verification flags are enabled.",
      ],
    },
    {
      id: "storage-protection",
      title: "10. Storage and Data Protection Measures",
      paragraphs: [
        "Application and member records are stored in a Supabase PostgreSQL database, and private member ID photos are stored in private Supabase Storage. Administrative actions are protected by role-based access control and recorded in internal audit logs.",
      ],
    },
    {
      id: "third-party-providers",
      title: "11. Authorized Access and Third-Party Service Providers",
      paragraphs: [
        "Access to internal member records is restricted to authorized Federation administrators (Super Admin, Admin, and Staff according to role permissions). We do not sell or rent member data.",
        "Technical infrastructure and public lookup integrations used by this application include Supabase (database and private file storage), PSGC API (psgc.gitlab.io) for Philippine geographic address lookups, and OpenStreetMap / Photon / Esri World Imagery for farm map features.",
      ],
    },
    {
      id: "retention",
      title: "12. Data Retention and Deletion Procedures",
      paragraphs: [
        "Active and archived membership records are retained for Federation administration and credential verification history. [Review Required: Official retention schedule and deletion/anonymization timeframes to be formally adopted by the Federation Board.]",
      ],
    },
    {
      id: "cookies",
      title: "13. Cookies and Authentication Sessions",
      paragraphs: [
        "We use essential HTTP-only session cookies solely to maintain authenticated Digital Membership ID OTP sessions and Admin Portal sessions. No third-party advertising cookies are used.",
      ],
    },
    {
      id: "member-rights",
      title: "14. Rights of Members and Applicants",
      paragraphs: [
        "Subject to applicable law, applicants and members have the right to be informed about data processing, request access to their personal information, request correction of inaccurate records, and withdraw optional consent.",
      ],
    },
    {
      id: "withdraw-consent",
      title: "15. Withdrawal of Optional Consent",
      paragraphs: [
        "You may withdraw your optional Public Member Directory consent at any time via the Digital Membership ID page using email OTP verification, or by contacting the Federation Office. Withdrawal immediately removes your profile from public directory search results.",
      ],
    },
    {
      id: "privacy-contact",
      title: "16. Privacy Concerns and Contact Information",
      paragraphs: [
        `For privacy inquiries, correction requests, or consent concerns, please contact the ${settings.org_name} at ${settings.office_address}, email ${settings.contact_email}, or call ${settings.contact_phone}.`,
        "[Review Required: Designated Data Protection / Privacy Point Person name and direct designation to be confirmed by the Federation.]",
      ],
    },
    {
      id: "updates",
      title: "17. Policy Updates and Effective Date",
      paragraphs: [
        `This Privacy Policy is effective as of ${POLICY_EFFECTIVE_DATE} (Version ${CURRENT_TERMS_VERSION}). When material updates occur, a new policy version will be published while preserving historical acceptance timestamps.`,
      ],
    },
  ];
}
