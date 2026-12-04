import { and, asc, eq, notLike } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ChaptersExplorer } from "./ChaptersExplorer";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = buildPageMetadata({
  title: "Chapter Directory",
  description:
    "Explore the active barangay chapters of the 4-H Club Calapan City Federation in Calapan City, Oriental Mindoro.",
  path: "/chapters",
});

export default async function ChaptersPage() {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.chapters)
    .where(and(eq(schema.chapters.status, "active"), notLike(schema.chapters.slug, "demo-%")))
    .orderBy(asc(schema.chapters.province), asc(schema.chapters.name));

  return (
    <div className="bg-[#F6F5F0] text-[#17231D]">
      <div className="mx-auto max-w-[1440px] px-4 pt-10 pb-16 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-6 border-b border-[#17231D]/15 pb-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#163B2B]">
              4-H Club Calapan City Federation &middot; {rows.length} Active Chapters
            </p>
            <h1 className="display-lg mt-2 font-semibold text-[#17231D]">
              Chapter Directory
            </h1>
          </div>
          <div className="space-y-2 text-sm leading-relaxed text-[#17231D]/75 lg:col-span-6">
            <p>
              Official barangay chapters of the 4-H Club Calapan City Federation in Calapan
              City, Oriental Mindoro.
            </p>
            <p className="text-xs text-[#163B2B]">
              <strong>Establishing a 4-H Club:</strong> A minimum of 15 active members is
              needed to establish a 4-H Club in a community.
            </p>
          </div>
        </div>

        <div className="mt-8">
          <ChaptersExplorer chapters={rows} />
        </div>
      </div>
    </div>
  );
}
