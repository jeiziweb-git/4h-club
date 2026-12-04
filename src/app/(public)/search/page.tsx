import { runGlobalSearch, type SearchResultType } from "@/lib/global-search";
import { SearchResultsClient } from "./SearchResultsClient";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = buildPageMetadata({
  title: "Search",
  description:
    "Search across 4-H Club Calapan City Federation chapters, programs, events, news, farms, organizational charts, and resources.",
  path: "/search",
  noIndex: true,
});

const VALID_TYPES = new Set<string>([
  "all",
  "chapter",
  "event",
  "news",
  "farm",
  "org_chart",
  "resource",
  "page",
]);

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string }>;
}) {
  const sp = await searchParams;
  const query = (sp.q || "").trim().slice(0, 120);
  const rawType = sp.type || "all";
  const type = (VALID_TYPES.has(rawType) ? rawType : "all") as SearchResultType | "all";

  const initialData = await runGlobalSearch({
    query,
    type,
    limit: 30,
    offset: 0,
  });

  return (
    <div className="bg-[#F6F5F0] text-[#17231D]">
      <div className="mx-auto max-w-[1180px] px-4 pt-10 pb-16 sm:px-6 lg:px-10">
        <div className="border-b border-[#17231D]/15 pb-7">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#163B2B]">
            4-H Club Calapan City Federation
          </p>
          <h1 className="display-lg mt-2 font-semibold text-[#17231D]">
            Global Search
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#17231D]/75">
            Find chapters, core programs, published events, news articles, farms,
            published organizational charts, and federation resources.
          </p>
        </div>

        <div className="mt-8">
          <SearchResultsClient
            key={`${query}:${type}`}
            initialQuery={query}
            initialType={type}
            initialData={initialData}
          />
        </div>
      </div>
    </div>
  );
}
