"use client";

import { useState, type ReactNode } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Info,
  XCircle,
} from "lucide-react";

export type StatusBadgeKey =
  | "pending"
  | "approved"
  | "rejected"
  | "declined"
  | "active"
  | "inactive"
  | "archived"
  | "revoked"
  | "draft"
  | "published"
  | "provisional"
  | "completed"
  | "failed";

const BADGE_STYLES: Record<StatusBadgeKey, string> = {
  pending: "border-amber-700/20 bg-amber-50 text-amber-800",
  approved: "border-[#172E23]/20 bg-[#DCEB97]/50 text-[#172E23]",
  active: "border-[#172E23]/20 bg-[#DCEB97]/50 text-[#172E23]",
  published: "border-[#172E23]/20 bg-[#172E23] text-white",
  completed: "border-[#172E23]/20 bg-[#DCEB97]/50 text-[#172E23]",
  provisional: "border-amber-700/20 bg-amber-50 text-amber-800",
  draft: "border-[#172E23]/15 bg-[#F5F4EE] text-[#828D6C]",
  inactive: "border-[#172E23]/15 bg-[#F5F4EE] text-[#828D6C]",
  archived: "border-[#172E23]/15 bg-[#F5F4EE] text-[#828D6C]",
  rejected: "border-red-700/25 bg-red-50 text-red-800",
  declined: "border-red-700/25 bg-red-50 text-red-800",
  revoked: "border-red-700/25 bg-red-50 text-red-800",
  failed: "border-red-700/25 bg-red-50 text-red-800",
};

export function StatusBadge({
  status,
  label,
  className = "",
}: {
  status: string;
  label?: string;
  className?: string;
}) {
  const normalized = status.trim().toLowerCase() as StatusBadgeKey;
  const style =
    BADGE_STYLES[normalized] ?? "border-[#172E23]/15 bg-[#F5F4EE] text-[#172E23]";
  const text = label ?? status.replace(/_/g, " ");

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${style} ${className}`}
    >
      {text}
    </span>
  );
}

export function InlineAlert({
  variant = "info",
  title,
  children,
  className = "",
}: {
  variant?: "success" | "error" | "warning" | "info";
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  const styles = {
    success: "border-[#172E23]/20 bg-[#DCEB97]/35 text-[#172E23]",
    error: "border-red-700/30 bg-red-50 text-red-800",
    warning: "border-amber-700/30 bg-amber-50 text-amber-950",
    info: "border-[#172E23]/15 bg-[#F5F4EE] text-[#172E23]",
  }[variant];

  const Icon = {
    success: CheckCircle2,
    error: XCircle,
    warning: AlertTriangle,
    info: Info,
  }[variant];

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-2xl border p-4 text-sm ${styles} ${className}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        <div className={title ? "mt-0.5 text-xs leading-relaxed" : "text-sm"}>
          {children}
        </div>
      </div>
    </div>
  );
}

export function CopyButton({
  value,
  label = "Copy",
  className = "",
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`inline-flex items-center gap-1.5 rounded-full border border-[#172E23]/20 bg-white px-3 py-1 text-xs font-medium text-[#172E23] transition-colors hover:bg-[#F5F4EE] ${className}`}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-[#172E23]" aria-hidden="true" />
          Copied
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5 text-[#828D6C]" aria-hidden="true" />
          {label}
        </>
      )}
    </button>
  );
}

export function ProgressBar({
  value,
  max = 100,
  label,
  className = "",
}: {
  value: number;
  max?: number;
  label?: string;
  className?: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round((value / Math.max(1, max)) * 100)));
  return (
    <div className={className}>
      {label && (
        <div className="mb-1 flex justify-between text-xs text-[#828D6C]">
          <span>{label}</span>
          <span>{pct}%</span>
        </div>
      )}
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#172E23]/10">
        <div
          className="h-full rounded-full bg-[#172E23] transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
