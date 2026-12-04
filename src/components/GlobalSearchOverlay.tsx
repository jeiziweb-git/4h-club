"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  ChevronRight,
  Clock,
  FileText,
  Info,
  Network,
  Search,
  Sprout,
  X,
} from "lucide-react";
import { BrandMark } from "./BrandMark";
import { HighlightedText } from "./HighlightedText";
import type { GlobalSearchResult, SearchResultType } from "@/lib/global-search";

const RECENT_KEY = "4h_calapan_recent_searches";

const TYPE_LABELS: Record<SearchResultType, string> = {
  chapter: "Chapter",
  event: "Event",
  news: "News",
  farm: "Farm",
  org_chart: "Org Chart",
  resource: "Resource",
  page: "Information",
};

function renderCategoryIcon(type: SearchResultType): ReactNode {
  const cls = "h-4 w-4";
  switch (type) {
    case "chapter":
      return <Building2 className={cls} aria-hidden="true" />;
    case "event":
      return <Calendar className={cls} aria-hidden="true" />;
    case "news":
      return <FileText className={cls} aria-hidden="true" />;
    case "farm":
      return <Sprout className={cls} aria-hidden="true" />;
    case "org_chart":
      return <Network className={cls} aria-hidden="true" />;
    case "resource":
      return <BookOpen className={cls} aria-hidden="true" />;
    case "page":
      return <Info className={cls} aria-hidden="true" />;
  }
}

