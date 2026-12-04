"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronLeft, Menu, X } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { resolveAdminMobileRoute } from "@/lib/admin-navigation";

interface MobileAdminHeaderProps {
  pathname: string;
  adminName: string;
  avatarUrl?: string | null;
  menuOpen: boolean;
  onMenuToggle: () => void;
}

export function MobileAdminHeader({
  pathname,
  adminName,
  avatarUrl,
  menuOpen,
  onMenuToggle,
}: MobileAdminHeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const routeMeta = resolveAdminMobileRoute(pathname);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 4);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const initials =
    adminName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "AD";

  return (
    <header
      className={`sticky top-0 z-30 bg-[#F5F4EE]/95 pt-[env(safe-area-inset-top)] backdrop-blur-sm transition-colors lg:hidden ${
        scrolled
          ? "border-b border-[#172E23]/12"
          : "border-b border-transparent"
      }`}
    >
      <div className="flex h-14 items-center justify-between gap-2 px-3 sm:px-6">
        {routeMeta.isOverview ? (
          <Link
            href="/admin"
            className="flex min-w-0 items-center gap-2.5 pl-1"
          >
            <BrandMark className="h-7 w-7 shrink-0 rounded-full" />
            <span className="truncate text-base font-semibold tracking-tight text-[#172E23]">
              {routeMeta.title}
            </span>
          </Link>
        ) : (
          <div className="flex min-w-0 items-center gap-0.5">
            <Link
              href={routeMeta.parentHref ?? "/admin"}
              aria-label="Back to parent page"
              className="-ml-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#172E23] transition-colors active:bg-[#172E23]/10"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </Link>
            <span className="truncate text-base font-semibold tracking-tight text-[#172E23]">
              {routeMeta.title}
            </span>
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            href="/admin/profile"
            aria-label="My Profile"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-opacity active:opacity-80"
          >
            <span className="h-8 w-8 overflow-hidden rounded-full border border-[#172E23]/20 bg-[#172E23] text-[#DCEB97]">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt={adminName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-[11px] font-semibold">
                  {initials}
                </span>
              )}
            </span>
          </Link>

          <button
            type="button"
            onClick={onMenuToggle}
            aria-expanded={menuOpen}
            aria-controls="mobile-admin-fullscreen-nav"
            aria-label={menuOpen ? "Close admin navigation menu" : "Open admin navigation menu"}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#172E23]/15 bg-white text-[#172E23] transition-colors hover:bg-[#F5F4EE] active:bg-[#172E23]/10"
          >
            {menuOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
