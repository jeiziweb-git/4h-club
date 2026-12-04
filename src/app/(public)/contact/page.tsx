import { getSiteSettings } from "@/lib/settings";
import { buildPageMetadata } from "@/lib/seo";
import { ContactFormClient } from "./ContactFormClient";

export const dynamic = "force-dynamic";

export const metadata = buildPageMetadata({
  title: "Contact & Inquiries",
  description:
    "Contact the 4-H Club Calapan City Federation office at New City Hall, Guinobatan, Calapan City, Oriental Mindoro for membership, chapter, and partnership inquiries.",
  path: "/contact",
});

export default async function ContactPage() {
  const settings = await getSiteSettings();
  return <ContactFormClient settings={settings} />;
}
