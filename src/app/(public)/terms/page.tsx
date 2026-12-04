import { PolicyPageLayout } from "@/components/PolicyPageLayout";
import { CURRENT_TERMS_VERSION, POLICY_EFFECTIVE_DATE } from "@/lib/membership-consent";
import { getTermsSections } from "@/lib/policy-content";
import { getSiteSettings } from "@/lib/settings";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Terms of Use",
  description:
    "Terms of Use governing website access, membership applications, Digital Membership IDs, and Public Member Directory usage.",
  path: "/terms",
});

export default async function TermsOfUsePage() {
  const settings = await getSiteSettings();
  const sections = getTermsSections(settings);

  return (
    <PolicyPageLayout
      badge="Official Policy"
      title="Terms of Use"
      subtitle={`Clear rules and guidelines for using the ${settings.org_name} website, membership registration, Digital Membership ID, and Public Member Directory.`}
      version={CURRENT_TERMS_VERSION}
      effectiveDate={POLICY_EFFECTIVE_DATE}
      icon="terms"
      sections={sections}
      crossLink={{ href: "/privacy", label: "Read Privacy Policy" }}
    />
  );
}
