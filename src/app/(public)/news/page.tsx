import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { NewsExplorer } from "./NewsExplorer";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = buildPageMetadata({
  title: "News and Activities",
  description:
    "Stories, announcements, and field dispatches from 4-H Club Calapan City Federation youth agricultural chapters.",
  path: "/news",
});

export default async function NewsPage() {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.articles)
    .where(eq(schema.articles.isPublished, true))
    .orderBy(desc(schema.articles.publishedAt), desc(schema.articles.createdAt));

  const serialized = rows.map((a) => ({
    id: a.id,
    slug: a.slug,
    title: a.title,
    excerpt: a.excerpt,
    category: a.category,
    authorName: a.authorName,
    imageUrl: a.imageUrl,
    isFeatured: a.isFeatured,
    publishedAt: (a.publishedAt ?? a.createdAt).toISOString(),
  }));

  return (
    <div className="bg-[#F6F5F0] text-[#17231D]">
      <div className="mx-auto max-w-[1440px] px-4 pt-10 pb-16 sm:px-6 lg:px-10">
        {/* Publication Masthead */}
        <div className="border-t-2 border-b border-[#17231D] py-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#163B2B]">
            <span>The 4-H Dispatch</span>
            <span>Stories &middot; Field Notes &middot; Initiatives</span>
          </div>
          <h1 className="display-lg mt-3 font-semibold text-[#17231D]">
            News and Field Activities
          </h1>
        </div>

        <div className="mt-8">
          <NewsExplorer articles={serialized} />
        </div>
      </div>
    </div>
  );
}
