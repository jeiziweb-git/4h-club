import type { Metadata } from "next";
import { PolicyPageLayout } from "@/components/PolicyPageLayout";
import { CURRENT_TERMS_VERSION, POLICY_EFFECTIVE_DATE } from "@/lib/membership-consent";
import { getPrivacySections } from "@/lib/policy-content";
import { getSiteSettings } from "@/lib/settings";

export const metadata: Metadata = {
  title: "Privacy Policy | 4-H Club Calapan City Federation",
  description:
    "Privacy Policy explaining how the 4-H Club Calapan City Federation collects, processes, protects, and manages personal information.",
};

export default async function PrivacyPolicyPage() {
  const settings = await getSiteSettings();
  const sections = getPrivacySections(settings);

  return (
    <PolicyPageLayout
      badge="Data Privacy"
      title="Privacy Policy"
      subtitle={`How the ${settings.org_name} collects, uses, protects, and respects the personal information of applicants, youth members, and visitors.`}
      version={CURRENT_TERMS_VERSION}
      effectiveDate={POLICY_EFFECTIVE_DATE}
      icon="privacy"
      sections={sections}
      crossLink={{ href: "/terms", label: "Read Terms of Use" }}
    />
  );
}
