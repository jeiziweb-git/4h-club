"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ExternalLink, GripVertical, LogOut, Menu, UserCircle, X } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { ADMIN_NAV_ITEMS } from "@/lib/admin-navigation";
import {
  clampPillLeft,
  loadSavedMenuSnap,
  resolveNearestSnapPosition,
  saveMenuSnap,
  type MobileMenuSnapPosition,
} from "@/lib/mobile-menu-position";
import { getRoleLabel } from "@/lib/roles";

interface MobileAdminMenuProps {
  pathname: string;
  adminName: string;
  adminRole: string;
  avatarUrl?: string | null;
  renderIcon: (iconKey: (typeof ADMIN_NAV_ITEMS)[number]["iconKey"]) => ReactNode;
  onLogout: () => void;
}

const DRAG_THRESHOLD_PX = 6;

export function MobileAdminMenu({
  pathname,
  adminName,
  adminRole,
  avatarUrl,
  renderIcon,
  onLogout,
}: MobileAdminMenuProps) {
  const [open, setOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const [snapPosition, setSnapPosition] = useState<MobileMenuSnapPosition>("center");
  const [animateSnap, setAnimateSnap] = useState(false);
  const [draggingLeft, setDraggingLeft] = useState<number | null>(null);

  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const triggerBtnRef = useRef<HTMLButtonElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startLeft: number;
    pillWidth: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  // Restore saved snap position after hydration so SSR and first client render match
  useEffect(() => {
    const saved = loadSavedMenuSnap();
    if (saved !== "center") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Post-hydration localStorage sync
      setSnapPosition(saved);
    }
  }, []);

  // Hide floating Menu pill when any modal dialog is active in the DOM
  useEffect(() => {
    const checkModal = () => {
      const activeDialog = document.querySelector('[role="dialog"][aria-modal="true"]');
      setModalOpen(Boolean(activeDialog));
    };
    checkModal();
    const observer = new MutationObserver(checkModal);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  // Hide floating Menu pill while a form input is focused on mobile (soft keyboard)
  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        setInputFocused(true);
      }
    };
    const onFocusOut = () => {
      window.setTimeout(() => {
        const tag = document.activeElement?.tagName;
        setInputFocused(tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT");
      }, 60);
    };
    window.addEventListener("focusin", onFocusIn);
    window.addEventListener("focusout", onFocusOut);
    return () => {
      window.removeEventListener("focusin", onFocusIn);
      window.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  // Lock background scroll, manage focus, and handle Escape when menu sheet is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerBtnRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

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

  const hidePill = open || modalOpen || inputFocused;

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const btn = triggerBtnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    btn.setPointerCapture(e.pointerId);
    suppressClickRef.current = false;
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startLeft: rect.left,
      pillWidth: rect.width,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) > DRAG_THRESHOLD_PX) {
      drag.moved = true;
      suppressClickRef.current = true;
    }
    if (drag.moved) {
      const nextLeft = clampPillLeft(
        drag.startLeft + dx,
        window.innerWidth,
        drag.pillWidth,
        16
      );
      setDraggingLeft(nextLeft);
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    if (triggerBtnRef.current?.hasPointerCapture(e.pointerId)) {
      triggerBtnRef.current.releasePointerCapture(e.pointerId);
    }
    if (drag.moved) {
      const finalLeft =
        draggingLeft ??
        clampPillLeft(
          drag.startLeft + (e.clientX - drag.startX),
          window.innerWidth,
          drag.pillWidth,
          16
        );
      const centerX = finalLeft + drag.pillWidth / 2;
      const snapped = resolveNearestSnapPosition(centerX, window.innerWidth);
      setAnimateSnap(true);
      setSnapPosition(snapped);
      saveMenuSnap(snapped);
      setDraggingLeft(null);
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);
    } else {
      setDraggingLeft(null);
    }
  };

  const snapTransition = animateSnap
    ? "left 220ms cubic-bezier(0.22, 1, 0.36, 1), transform 220ms cubic-bezier(0.22, 1, 0.36, 1)"
    : "none";

  const snapStyle: React.CSSProperties =
    draggingLeft !== null
      ? {
          left: `${draggingLeft}px`,
          transform: "none",
          transition: "none",
        }
      : snapPosition === "left"
        ? {
            left: "16px",
            transform: "translateX(0)",
            transition: snapTransition,
          }
        : snapPosition === "right"
          ? {
              left: "calc(100% - 16px)",
              transform: "translateX(-100%)",
              transition: snapTransition,
            }
          : {
              left: "50%",
              transform: "translateX(-50%)",
              transition: snapTransition,
            };

  return (
    <>
      {!hidePill && (
        <button
          ref={triggerBtnRef}
          type="button"
          style={snapStyle}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onClick={() => {
            if (suppressClickRef.current) return;
            setOpen(true);
          }}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label="Open admin navigation menu (drag horizontally to reposition)"
          className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 inline-flex h-11 touch-none select-none items-center gap-1.5 rounded-full bg-[#172E23] pr-4 pl-3 text-sm font-semibold text-[#F5F4EE] shadow-lg ring-1 ring-white/15 active:scale-95 lg:hidden"
        >
          <GripVertical className="h-3.5 w-3.5 text-[#DCEB97]/55" aria-hidden="true" />
          <Menu className="h-4 w-4 text-[#DCEB97]" aria-hidden="true" />
          <span>Menu</span>
        </button>
      )}

      {open && (
        <div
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
              onClick={() => {
                setOpen(false);
                triggerBtnRef.current?.focus();
              }}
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
                      onClick={() => setOpen(false)}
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
                onClick={() => setOpen(false)}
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
                  onClick={() => setOpen(false)}
                  aria-label="View Public Website"
                  className="inline-flex h-11 items-center gap-1 rounded-full border border-[#172E23]/15 bg-[#F5F4EE] px-3 text-xs font-semibold text-[#172E23]"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Public</span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onLogout();
                  }}
                  aria-label="Sign out"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-700"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
