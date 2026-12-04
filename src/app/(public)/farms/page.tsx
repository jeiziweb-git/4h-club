import { and, asc, eq, notLike } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { FarmsExplorer } from "./FarmsExplorer";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = buildPageMetadata({
  title: "Farm Directory & Map",
  description:
    "Explore 4-H Club Calapan City Federation affiliated farms, agricultural products, and services on our interactive directory and map.",
  path: "/farms",
});

export default async function FarmsPage() {
  const db = await getDb();
  const isProd = process.env.NODE_ENV === "production";
  const rows = await db
    .select()
    .from(schema.farms)
    .where(
      isProd
        ? and(eq(schema.farms.isPublished, true), notLike(schema.farms.slug, "demo-%"))
        : eq(schema.farms.isPublished, true)
    )
    .orderBy(asc(schema.farms.province), asc(schema.farms.name));

  return (
    <div className="bg-[#F6F5F0] text-[#17231D]">
      <div className="mx-auto max-w-[1440px] px-4 pt-8 pb-14 sm:px-6 lg:px-10">
        <div className="flex flex-col justify-between gap-4 border-b border-[#17231D]/15 pb-6 lg:flex-row lg:items-end">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#163B2B]">
              Informational Agricultural Directory
            </p>
            <h1 className="display-md mt-1.5 font-semibold text-[#17231D]">
              Farm Directory &amp; Interactive Map
            </h1>
          </div>
          <p className="max-w-lg text-xs leading-relaxed text-[#17231D]/70 lg:text-right">
            Map markers reflect approved regional or approximate locations only. Filter by
            province or agricultural product category below.
          </p>
        </div>

        <div className="mt-6">
          <FarmsExplorer farms={rows} />
        </div>
      </div>
    </div>
  );
}
