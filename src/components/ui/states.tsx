"use client";

import type { ReactNode } from "react";
import {
  AlertTriangle,
  Inbox,
  Loader2,
  Lock,
  RefreshCw,
} from "lucide-react";

export function Spinner({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <Loader2
      className={`animate-spin text-[#172E23] ${className}`}
      aria-hidden="true"
    />
  );
}

export function SectionLoading({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#172E23]/12 bg-white p-10 text-sm text-[#828D6C]">
      <Spinner className="h-6 w-6" />
      <span>{label}</span>
    </div>
  );
}

export function TableSkeleton({
  rows = 5,
  columns = 5,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-[#172E23]/12 bg-white">
      <div className="border-b border-[#172E23]/10 bg-[#F5F4EE] px-4 py-3">
        <div className="h-4 w-40 animate-pulse rounded-full bg-[#172E23]/10" />
      </div>
      <div className="divide-y divide-[#172E23]/10">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={rIdx} className="grid gap-4 px-4 py-3.5" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {Array.from({ length: columns }).map((__, cIdx) => (
              <div
                key={cIdx}
                className="h-4 animate-pulse rounded-full bg-[#172E23]/10"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#172E23]/12 bg-white p-6">
        <div className="flex items-center gap-4">
          <div className="h-20 w-20 animate-pulse rounded-full bg-[#172E23]/10" />
          <div className="flex-1 space-y-2.5">
            <div className="h-5 w-56 animate-pulse rounded-full bg-[#172E23]/10" />
            <div className="h-3.5 w-36 animate-pulse rounded-full bg-[#172E23]/10" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="h-48 animate-pulse rounded-2xl border border-[#172E23]/12 bg-white" />
        <div className="h-48 animate-pulse rounded-2xl border border-[#172E23]/12 bg-white" />
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[#172E23]/12 bg-white px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F5F4EE] text-[#828D6C]">
        {icon ?? <Inbox className="h-6 w-6" aria-hidden="true" />}
      </div>
      <h3 className="mt-4 text-base font-semibold text-[#172E23]">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-md text-sm text-[#828D6C]">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  kind = "error",
  title,
  message,
  onRetry,
}: {
  kind?: "unauthorized" | "unavailable" | "error";
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  const defaultTitle =
    kind === "unauthorized"
      ? "Access Restricted"
      : kind === "unavailable"
        ? "Service Temporarily Unavailable"
        : "Unable to Load Data";

  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-2xl border border-red-700/20 bg-white px-6 py-10 text-center"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-700">
        {kind === "unauthorized" ? (
          <Lock className="h-5 w-5" aria-hidden="true" />
        ) : (
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        )}
      </div>
      <h3 className="mt-4 text-base font-semibold text-[#172E23]">
        {title ?? defaultTitle}
      </h3>
      <p className="mt-1.5 max-w-md text-sm text-red-800/85">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex h-10 items-center gap-2 rounded-full border border-[#172E23]/20 bg-white px-5 text-sm font-medium text-[#172E23] hover:bg-[#F5F4EE]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Retry
        </button>
      )}
    </div>
  );
}
