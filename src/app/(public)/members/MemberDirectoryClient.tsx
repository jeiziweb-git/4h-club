"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  Award,
  Building2,
  Search,
  ShieldCheck,
  Sprout,
  Users,
} from "lucide-react";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/states";
import { UI } from "@/lib/ui";
import type { PublicDirectoryMemberProfile } from "@/lib/public-member-directory";

interface DirectorySearchResponse {
  items: PublicDirectoryMemberProfile[];
  total: number;
  page: number;
  pageSize: number;
  queryRequired?: boolean;
  error?: string;
}

export function MemberDirectoryClient() {
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<DirectorySearchResponse | null>(null);

  async function runSearch(nextQuery: string, nextPage = 1) {
    const cleaned = nextQuery.trim();
    if (cleaned.length < 2) {
      setError("Enter at least 2 characters of a member's name to search.");
      return;
    }

    setLoading(true);
    setError("");
    setSubmittedQuery(cleaned);
    setPage(nextPage);

    try {
      const res = await fetch(
        `/api/members/directory?q=${encodeURIComponent(cleaned)}&page=${nextPage}`
      );
      const json = (await res.json()) as DirectorySearchResponse;
      if (!res.ok) {
        setError(json.error || "Unable to search the Member Directory right now.");
        setData(null);
        return;
      }
      setData(json);
    } catch {
      setError("Network error while searching the Member Directory.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void runSearch(query, 1);
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-8">
      {/* Search Bar */}
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-3 rounded-2xl border border-[#172E23]/15 bg-white p-5 shadow-sm sm:flex-row sm:items-center"
      >
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#828D6C]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by member name (at least 2 characters)..."
            aria-label="Search public member directory by name"
            className={UI.searchInput}
          />
        </div>
        <button type="submit" disabled={loading} className={UI.btnPrimary}>
          {loading ? "Searching..." : "Search Directory"}
        </button>
      </form>

      {/* Initial Guidance */}
      {!submittedQuery && !loading && !error && (
        <EmptyState
          icon={<Users className="h-6 w-6" aria-hidden="true" />}
          title="Search Publicly Listed Members"
          description="Enter a member's name above to search. Only adult, approved 4-H members who have explicitly opted in to public directory listing will appear."
        />
      )}

      {loading && <TableSkeleton rows={4} columns={3} />}

      {!loading && error && (
        <ErrorState
          message={error}
          onRetry={submittedQuery ? () => void runSearch(submittedQuery, page) : undefined}
        />
      )}

      {!loading && !error && data && data.items.length === 0 && (
        <EmptyState
          icon={<Users className="h-6 w-6" aria-hidden="true" />}
          title="No publicly listed matching member found."
          description="Some verified members choose to keep their profiles private or are minors. Use the Digital Membership ID page for private credential verification."
          action={
            <Link href="/membership/digital-id" className={UI.btnSecondary}>
              Verify Private Digital ID
            </Link>
          }
        />
      )}

      {!loading && !error && data && data.items.length > 0 && (
        <div className="space-y-6">
          <p className="text-xs font-medium text-[#828D6C]">
            Showing {data.items.length} of {data.total} publicly listed member(s) for &ldquo;
            {submittedQuery}&rdquo;
          </p>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {data.items.map((member) => (
              <article
                key={member.slug}
                className="flex flex-col justify-between rounded-2xl border border-[#172E23]/15 bg-white p-6 shadow-sm transition-shadow hover:shadow-md"
              >
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#172E23]/15 bg-[#DCEB97]/45 px-3 py-1 text-[11px] font-semibold text-[#172E23]">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Verified 4-H Member
                  </div>

                  <h2 className="mt-3 text-lg font-semibold text-[#172E23]">
                    {member.fullName}
                  </h2>

                  <div className="mt-4 space-y-2 text-xs text-[#202520]/80">
                    <div className="flex items-center gap-2">
                      <Building2
                        className="h-4 w-4 shrink-0 text-[#828D6C]"
                        aria-hidden="true"
                      />
                      <span>
                        {member.chapter
                          ? member.chapter.name
                          : "4-H Club Calapan City Federation"}
                      </span>
                    </div>

                    {member.officerPosition && (
                      <div className="flex items-center gap-2">
                        <Award
                          className="h-4 w-4 shrink-0 text-[#828D6C]"
                          aria-hidden="true"
                        />
                        <span>
                          {member.officerPosition.title}
                          {member.officerPosition.termLabel
                            ? ` (${member.officerPosition.termLabel})`
                            : ""}
                        </span>
                      </div>
                    )}

                    {member.farms.length > 0 && (
                      <div className="flex items-center gap-2">
                        <Sprout
                          className="h-4 w-4 shrink-0 text-[#828D6C]"
                          aria-hidden="true"
                        />
                        <span>
                          {member.farms.map((f) => f.name).join(", ")}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-6 border-t border-[#172E23]/10 pt-4">
                  <Link
                    href={`/members/${encodeURIComponent(member.slug)}`}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#172E23] hover:underline"
                  >
                    View Public Profile
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-[#172E23]/10 pt-4 text-sm">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => void runSearch(submittedQuery, page - 1)}
                className={UI.btnSecondary}
              >
                Previous
              </button>
              <span className="text-xs text-[#828D6C]">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => void runSearch(submittedQuery, page + 1)}
                className={UI.btnSecondary}
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
