"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { SITE_MEDIA } from "@/lib/media";
import { UI } from "@/lib/ui";

interface PublicArticle {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  authorName: string;
  imageUrl: string | null;
  isFeatured: boolean;
  publishedAt: string;
}

export function NewsExplorer({ articles }: { articles: PublicArticle[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((a) => {
      if (category !== "all" && a.category !== category) return false;
      if (q && !a.title.toLowerCase().includes(q) && !a.excerpt.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [articles, query, category]);

  const featured = filtered.find((a) => a.isFeatured) || filtered[0];
  const rest = featured ? filtered.filter((a) => a.id !== featured.id) : [];

  function handleCategoryChange(cat: string) {
    setCategory(cat);
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }

  return (
    <div className="space-y-10">
      <div className="flex flex-col justify-between gap-4 border-b border-[#172E23]/15 pb-5 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-2">
          {["all", "story", "announcement", "field_note", "initiative"].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => handleCategoryChange(cat)}
              className={`capitalize ${category === cat ? UI.chipActive : UI.chipInactive}`}
            >
              {cat.replace("_", " ")}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#828D6C]"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search articles"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search news..."
            className={UI.searchInput}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-sm border border-[#18382B]/15 bg-white p-10 text-center">
          <p className="text-base font-medium text-[#18382B]">No published articles found.</p>
          <p className="mt-1 text-sm text-[#738269]">
            Published stories and announcements will appear here once released by editors.
          </p>
        </div>
      ) : (
        <>
          {featured && (
            <article className="grid grid-cols-1 gap-8 border-b border-[#18382B]/15 bg-white p-6 sm:p-8 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#BD9455]">
                  Featured &middot; {featured.category.replace("_", " ")}
                </span>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#18382B] sm:text-3xl">
                  <Link href={`/news/${featured.slug}`} className="hover:underline">
                    {featured.title}
                  </Link>
                </h2>
                <p className="mt-4 font-serif text-lg leading-relaxed text-[#202923]/85">
                  {featured.excerpt}
                </p>
                <p className="mt-5 text-xs text-[#738269]">
                  By {featured.authorName} &middot;{" "}
                  {new Date(featured.publishedAt).toLocaleDateString("en-US", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  })}
                </p>
              </div>
              <div className="lg:col-span-5">
                <img
                  src={featured.imageUrl || SITE_MEDIA.communityHarvest.src}
                  alt={featured.title}
                  className="aspect-[16/10] w-full rounded-sm border border-[#18382B]/15 object-cover"
                />
              </div>
            </article>
          )}

          {rest.length > 0 && (
            <div className="divide-y divide-[#18382B]/15 border-t border-b border-[#18382B]/15 bg-white px-6">
              {rest.map((article) => (
                <article key={article.id} className="py-6">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#BD9455]">
                    {article.category.replace("_", " ")}
                  </span>
                  <h3 className="mt-1 text-xl font-semibold text-[#18382B]">
                    <Link href={`/news/${article.slug}`} className="hover:underline">
                      {article.title}
                    </Link>
                  </h3>
                  <p className="mt-2 max-w-3xl text-sm text-[#202923]/80">{article.excerpt}</p>
                  <p className="mt-3 text-xs text-[#738269]">
                    By {article.authorName} &middot;{" "}
                    {new Date(article.publishedAt).toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </p>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
