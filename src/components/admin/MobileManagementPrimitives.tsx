"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Filter, MoreVertical, Plus, Search, X } from "lucide-react";

interface MobileSingleRowToolbarProps {
  searchValue: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  searchAriaLabel?: string;
  filterContent?: ReactNode;
  filterTitle?: string;
  hasActiveFilters?: boolean;
  onCreateClick?: () => void;
  createLabel?: string;
}

export function MobileSingleRowToolbar({
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search...",
  searchAriaLabel = "Search records",
  filterContent,
  filterTitle = "Filter Records",
  hasActiveFilters = false,
  onCreateClick,
  createLabel = "Create new",
}: MobileSingleRowToolbarProps) {
  const [filterOpen, setFilterOpen] = useState(false);

  useEffect(() => {
    if (!filterOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFilterOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filterOpen]);

  return (
    <>
      <div className="flex items-center gap-2 md:hidden">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#828D6C]"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label={searchAriaLabel}
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="h-10 w-full rounded-full border border-[#172E23]/15 bg-white pr-3.5 pl-9 text-sm text-[#172E23] placeholder:text-[#828D6C] focus:border-[#172E23] focus:outline-none"
          />
        </div>

        {filterContent && (
          <button
            type="button"
            onClick={() => setFilterOpen(true)}
            aria-label={filterTitle}
            title={filterTitle}
            className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors ${
              hasActiveFilters
                ? "border-[#172E23] bg-[#DCEB97]/50 text-[#172E23]"
                : "border-[#172E23]/15 bg-white text-[#172E23] hover:bg-[#F5F4EE]"
            }`}
          >
            <Filter className="h-4 w-4" aria-hidden="true" />
            {hasActiveFilters && (
              <span
                aria-hidden="true"
                className="absolute top-2 right-2 h-2 w-2 rounded-full bg-[#172E23]"
              />
            )}
          </button>
        )}

        {onCreateClick && (
          <button
            type="button"
            onClick={onCreateClick}
            aria-label={createLabel}
            title={createLabel}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#172E23] text-[#DCEB97] shadow-sm transition-colors hover:bg-[#172E23]/90"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {filterOpen && filterContent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={filterTitle}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#172E23]/50 backdrop-blur-[1px] md:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFilterOpen(false);
          }}
        >
          <div className="w-full rounded-t-3xl border-t border-[#172E23]/15 bg-[#F5F4EE] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-[#172E23]/12 pb-3">
              <h2 className="text-sm font-semibold text-[#172E23]">{filterTitle}</h2>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                aria-label="Close filters"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#172E23] hover:bg-[#172E23]/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-4 space-y-3">{filterContent}</div>
            <button
              type="button"
              onClick={() => setFilterOpen(false)}
              className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-full bg-[#172E23] text-sm font-semibold text-[#DCEB97]"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export interface MobileRowActionItem {
  label: string;
  onClick: () => void;
  tone?: "default" | "primary" | "danger";
  disabled?: boolean;
}

export function MobileRowActionMenu({
  recordTitle,
  items,
}: {
  recordTitle: string;
  items: MobileRowActionItem[];
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (items.length === 0) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Actions for ${recordTitle}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#172E23]/75 transition-colors hover:bg-[#F5F4EE] active:bg-[#172E23]/10"
      >
        <MoreVertical className="h-4 w-4" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Actions for ${recordTitle}`}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#172E23]/50 backdrop-blur-[1px] md:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="w-full rounded-t-3xl border-t border-[#172E23]/15 bg-[#F5F4EE] p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-[#172E23]/12 px-1 pb-3">
              <p className="truncate text-sm font-semibold text-[#172E23]">{recordTitle}</p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close actions menu"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#172E23] hover:bg-[#172E23]/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-3 space-y-1.5">
              {items.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  disabled={item.disabled}
                  onClick={() => {
                    setOpen(false);
                    item.onClick();
                  }}
                  className={`flex min-h-[46px] w-full items-center rounded-2xl px-4 py-2.5 text-left text-sm font-medium transition-colors disabled:opacity-45 ${
                    item.tone === "danger"
                      ? "bg-red-50 text-red-700 hover:bg-red-100"
                      : item.tone === "primary"
                        ? "bg-[#172E23] text-[#DCEB97] hover:bg-[#172E23]/90"
                        : "bg-white text-[#172E23] hover:bg-[#172E23]/5"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function MobileRecordRow({
  leading,
  checkbox,
  title,
  badge,
  meta,
  primaryAction,
  actions,
}: {
  leading?: ReactNode;
  checkbox?: ReactNode;
  title: ReactNode;
  badge?: ReactNode;
  meta?: ReactNode;
  primaryAction?: ReactNode;
  actions?: MobileRowActionItem[];
}) {
  return (
    <div className="flex min-h-[76px] items-center gap-2.5 px-3.5 py-2.5">
      {checkbox && <div className="shrink-0">{checkbox}</div>}
      {leading && <div className="shrink-0">{leading}</div>}
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1 truncate text-sm font-semibold text-[#172E23]">
            {title}
          </div>
          {badge && <div className="shrink-0">{badge}</div>}
        </div>
        {meta && (
          <div className="mt-0.5 truncate text-xs text-[#738269]">{meta}</div>
        )}
      </div>
      {(primaryAction || (actions && actions.length > 0)) && (
        <div className="flex shrink-0 items-center gap-1.5">
          {primaryAction}
          {actions && actions.length > 0 && (
            <MobileRowActionMenu
              recordTitle={typeof title === "string" ? title : "Record"}
              items={actions}
            />
          )}
        </div>
      )}
    </div>
  );
}
