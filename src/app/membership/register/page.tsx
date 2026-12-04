import Link from "next/link";
import { and, asc, eq, notLike } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { getDb, schema } from "@/db";
import { resolvePhotoSlotAspectRatio } from "@/lib/id-template";
import { getActiveIdTemplate } from "@/lib/id-template-server";
import { getSiteSettings } from "@/lib/settings";
import { MembershipRegisterForm } from "./MembershipRegisterForm";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = buildPageMetadata({
  title: "Membership Registration",
  description:
    "Apply for membership in the 4-H Club Calapan City Federation without creating an account.",
  path: "/membership/register",
  noIndex: true,
});

export default async function MembershipRegisterPage() {
  const [db, settings, activeTemplate] = await Promise.all([
    getDb(),
    getSiteSettings(),
    getActiveIdTemplate(),
  ]);
  const chapters = await db
    .select({
      id: schema.chapters.id,
      name: schema.chapters.name,
      province: schema.chapters.province,
      municipality: schema.chapters.municipality,
    })
    .from(schema.chapters)
    .where(and(eq(schema.chapters.status, "active"), notLike(schema.chapters.slug, "demo-%")))
    .orderBy(asc(schema.chapters.province), asc(schema.chapters.name));

  const policySettings = {
    org_name: settings.org_name,
    office_address: settings.office_address,
    contact_email: settings.contact_email,
    contact_phone: settings.contact_phone,
  };
  const photoAspectRatio = resolvePhotoSlotAspectRatio(activeTemplate?.config ?? null);

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F4EE] text-[#17231D] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* Minimal Standalone Onboarding Header */}
      <header className="sticky top-0 z-30 border-b border-[#172E23]/10 bg-[#F5F4EE]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <BrandMark className="h-8 w-8 shrink-0 rounded-full border border-[#172E23]/15" />
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-semibold text-[#172E23]">4-H Calapan</p>
              <p className="truncate text-[11px] text-[#738269]">Membership</p>
            </div>
          </Link>

          <Link
            href="/"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#172E23]/15 bg-white px-3 text-xs font-medium text-[#172E23] transition-colors hover:bg-[#DCEB97]/40"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Exit Registration</span>
          </Link>
        </div>
      </header>

      {/* Centered Distraction-Free Onboarding Container */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-5 sm:px-6 sm:py-8">
        <MembershipRegisterForm
          chapters={chapters}
          policySettings={policySettings}
          photoAspectRatio={photoAspectRatio}
        />
      </main>
    </div>
  );
}
