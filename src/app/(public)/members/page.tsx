import { MemberDirectoryClient } from "./MemberDirectoryClient";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Member Directory",
  description:
    "Search for publicly listed, verified adult 4-H Club Calapan City Federation members and their approved organizational affiliations.",
  path: "/members",
});

export default function PublicMemberDirectoryPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#828D6C]">
          4-H Membership
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#172E23] sm:text-4xl">
          4-H Member Directory
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#202520]/80 sm:text-base">
          Search for verified adult 4-H members who have opted in to public listing.
          Private contact details, birthdates, and minor records are never listed here.
        </p>
      </div>

      <div className="mt-8">
        <MemberDirectoryClient />
      </div>
    </div>
  );
}
