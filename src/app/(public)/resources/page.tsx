import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ResourcesExplorer } from "./ResourcesExplorer";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = buildPageMetadata({
  title: "Agricultural Resources & Useful Links",
  description:
    "Explore helpful websites, agricultural information, training opportunities, and educational resources from partner organizations.",
  path: "/resources",
});

export default async function ResourcesPage() {
  const db = await getDb();
  const rows = await db
    .select({
      id: schema.externalLinks.id,
      title: schema.externalLinks.title,
      url: schema.externalLinks.url,
      category: schema.externalLinks.category,
      description: schema.externalLinks.description,
    })
    .from(schema.externalLinks)
    .where(eq(schema.externalLinks.isActive, true))
    .orderBy(asc(schema.externalLinks.sortOrder), asc(schema.externalLinks.title));

  return (
    <div className="bg-[#F5F4EE] text-[#202520]">
      <div className="mx-auto max-w-[1440px] px-4 pt-10 pb-16 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-6 border-b border-[#172E23]/15 pb-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#828D6C]">
              External Directory &middot; {rows.length}{" "}
              {rows.length === 1 ? "Resource" : "Resources"}
            </p>
            <h1 className="display-lg mt-2 font-semibold text-[#172E23]">
              Agricultural Resources &amp; Useful Links
            </h1>
          </div>
          <p className="text-sm leading-relaxed text-[#202520]/80 lg:col-span-5">
            Explore helpful websites, agricultural information, training opportunities, and
            educational resources from external organizations.
          </p>
        </div>

        <div className="mt-8">
          <ResourcesExplorer resources={rows} />
        </div>
      </div>
    </div>
  );
}
