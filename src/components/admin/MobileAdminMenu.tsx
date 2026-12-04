"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { ExternalLink, LogOut, UserCircle, X } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { ADMIN_NAV_ITEMS } from "@/lib/admin-navigation";
import { getRoleLabel } from "@/lib/roles";

interface MobileAdminMenuProps {
  open: boolean;
  onClose: () => void;
  pathname: string;
  adminName: string;
  adminRole: string;
  avatarUrl?: string | null;
  renderIcon: (iconKey: (typeof ADMIN_NAV_ITEMS)[number]["iconKey"]) => ReactNode;
  onLogout: () => void;
}

export function MobileAdminMenu({
  open,
  onClose,
  pathname,
  adminName,
  adminRole,
  avatarUrl,
  renderIcon,
  onLogout,
}: MobileAdminMenuProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Lock background scroll, manage focus, and handle Escape when menu sheet is open
  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const visibleItems = ADMIN_NAV_ITEMS.filter(
    (item) => !item.isVisible || item.isVisible(adminRole)
  );

  const initials =
    adminName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "AD";

  return (
    <div
      id="mobile-admin-fullscreen-nav"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Portal navigation menu"
      className="fixed inset-0 z-50 flex flex-col bg-[#F5F4EE] pt-[env(safe-area-inset-top)] pb-[calc(1rem+env(safe-area-inset-bottom))] lg:hidden"
    >
      {/* Sheet Header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#172E23]/12 px-4">
        <div className="flex items-center gap-2.5">
          <BrandMark className="h-7 w-7 rounded-full" />
          <div>
            <p className="text-sm font-semibold text-[#172E23]">4-H Calapan Admin</p>
            <p className="text-[11px] text-[#738269]">{getRoleLabel(adminRole)}</p>
          </div>
        </div>
        <button
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#172E23] transition-colors hover:bg-[#172E23]/10"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Navigation Items */}
      <nav
        aria-label="Mobile Admin Portal navigation"
        className="flex-1 overflow-y-auto px-4 py-4"
      >
        <ul className="space-y-1.5">
          {visibleItems.map((item) => {
            const isActive = item.match(pathname);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onClose}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex min-h-[48px] items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#172E23] text-white shadow-sm"
                      : "bg-white text-[#172E23] hover:bg-[#172E23]/5"
                  }`}
                >
                  <span className={isActive ? "text-[#DCEB97]" : "text-[#738269]"}>
                    {renderIcon(item.iconKey)}
                  </span>
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Bottom Admin Info & Actions */}
      <div className="shrink-0 border-t border-[#172E23]/12 bg-white/80 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/admin/profile"
            onClick={onClose}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-1"
          >
            <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-[#172E23]/20 bg-[#172E23] text-[#DCEB97]">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt={adminName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-xs font-semibold">
                  {initials}
                </span>
              )}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-[#172E23]">
                {adminName}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-[#738269]">
                <UserCircle className="h-3.5 w-3.5" aria-hidden="true" />
                My Profile
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-1.5">
            <Link
              href="/"
              onClick={onClose}
              aria-label="View Public Website"
              className="inline-flex h-11 items-center gap-1 rounded-full border border-[#172E23]/15 bg-[#F5F4EE] px-3 text-xs font-semibold text-[#172E23]"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Public</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              aria-label="Sign Out"
              className="inline-flex h-11 items-center gap-1 rounded-full border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