export function GlobalSearchOverlay({
  open,
  onClose,
  shortOrgName = "4-H Calapan",
}: {
  open: boolean;
  onClose: () => void;
  shortOrgName?: string;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GlobalSearchResult[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Post-mount portal container initialization to prevent SSR hydration mismatch
    setPortalContainer(document.body);
  }, []);

  // Lock background scroll, restore recent searches, and manage focus while open
  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    const timer = window.setTimeout(() => {
      setActiveIndex(-1);
      setError("");
      try {
        const saved = localStorage.getItem(RECENT_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            setRecentSearches(parsed.slice(0, 5));
          }
        }
      } catch {
        // Ignore storage errors
      }
      inputRef.current?.focus({ preventScroll: true });
    }, 30);

    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      previousFocusRef.current?.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}&limit=8`,
          { signal: controller.signal }
        );
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Unable to search right now.");
          return;
        }
        setResults(data.items || []);
        setTotal(data.total || 0);
        setActiveIndex(-1);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setError("Network error while searching.");
        }
      } finally {
        setLoading(false);
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  function saveRecent(term: string) {
    const clean = term.trim();
    if (clean.length < 2) return;
    try {
      const next = [
        clean,
        ...recentSearches.filter((r) => r.toLowerCase() !== clean.toLowerCase()),
      ].slice(0, 5);
      setRecentSearches(next);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }

  function clearRecent() {
    setRecentSearches([]);
    try {
      localStorage.removeItem(RECENT_KEY);
    } catch {
      // Ignore
    }
  }

  function navigateToFullSearch(term: string) {
    const clean = term.trim();
    if (clean.length < 2) return;
    saveRecent(clean);
    onClose();
    router.push(`/search?q=${encodeURIComponent(clean)}`);
  }

  function navigateToResult(item: GlobalSearchResult) {
    saveRecent(query);
    onClose();
    router.push(item.href);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(-1, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex >= 0 && results[activeIndex]) {
        navigateToResult(results[activeIndex]);
      } else {
        navigateToFullSearch(query);
      }
    }
  }

  if (!open || !portalContainer) return null;

  return createPortal(
    <div
      id="mobile-fullscreen-search"
      role="dialog"
      aria-modal="true"
      aria-label="Global website search"
      className="no-print fixed inset-0 z-[70] flex h-[100dvh] w-full flex-col bg-[#F5F4EE] text-[#172E23] lg:z-[100] lg:h-auto lg:items-start lg:justify-center lg:bg-[#172E23]/55 lg:px-6 lg:pt-20 lg:backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full flex-col overflow-hidden bg-[#F5F4EE] lg:h-auto lg:max-w-2xl lg:rounded-3xl lg:border lg:border-[#172E23]/15 lg:shadow-2xl">
        {/* Mobile Full-Screen Sheet Header (matches Mobile Navigation Menu) */}
        <div className="shrink-0 border-b border-[#172E23]/12 bg-white/95 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-md lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/"
              onClick={onClose}
              className="flex min-w-0 items-center gap-2.5 text-[#172E23]"
            >
              <BrandMark className="h-8 w-8 shrink-0 rounded-full" />
              <span className="truncate text-sm font-semibold tracking-tight text-[#172E23]">
                {shortOrgName}
              </span>
            </Link>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close search"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#172E23]/15 bg-white text-[#172E23] transition-colors hover:bg-[#F5F4EE]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Search Input Bar (shared across mobile full-screen sheet and desktop modal) */}
        <div className="flex shrink-0 items-center gap-2 border-b border-[#172E23]/12 bg-white/90 px-4 py-2.5 lg:bg-white lg:p-4">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#828D6C]"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => {
                const nextVal = e.target.value;
                setQuery(nextVal);
                if (nextVal.trim().length < 2) {
                  setResults([]);
                  setTotal(0);
                  setLoading(false);
                }
              }}
              onKeyDown={handleKeyDown}
              placeholder="Search the 4-H website..."
              aria-label="Search 4-H Club Calapan City Federation"
              className="w-full rounded-full border border-[#172E23]/20 bg-[#F5F4EE]/70 py-2.5 pr-10 pl-11 text-sm text-[#172E23] placeholder:text-[#828D6C] focus:border-[#172E23] focus:bg-white focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-[#828D6C] hover:bg-[#F5F4EE] hover:text-[#172E23]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#172E23]/15 text-[#172E23] hover:bg-[#F5F4EE] lg:inline-flex"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Results / Suggestions Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] lg:max-h-[65vh] lg:flex-none lg:p-4">
          {error && (
            <div role="alert" className="rounded-2xl bg-red-50 p-4 text-xs text-red-800">
              {error}
            </div>
          )}

          {query.trim().length < 2 ? (
            <div className="space-y-4 py-1 lg:p-2">
              {recentSearches.length > 0 && (
                <div>
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#828D6C]">
                      Recent Searches
                    </p>
                    <button
                      type="button"
                      onClick={clearRecent}
                      className="text-[11px] text-[#828D6C] hover:text-[#172E23] hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setQuery(term)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#172E23]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#172E23] hover:bg-[#DCEB97]/40"
                      >
                        <Clock className="h-3 w-3 text-[#828D6C]" aria-hidden="true" />
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#828D6C]">
                  Suggested Searches
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {["Balite", "EduKabuhayan", "President", "Membership", "Calapan"].map(
                    (term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setQuery(term)}
                        className="rounded-full border border-[#172E23]/15 bg-white px-3.5 py-1.5 text-xs font-medium text-[#172E23] hover:bg-[#DCEB97]/40"
                      >
                        {term}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          ) : loading ? (
            <p className="py-8 text-center text-xs text-[#828D6C]" role="status">
              Searching across 4-H Club Calapan City Federation...
            </p>
          ) : results.length === 0 ? (
            <div className="rounded-2xl border border-[#172E23]/10 bg-white p-6 text-center lg:p-8">
              <p className="text-sm font-semibold text-[#172E23]">
                No matches found for &ldquo;{query}&rdquo;
              </p>
              <p className="mt-1 text-xs text-[#828D6C]">
                Try searching for a barangay chapter (e.g., Balite), a core program
                (EduKabuhayan), or a topic.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <ul role="listbox" aria-label="Search suggestions" className="space-y-1.5">
                {results.map((item, idx) => (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      onClick={() => {
                        saveRecent(query);
                        onClose();
                      }}
                      className={`block rounded-2xl border transition-colors ${
                        idx === activeIndex
                          ? "border-[#172E23] bg-[#DCEB97]/35"
                          : "border-[#172E23]/10 bg-white hover:border-[#172E23]/30"
                      }`}
                    >
                      {/* Mobile Compact Result Row */}
                      <div className="flex items-center gap-3 px-3.5 py-2.5 lg:hidden">
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F5F4EE] text-[#172E23]">
                          {renderCategoryIcon(item.type)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-[#172E23]">
                            <HighlightedText text={item.title} query={query} />
                          </p>
                          <p className="truncate text-xs text-[#202520]/70">
                            <span className="font-medium text-[#738269]">
                              {TYPE_LABELS[item.type]}
                            </span>
                            {item.snippet ? (
                              <>
                                {" · "}
                                <HighlightedText text={item.snippet} query={query} />
                              </>
                            ) : item.meta ? (
                              ` · ${item.meta}`
                            ) : null}
                          </p>
                        </div>
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-[#828D6C]"
                          aria-hidden="true"
                        />
                      </div>

                      {/* Desktop Result Card */}
                      <div className="hidden p-3.5 lg:block">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-[#F5F4EE] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#172E23]">
                            {TYPE_LABELS[item.type]}
                          </span>
                          {item.meta && (
                            <span className="truncate text-[11px] text-[#828D6C]">
                              {item.meta}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-sm font-semibold text-[#172E23]">
                          <HighlightedText text={item.title} query={query} />
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-xs text-[#202520]/75">
                          <HighlightedText text={item.snippet} query={query} />
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => navigateToFullSearch(query)}
                  className="flex w-full items-center justify-between rounded-full bg-[#172E23] px-5 py-3 text-xs font-semibold text-white transition-colors hover:bg-[#202520]"
                >
                  <span className="truncate">
                    View All {total} Result{total === 1 ? "" : "s"} for &ldquo;{query}&rdquo;
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#DCEB97]" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    portalContainer
  );
}
