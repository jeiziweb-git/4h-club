import { getDb, logDatabaseError } from "@/db";

export interface SiteSettingsMap {
  org_name: string;
  org_tagline: string;
  hero_headline: string;
  hero_subheadline: string;
  contact_email: string;
  contact_phone: string;
  office_address: string;
  leadership_name: string;
  leadership_role: string;
  leadership_message: string;
}

export const CALAPAN_DEFAULT_SETTINGS: SiteSettingsMap = {
  org_name: "4-H Club Calapan City Federation",
  org_tagline: "Head, Heart, Hands, and Health · Make the Best Better",
  hero_headline: "ANGAT KABATAAN, SAKALAPAN!",
  hero_subheadline:
    "Empowering out-of-school and in-school youth across Calapan City through community-based agricultural programs, livelihood projects, and learning by doing.",
  contact_email: "4hcityofcalapan@gmail.com",
  contact_phone: "0953-205-2319 / 0953-577-6201",
  office_address: "CASD Office, New City Hall, Guinobatan, Calapan City",
  leadership_name: "Gio Earl C. Laguerta",
  leadership_role: "4-H Calapan City Federation President (per official brochure)",
  leadership_message:
    "Be rooted in purpose & driven by passion. The seeds you plant today will become the stories that feed tomorrow. Be the generations that Grows with impact!",
};

export async function getSiteSettings(): Promise<SiteSettingsMap> {
  try {
    const db = await getDb();
    const rows = await db.query.websiteSettings.findMany();
    const map: Record<string, string> = { ...CALAPAN_DEFAULT_SETTINGS };
    for (const row of rows) {
      map[row.key] = row.value;
    }
    return map as unknown as SiteSettingsMap;
  } catch (err) {
    logDatabaseError("getSiteSettings", err);
    return CALAPAN_DEFAULT_SETTINGS;
  }
}
