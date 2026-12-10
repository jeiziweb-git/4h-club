"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, ChevronDown, Menu, Search, X } from "lucide-react";
import { BrandMark } from "./BrandMark";
import { GlobalSearchOverlay } from "./GlobalSearchOverlay";

const MOBILE_NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/events", label: "Events" },
  { href: "/news", label: "News" },
  { href: "/chapters", label: "Chapters" },
  { href: "/organization", label: "Organizational Chart" },
  { href: "/farms", label: "Farm Directory" },
  { href: "/resources", label: "Resources" },
  { href: "/members", label: "Member Directory" },
  { href: "/membership/digital-id", label: "Digital ID" },
  { href: "/contact", label: "Contact" },
] as const;

export function SiteHeader({ orgName = "4-H Club Calapan City Federation" }: { orgName?: string }) {
  const shortOrgName =
    orgName === "4-H Club Calapan City Federation" ? "4-H Calapan" : orgName;
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(null);
  const [openMenu, setOpenMenu] = useState<"explore" | "membership" | null>(null);
  const navRef = useRef<HTMLDivElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const wasMobileOpenRef = useRef(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Post-mount portal container initialization to prevent SSR hydration mismatch
    setPortalContainer(document.body);
  }, []);

  const focusDesktopSearchInput = useCallback(() => {
    const input = document.getElementById(
      "global-search-input",
    ) as HTMLInputElement | null;
    if (input) {
      input.focus();
      input.select();
    }
  }, []);

  const handleDesktopSearch = useCallback(() => {
    setOpenMenu(null);
    setMobileOpen(false);
    setSearchOpen(false);
    if (pathname === "/search") {
      focusDesktopSearchInput();
    } else {
      router.push("/search");
    }
  }, [focusDesktopSearchInput, pathname, router]);

  useEffect(() => {
    function isEditableTarget(target: EventTarget | null): boolean {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target.isContentEditable
      );
    }

    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        if (pathname?.startsWith("/admin") || isEditableTarget(e.target)) {
          return;
        }
        e.preventDefault();
        if (window.matchMedia("(min-width: 1024px)").matches) {
          handleDesktopSearch();
        } else {
          setOpenMenu(null);
          setMobileOpen(false);
          setSearchOpen((prev) => !prev);
        }
      } else if (e.key === "Escape") {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    }
    function handleClickOutside(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [handleDesktopSearch, pathname]);

  // Lock background scroll while full-screen mobile sheet is open and preserve scroll position
  useEffect(() => {
    if (!mobileOpen) {
      if (wasMobileOpenRef.current) {
        wasMobileOpenRef.current = false;
        menuButtonRef.current?.focus();
      }
      return;
    }

    wasMobileOpenRef.current = true;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 50);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [mobileOpen]);

  // Automatically close mobile sheet when switching to desktop viewport (>= 1024px)
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const handleChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setMobileOpen(false);
      }
    };
    mq.addEventListener("change", handleChange);
    return () => mq.removeEventListener("change", handleChange);
  }, []);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <div ref={navRef} className="no-print sticky top-3 z-50 mx-auto w-full max-w-[1440px] px-3 sm:px-6 lg:px-10">
      <header className="flex items-center justify-between gap-4 rounded-full border border-[#172E23]/12 bg-white/95 px-3 py-2 shadow-[0_8px_30px_rgba(23,46,35,0.08)] backdrop-blur-md sm:px-5">
        {/* Wordmark */}
        <Link
          href="/"
          onClick={() => setOpenMenu(null)}
          className="flex items-center gap-2.5 pl-1 text-[#172E23]"
        >
          <BrandMark className="h-8 w-8 shrink-0 rounded-full" />
          <span className="text-sm font-semibold tracking-tight text-[#172E23] sm:text-base xl:hidden">
            {shortOrgName}
          </span>
          <span className="hidden text-sm font-semibold tracking-tight text-[#172E23] xl:inline">
            {orgName}
          </span>
        </Link>

        {/* Desktop Pill Links */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
          <Link
            href="/"
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
              isActive("/")
                ? "bg-[#F5F4EE] text-[#172E23]"
                : "text-[#202520]/75 hover:text-[#172E23]"
            }`}
          >
            Home
          </Link>
          <Link
            href="/about"
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
              isActive("/about")
                ? "bg-[#F5F4EE] text-[#172E23]"
                : "text-[#202520]/75 hover:text-[#172E23]"
            }`}
          >
            About
          </Link>

          {/* Explore Dropdown */}
          <div className="relative">
            <button
              type="button"
              aria-expanded={openMenu === "explore"}
              onClick={() => setOpenMenu((m) => (m === "explore" ? null : "explore"))}
              className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                isActive("/chapters") || isActive("/farms")
                  ? "bg-[#F5F4EE] text-[#172E23]"
                  : "text-[#202520]/75 hover:text-[#172E23]"
              }`}
            >
              Explore
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  openMenu === "explore" ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>
            {openMenu === "explore" && (
              <div className="absolute top-full left-0 mt-3 w-52 rounded-2xl border border-[#172E23]/12 bg-white p-2 shadow-lg">
                <Link
                  href="/chapters"
                  onClick={() => setOpenMenu(null)}
                  className="block rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                >
                  Chapters
                  <span className="block text-[11px] font-normal text-[#202520]/60">
                    Local &amp; provincial groups
                  </span>
                </Link>
                <Link
                  href="/organization"
                  onClick={() => setOpenMenu(null)}
                  className="block rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                >
                  Organizational Chart
                  <span className="block text-[11px] font-normal text-[#202520]/60">
                    Federation &amp; chapter structure
                  </span>
                </Link>
                <Link
                  href="/farms"
                  onClick={() => setOpenMenu(null)}
                  className="block rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                >
                  Farm Directory
                  <span className="block text-[11px] font-normal text-[#202520]/60">
                    Interactive map &amp; produce
                  </span>
                </Link>
                <Link
                  href="/resources"
                  onClick={() => setOpenMenu(null)}
                  className="block rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                >
                  Resources
                  <span className="block text-[11px] font-normal text-[#202520]/60">
                    Agricultural links &amp; guides
                  </span>
                </Link>
              </div>
            )}
          </div>

          <Link
            href="/events"
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
              isActive("/events")
                ? "bg-[#F5F4EE] text-[#172E23]"
                : "text-[#202520]/75 hover:text-[#172E23]"
            }`}
          >
            Events
          </Link>
          <Link
            href="/news"
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
              isActive("/news")
                ? "bg-[#F5F4EE] text-[#172E23]"
                : "text-[#202520]/75 hover:text-[#172E23]"
            }`}
          >
            News
          </Link>

          {/* Membership Dropdown */}
          <div className="relative">
            <button
              type="button"
              aria-expanded={openMenu === "membership"}
              onClick={() => setOpenMenu((m) => (m === "membership" ? null : "membership"))}
              className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                isActive("/membership")
                  ? "bg-[#F5F4EE] text-[#172E23]"
                  : "text-[#202520]/75 hover:text-[#172E23]"
              }`}
            >
              Membership
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  openMenu === "membership" ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>
            {openMenu === "membership" && (
              <div className="absolute top-full left-0 mt-3 w-56 rounded-2xl border border-[#172E23]/12 bg-white p-2 shadow-lg">
                <Link
                  href="/membership/register"
                  onClick={() => setOpenMenu(null)}
                  className="block rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                >
                  Join 4-H
                  <span className="block text-[11px] font-normal text-[#202520]/60">
                    Accountless registration
                  </span>
                </Link>
                <Link
                  href="/membership/digital-id"
                  onClick={() => setOpenMenu(null)}
                  className="block rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                >
                  Digital ID
                  <span className="block text-[11px] font-normal text-[#202520]/60">
                    OTP credential lookup
                  </span>
                </Link>
                <Link
                  href="/members"
                  onClick={() => setOpenMenu(null)}
                  className="block rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                >
                  Member Directory
                  <span className="block text-[11px] font-normal text-[#202520]/60">
                    Publicly listed members
                  </span>
                </Link>
              </div>
            )}
          </div>
        </nav>

        {/* Right Search, CTA & Mobile Controls */}
        <div className="flex items-center gap-2">
          <Link
            href="/search"
            onClick={(e) => {
              setOpenMenu(null);
              setMobileOpen(false);
              if (pathname === "/search") {
                e.preventDefault();
                focusDesktopSearchInput();
              }
            }}
            aria-label="Search website (Ctrl+K)"
            className="hidden h-9 items-center gap-2 rounded-full border border-[#172E23]/15 bg-[#F5F4EE]/70 px-3 text-xs font-medium text-[#172E23] transition-colors hover:bg-[#F5F4EE] lg:inline-flex"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">Search</span>
            <kbd className="hidden rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#828D6C] xl:inline">
              Ctrl+K
            </kbd>
          </Link>

          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              setMobileOpen(false);
              setSearchOpen(true);
            }}
            aria-label="Open global search"
            className="inline-flex h-9 items-center gap-2 rounded-full border border-[#172E23]/15 bg-[#F5F4EE]/70 px-3 text-xs font-medium text-[#172E23] transition-colors hover:bg-[#F5F4EE] lg:hidden"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <Link
            href="/membership/register"
            onClick={() => setOpenMenu(null)}
            className="hidden items-center gap-1.5 rounded-full bg-[#172E23] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#202520] sm:inline-flex"
          >
            Join 4-H
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#DCEB97] text-[#172E23]">
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </Link>

          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setMobileOpen((prev) => !prev);
            }}
            aria-expanded={mobileOpen}
            aria-controls="mobile-fullscreen-nav"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#172E23]/15 text-[#172E23] lg:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Full-Screen Mobile Navigation Sheet */}
      {portalContainer &&
        createPortal(
          <div
            id="mobile-fullscreen-nav"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            aria-hidden={!mobileOpen}
            className={`no-print fixed inset-0 z-[70] flex h-[100dvh] w-full flex-col bg-[#F5F4EE] text-[#172E23] transition-all duration-200 ease-out lg:hidden ${
              mobileOpen
                ? "pointer-events-auto translate-y-0 opacity-100"
                : "pointer-events-none translate-y-3 opacity-0"
            }`}
          >
            {/* Fixed Top Header */}
            <div className="shrink-0 border-b border-[#172E23]/12 bg-white/95 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-md">
              <div className="flex items-center justify-between gap-3">
                <Link
                  href="/"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-w-0 items-center gap-2.5 text-[#172E23]"
                >
                  <BrandMark className="h-8 w-8 shrink-0 rounded-full" />
                  <span className="truncate text-sm font-semibold tracking-tight text-[#172E23]">
                    {shortOrgName}
                  </span>
                </Link>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      setSearchOpen(true);
                    }}
                    aria-label="Open global search"
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#172E23]/15 bg-[#F5F4EE] px-3 text-xs font-medium text-[#172E23] transition-colors hover:bg-[#DCEB97]/35"
                  >
                    <Search className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Search</span>
                  </button>

                  <button
                    ref={closeButtonRef}
                    type="button"
                    onClick={() => setMobileOpen(false)}
                    aria-label="Close navigation menu"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#172E23]/15 bg-white text-[#172E23] transition-colors hover:bg-[#F5F4EE]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* Scrollable Single-Column Navigation Links */}
            <nav
              aria-label="Mobile navigation"
              className="flex-1 overflow-y-auto overscroll-contain px-4 py-4"
            >
              <ul className="space-y-2">
                {MOBILE_NAV_LINKS.map((item) => {
                  const active = isActive(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        aria-current={active ? "page" : undefined}
                        tabIndex={mobileOpen ? 0 : -1}
                        className={`flex min-h-[48px] items-center justify-between rounded-2xl px-4 py-3 text-base font-medium transition-colors ${
                          active
                            ? "bg-[#172E23] text-white shadow-sm"
                            : "border border-[#172E23]/10 bg-white text-[#172E23] hover:bg-white/80"
                        }`}
                      >
                        <span>{item.label}</span>
                        <span
                          className={`h-2 w-2 rounded-full ${
                            active ? "bg-[#DCEB97]" : "bg-[#828D6C]/30"
                          }`}
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            {/* Bottom Membership CTA */}
            <div className="shrink-0 border-t border-[#172E23]/12 bg-white/90 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-md">
              <Link
                href="/membership/register"
                onClick={() => setMobileOpen(false)}
                tabIndex={mobileOpen ? 0 : -1}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#172E23] px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#202520]"
              >
                <span>Join 4-H — Become a Member</span>
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#DCEB97] text-[#172E23]">
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </Link>
            </div>
          </div>,
          portalContainer
        )}

      <GlobalSearchOverlay
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        shortOrgName={shortOrgName}
      />
    </div>
  );
}
