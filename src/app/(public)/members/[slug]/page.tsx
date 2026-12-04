import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Award,
  Building2,
  ShieldCheck,
  Sprout,
} from "lucide-react";
import { getPublicMemberProfileBySlug } from "@/lib/public-member-directory";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = buildPageMetadata({
  title: "Public Member Profile",
  description:
    "Limited public organizational profile for a consenting adult 4-H Club Calapan City Federation member.",
  path: "/members",
  noIndex: true,
});

export default async function PublicMemberProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const profile = await getPublicMemberProfileBySlug(slug);

  if (!profile) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
      <Link
        href="/members"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#828D6C] hover:text-[#172E23]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Member Directory
      </Link>

      <article className="mt-6 rounded-3xl border border-[#172E23]/15 bg-white p-6 shadow-sm sm:p-10">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#172E23]/15 bg-[#DCEB97]/45 px-3.5 py-1 text-xs font-semibold text-[#172E23]">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Verified 4-H Member
        </div>

        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-[#172E23]">
          {profile.fullName}
        </h1>

        <dl className="mt-8 space-y-6 border-t border-[#172E23]/10 pt-6 text-sm">
          <div className="flex items-start gap-3">
            <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-[#828D6C]" aria-hidden="true" />
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-[#828D6C]">
                Current Chapter
              </dt>
              <dd className="mt-1 font-medium text-[#172E23]">
                {profile.chapter ? (
                  <Link
                    href={`/chapters/${encodeURIComponent(profile.chapter.slug)}`}
                    className="underline decoration-[#172E23]/30 underline-offset-4 hover:decoration-[#172E23]"
                  >
                    {profile.chapter.name}
                  </Link>
                ) : (
                  "4-H Club Calapan City Federation"
                )}
              </dd>
            </div>
          </div>

          {profile.officerPosition && (
            <div className="flex items-start gap-3">
              <Award className="mt-0.5 h-5 w-5 shrink-0 text-[#828D6C]" aria-hidden="true" />
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-[#828D6C]">
                  Published Organizational Position
                </dt>
                <dd className="mt-1 font-medium text-[#172E23]">
                  <Link href="/organization" className="hover:underline">
                    {profile.officerPosition.title}
                  </Link>
                  {profile.officerPosition.termLabel && (
                    <span className="ml-2 text-xs text-[#828D6C]">
                      ({profile.officerPosition.termLabel})
                    </span>
                  )}
                </dd>
              </div>
            </div>
          )}

          {profile.farms.length > 0 && (
            <div className="flex items-start gap-3">
              <Sprout className="mt-0.5 h-5 w-5 shrink-0 text-[#828D6C]" aria-hidden="true" />
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-[#828D6C]">
                  Approved Public Farm Affiliations
                </dt>
                <dd className="mt-2 space-y-2">
                  {profile.farms.map((farm) => (
                    <div
                      key={farm.slug}
                      className="rounded-xl border border-[#172E23]/10 bg-[#F5F4EE]/60 px-4 py-2.5"
                    >
                      <Link
                        href={`/farms/${encodeURIComponent(farm.slug)}`}
                        className="font-semibold text-[#172E23] hover:underline"
                      >
                        {farm.name}
                      </Link>
                      <p className="text-xs text-[#828D6C]">
                        Role: <span className="capitalize">{farm.relationshipType.replace("_", " ")}</span> &middot;{" "}
                        {farm.publicLocationLabel}
                      </p>
                    </div>
                  ))}
                </dd>
              </div>
            </div>
          )}
        </dl>

        <p className="mt-8 rounded-2xl bg-[#F5F4EE] p-4 text-xs leading-relaxed text-[#828D6C]">
          This public profile displays only explicitly consented organizational affiliations.
          Private contact details, addresses, and Membership ID numbers are never shown
          publicly.
        </p>
      </article>
    </div>
  );
}
