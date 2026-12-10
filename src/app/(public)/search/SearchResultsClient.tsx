"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ExternalLink, Search, X } from "lucide-react";
import { HighlightedText } from "@/components/HighlightedText";
import { CustomSelect } from "@/components/ui/CustomSelect";
import type {
  GlobalSearchResponse,
  SearchResultType,
} from "@/lib/global-search";

const CATEGORY_OPTIONS: Array<{ value: SearchResultType | "all"; label: string }> = [
  { value: "all", label: "All Results" },
  { value: "chapter", label: "Chapters" },
  { value: "event", label: "Events" },
  { value: "news", label: "News" },
  { value: "farm", label: "Farms" },
  { value: "org_chart", label: "Organizational Charts" },
  { value: "resource", label: "Resources" },
  { value: "page", label: "Federation Info" },
];

const BADGE_LABEL: Record<SearchResultType, string> = {
  chapter: "Chapter",
  event: "Event",
  news: "News",
  farm: "Farm",
  org_chart: "Org Chart",
  resource: "Resource",
  page: "Information",
};

export function SearchResultsClient({
  initialQuery,
  initialType,
  initialData,
}: {
  initialQuery: string;
  initialType: SearchResultType | "all";
  initialData: GlobalSearchResponse;
}) {
  const router = useRouter();
  const [inputQuery, setInputQuery] = useState(initialQuery);
  const [activeType, setActiveType] = useState<SearchResultType | "all">(initialType);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const data = initialData;

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(min-width: 1024px)").matches &&
      !initialQuery
    ) {
      inputRef.current?.focus();
    }
  }, [initialQuery]);

  function pushSearch(nextQ: string, nextType: SearchResultType | "all") {
    const params = new URLSearchParams();
    if (nextQ.trim()) params.set("q", nextQ.trim());
    if (nextType !== "all") params.set("type", nextType);
    router.push(`/search?${params.toString()}`);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    pushSearch(inputQuery, activeType);
  }

  const totalAll = Object.values(data.countsByType).reduce((acc, n) => acc + n, 0);
  const visibleCategories = CATEGORY_OPTIONS.filter(
    (opt) => opt.value === "all" || data.countsByType[opt.value] > 0
  );

  return (
    <div className="space-y-8">
      {/* Search Bar & Filter */}
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-3 rounded-2xl border border-[#172E23]/12 bg-white p-4 sm:flex-row sm:items-center"
      >
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#828D6C]"
            aria-hidden="true"
          />
          <input
            id="global-search-input"
            ref={inputRef}
            type="search"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            placeholder="Search chapters, programs, events, news, farms, officers..."
            aria-label="Search query"
            className="h-11 w-full rounded-full border border-[#172E23]/20 bg-[#F5F4EE]/50 pr-10 pl-11 text-sm text-[#172E23] placeholder:text-[#828D6C] focus:border-[#172E23] focus:bg-white focus:outline-none"
          />
          {inputQuery && (
            <button
              type="button"
              onClick={() => setInputQuery("")}
              aria-label="Clear query"
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-[#828D6C] hover:text-[#172E23]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {visibleCategories.length > 1 && (
          <CustomSelect
            aria-label="Filter by content type"
            value={activeType}
            onValueChange={(val) => {
              const nextType = val as SearchResultType | "all";
              setActiveType(nextType);
              pushSearch(inputQuery, nextType);
            }}
            options={visibleCategories.map((opt) => ({
              value: opt.value,
              label:
                opt.value === "all"
                  ? `All (${totalAll})`
                  : `${opt.label} (${data.countsByType[opt.value]})`,
            }))}
            className="w-full sm:w-56"
          />
        )}

        <button
          type="submit"
          className="inline-flex h-11 items-center justify-center rounded-full bg-[#172E23] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#202520]"
        >
          Search
        </button>
      </form>

      {/* Category Pills */}
      {data.query.length >= 2 && visibleCategories.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {visibleCategories.map((opt) => {
            const count =
              opt.value === "all" ? totalAll : data.countsByType[opt.value];
            const selected = activeType === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setActiveType(opt.value);
                  pushSearch(inputQuery, opt.value);
                }}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                  selected
                    ? "bg-[#172E23] text-white"
                    : "border border-[#172E23]/15 bg-white text-[#172E23] hover:bg-[#DCEB97]/40"
                }`}
              >
                {opt.label} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* Results List */}
      {data.query.length < 2 ? (
        <div className="rounded-2xl border border-[#172E23]/12 bg-white p-10 text-center">
          <p className="text-base font-semibold text-[#172E23]">
            Enter at least 2 characters to search
          </p>
          <p className="mt-1.5 text-sm text-[#202520]/70">
            Search across Calapan chapters, core programs, published events, news
            articles, farms, organizational charts, and resources.
          </p>
        </div>
      ) : data.items.length === 0 ? (
        <div className="rounded-2xl border border-[#172E23]/12 bg-white p-10 text-center">
          <p className="text-base font-semibold text-[#172E23]">
            No public results found for &ldquo;{data.query}&rdquo;
          </p>
          <p className="mt-1.5 text-sm text-[#202520]/70">
            Try a different keyword or select &ldquo;All Results&rdquo; to broaden your
            search.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-xs font-medium text-[#828D6C]" role="status">
            Showing {data.items.length} of {data.total} result
            {data.total === 1 ? "" : "s"} for &ldquo;{data.query}&rdquo;
          </p>

          <div className="divide-y divide-[#172E23]/12 overflow-hidden rounded-2xl border border-[#172E23]/12 bg-white">
            {data.items.map((item) => (
              <article
                key={item.id}
                className="flex flex-col justify-between gap-4 p-5 transition-colors hover:bg-[#F5F4EE]/45 sm:flex-row sm:items-center sm:p-6"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#DCEB97] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#172E23]">
                      {BADGE_LABEL[item.type]}
                    </span>
                    {item.relatedChapter && item.type !== "chapter" && (
                      <span className="rounded-full bg-[#F5F4EE] px-2.5 py-0.5 text-[10px] font-medium text-[#172E23]">
                        {item.relatedChapter}
                      </span>
                    )}
                    {item.meta && (
                      <span className="text-xs text-[#828D6C]">{item.meta}</span>
                    )}
                  </div>

                  <h2 className="text-lg font-semibold text-[#172E23]">
                    <Link href={item.href} className="hover:underline">
                      <HighlightedText text={item.title} query={data.query} />
                    </Link>
                  </h2>

                  <p className="text-sm leading-relaxed text-[#202520]/80">
                    <HighlightedText text={item.snippet} query={data.query} />
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {item.externalUrl && (
                    <a
                      href={item.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/20 px-4 py-2 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                    >
                      Visit Source
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#172E23] px-4 py-2 text-xs font-semibold text-white hover:bg-[#202520]"
                  >
                    Open
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#DCEB97]" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
