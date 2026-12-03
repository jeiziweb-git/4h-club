"use client";

import type { ReactNode } from "react";

export interface TabOption<T extends string = string> {
  id: T;
  label: string;
  icon?: ReactNode;
  badge?: number | string;
}

export function Tabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  ariaLabel = "Sections",
  className = "",
}: {
  tabs: ReadonlyArray<TabOption<T>>;
  activeTab: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <nav aria-label={ariaLabel} className={`flex flex-wrap gap-2 ${className}`}>
      {tabs.map((item) => {
        const active = item.id === activeTab;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-5 text-sm font-medium transition-colors ${
              active
                ? "bg-[#172E23] text-white"
                : "border border-[#172E23]/20 bg-white text-[#172E23] hover:bg-[#F5F4EE]"
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  active ? "bg-white/20 text-white" : "bg-[#F5F4EE] text-[#172E23]"
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
