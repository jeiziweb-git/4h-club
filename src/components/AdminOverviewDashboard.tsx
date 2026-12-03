"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sprout,
  Users,
  XCircle,
} from "lucide-react";

export type OverviewTargetTab =
  | "overview"
  | "members"
  | "events"
  | "articles"
  | "chapters"
  | "farms"
  | "resources"
  | "settings";

export interface OverviewData {
  metrics: {
    totalMembers: number;
    pendingMembers: number;
    approvedMembers: number;
    declinedMembers: number;
    revokedMembers: number;
    archivedMembers: number;
    flaggedApplications: number;
    unresolvedFlagsCount: number;
    unverifiedCount: number;
    publishedEvents: number;
    publishedArticles: number;
    activeChapters: number;
    publishedFarms: number;
  };
  registrationTrend: Array<{
    date: string;
    count: number;
  }>;
  attentionItems: Array<{
    id: number;
    fullName: string;
    location: string;
    approvalStatus: string;
    verificationStatus: string;
    hasPendingFlag: boolean;
    flagSeverity: string | null;
    createdAt: string;
  }>;
  upcomingEvents: Array<{
    id: number;
    title: string;
    slug: string;
    eventDate: string;
    location: string;
    province: string;
    category: string;
    isPublished: boolean;
  }>;
  recentContent: Array<{
    id: string;
    module: "articles" | "events" | "chapters" | "farms";
    typeLabel: string;
    title: string;
    subtitle: string;
    statusLabel: string;
    updatedAt: string;
  }>;
  recentAudit: Array<{
    id: number;
    actorType: string;
    actorId: string | null;
    actorName?: string;
    action: string;
    entityType: string;
    createdAt: string;
  }>;
}

interface AdminOverviewDashboardProps {
  overview: OverviewData | null;
  loading: boolean;
  onRefresh: () => void;
  onNavigateTab: (tab: OverviewTargetTab, options?: { memberFilter?: string }) => void;
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  "admin.login": "Administrator signed in",
  "admin.logout": "Administrator signed out",
  "member.registered": "Public application submitted",
  "member.created": "Member record created",
  "member.approved": "Membership application approved",
  "member.declined": "Membership application rejected",
  "member.revoked": "Membership revoked",
  "member.archived": "Member record archived",
  "member.restored": "Member record restored",
  "member.flag_resolved": "Duplicate flag resolved",
  "event.created": "Event created",
  "event.updated": "Event updated",
  "event.deleted": "Event deleted",
  "article.created": "Article created",
  "article.updated": "Article updated",
  "article.deleted": "Article deleted",
  "chapter.created": "Chapter created",
  "chapter.updated": "Chapter updated",
  "chapter.deleted": "Chapter deleted",
  "farm.created": "Farm listing created",
  "farm.updated": "Farm listing updated",
  "farm.deleted": "Farm listing deleted",
  "resource.created": "External resource added",
  "resource.updated": "External resource updated",
  "resource.deleted": "External resource deleted",
  "settings.updated": "Website settings updated",
};

function formatAuditAction(action: string): string {
  if (AUDIT_ACTION_LABELS[action]) return AUDIT_ACTION_LABELS[action];
  return action
    .replace(/[._]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatShortDate(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function AdminOverviewDashboard({
  overview,
  loading,
  onRefresh,
  onNavigateTab,
}: AdminOverviewDashboardProps) {
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null);

  const todayLabel = new Date().toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  if (!overview) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="hidden text-2xl font-semibold text-[#172E23] lg:block">Operations Overview</h1>
            <p className="mt-1 text-sm text-[#202520]/70">
              Monitor memberships, organizational activities, and platform operations.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="h-56 animate-pulse rounded-2xl bg-[#172E23]/15 lg:col-span-7" />
          <div className="h-56 animate-pulse rounded-2xl bg-white lg:col-span-5" />
        </div>
      </div>
    );
  }

  const { metrics, registrationTrend, attentionItems, upcomingEvents, recentContent, recentAudit } =
    overview;

  const attentionCount =
    metrics.pendingMembers + metrics.unresolvedFlagsCount;

  // Membership status breakdown
  const statusRows = [
    {
      key: "approved",
      label: "Approved",
      count: metrics.approvedMembers,
      barClass: "bg-[#172E23]",
      badgeClass: "bg-[#DCEB97]/55 text-[#172E23]",
      icon: <CheckCircle2 className="h-3.5 w-3.5 text-[#172E23]" aria-hidden="true" />,
    },
    {
      key: "pending",
      label: "Pending",
      count: metrics.pendingMembers,
      barClass: "bg-[#DCEB97]",
      badgeClass: "bg-amber-50 text-amber-800 border border-amber-200",
      icon: <Clock className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />,
    },
    {
      key: "flagged",
      label: "Flagged",
      count: metrics.flaggedApplications,
      barClass: "bg-amber-500",
      badgeClass: "bg-amber-100 text-amber-900",
      icon: <AlertTriangle className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />,
    },
    {
      key: "declined",
      label: "Rejected",
      count: metrics.declinedMembers,
      barClass: "bg-[#828D6C]",
      badgeClass: "bg-[#F5F4EE] text-[#202520]/75",
      icon: <XCircle className="h-3.5 w-3.5 text-[#828D6C]" aria-hidden="true" />,
    },
    {
      key: "revoked",
      label: "Revoked",
      count: metrics.revokedMembers,
      barClass: "bg-red-700",
      badgeClass: "bg-red-50 text-red-800",
      icon: <ShieldAlert className="h-3.5 w-3.5 text-red-700" aria-hidden="true" />,
    },
  ];

  const statusTotal = statusRows.reduce((acc, r) => acc + r.count, 0);

  // Registration trend chart calculations
  const totalLast30 = registrationTrend.reduce((sum, d) => sum + d.count, 0);
  const activeDays = registrationTrend.filter((d) => d.count > 0).length;
  const maxDailyCount = Math.max(1, ...registrationTrend.map((d) => d.count));
  const isLimitedDataset = activeDays < 3 || totalLast30 < 5;

  const chartW = 600;
  const chartH = 160;
  const padX = 12;
  const padY = 14;
  const plotW = chartW - padX * 2;
  const plotH = chartH - padY * 2;
  const barStep = registrationTrend.length > 0 ? plotW / registrationTrend.length : plotW;
  const barW = Math.max(4, Math.min(12, barStep * 0.58));

  return (
    <div className="space-y-6">
      {/* ROW 1: Page Header & Controls */}
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#828D6C]">
            4-H Operations Command Center
          </p>
          <h1 className="mt-1 hidden text-2xl font-semibold tracking-tight text-[#172E23] sm:text-3xl lg:block">
            Operations Overview
          </h1>
          <p className="mt-1 text-sm text-[#202520]/70">
            Monitor memberships, organizational activities, and platform operations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex h-10 items-center rounded-full border border-[#172E23]/15 bg-white px-4 text-xs font-medium text-[#172E23]">
            {todayLabel}
          </span>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-[#172E23]/20 bg-white px-4 text-xs font-semibold text-[#172E23] transition-colors hover:bg-[#172E23] hover:text-white disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </header>

      {/* ROW 2: Featured Membership Overview + Membership Action Center */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Featured Membership Panel */}
        <section className="flex flex-col justify-between rounded-2xl bg-[#172E23] p-6 text-white shadow-sm lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#DCEB97]">
                  Membership Pipeline
                </p>
                <h2 className="mt-1 text-lg font-semibold text-white">
                  Official Membership &amp; Applications
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-[#DCEB97]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Approval-gated IDs
              </span>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-xl bg-white/7 p-3.5">
                <p className="text-[11px] font-medium text-[#F5F4EE]/70">Total Applications</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-white">
                  {metrics.totalMembers}
                </p>
              </div>
              <div className="rounded-xl bg-[#DCEB97]/15 p-3.5 ring-1 ring-[#DCEB97]/30">
                <p className="text-[11px] font-medium text-[#DCEB97]">Approved Members</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-[#DCEB97]">
                  {metrics.approvedMembers}
                </p>
              </div>
              <div className="rounded-xl bg-white/7 p-3.5">
                <p className="text-[11px] font-medium text-[#F5F4EE]/70">Pending Approval</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-white">
                  {metrics.pendingMembers}
                </p>
              </div>
              <div className="rounded-xl bg-white/7 p-3.5">
                <p className="text-[11px] font-medium text-[#F5F4EE]/70">Flagged Records</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-white">
                  {metrics.flaggedApplications}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col justify-between gap-3 border-t border-white/15 pt-4 sm:flex-row sm:items-center">
            <div className="text-xs text-[#F5F4EE]/80">
              {metrics.pendingMembers > 0 || metrics.unresolvedFlagsCount > 0 ? (
                <span className="inline-flex items-center gap-2 text-[#DCEB97]">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {metrics.pendingMembers} pending approval
                    {metrics.unresolvedFlagsCount > 0
                      ? ` and ${metrics.unresolvedFlagsCount} unresolved duplicate flag${metrics.unresolvedFlagsCount === 1 ? "" : "s"}`
                      : ""}
                    .
                  </span>
                </span>
              ) : (
                <span>
                  All submitted applications have been reviewed. Official IDs are issued only upon
                  approval.
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() =>
                onNavigateTab("members", {
                  memberFilter: metrics.pendingMembers > 0 ? "pending" : "all",
                })
              }
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-[#DCEB97] px-5 text-xs font-semibold text-[#172E23] transition-colors hover:bg-[#e7f2b0]"
            >
              Review Applications
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Membership Action Center */}
        <section className="flex flex-col justify-between rounded-2xl border border-[#172E23]/12 bg-white p-6 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#172E23]">
                  Membership Action Center
                </h2>
                <p className="mt-0.5 text-xs text-[#202520]/65">
                  Records requiring review, flag resolution, or verification
                </p>
              </div>
              {attentionCount > 0 && (
                <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                  {attentionCount} open
                </span>
              )}
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <button
                type="button"
                onClick={() => onNavigateTab("members", { memberFilter: "pending" })}
                className="rounded-xl border border-[#172E23]/10 bg-[#F5F4EE]/70 px-2 py-2.5 transition-colors hover:border-[#172E23]/30"
              >
                <p className="font-mono text-lg font-semibold text-[#172E23]">
                  {metrics.pendingMembers}
                </p>
                <p className="text-[11px] text-[#202520]/70">Pending</p>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab("members", { memberFilter: "flagged" })}
                className="rounded-xl border border-[#172E23]/10 bg-[#F5F4EE]/70 px-2 py-2.5 transition-colors hover:border-[#172E23]/30"
              >
                <p className="font-mono text-lg font-semibold text-[#172E23]">
                  {metrics.unresolvedFlagsCount}
                </p>
                <p className="text-[11px] text-[#202520]/70">Dup. Flags</p>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab("members", { memberFilter: "all" })}
                className="rounded-xl border border-[#172E23]/10 bg-[#F5F4EE]/70 px-2 py-2.5 transition-colors hover:border-[#172E23]/30"
              >
                <p className="font-mono text-lg font-semibold text-[#172E23]">
                  {metrics.unverifiedCount}
                </p>
                <p className="text-[11px] text-[#202520]/70">Unverified</p>
              </button>
            </div>

            {attentionItems.length === 0 ? (
              <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-[#172E23]/15 bg-[#F5F4EE]/40 px-4 py-6 text-center">
                <CheckCircle2 className="h-6 w-6 text-[#172E23]" aria-hidden="true" />
                <p className="mt-2 text-sm font-medium text-[#172E23]">All caught up</p>
                <p className="mt-0.5 text-xs text-[#202520]/65">
                  No pending approvals or unresolved duplicate flags right now.
                </p>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-[#172E23]/10">
                {attentionItems.map((item) => {
                  const targetFilter = item.hasPendingFlag
                    ? "flagged"
                    : item.approvalStatus === "pending"
                      ? "pending"
                      : "all";
                  return (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#172E23]">
                          {item.fullName}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#202520]/65">
                          <span className="truncate">{item.location}</span>
                          {item.hasPendingFlag && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-900">
                              {item.flagSeverity === "strong" ? "Strong Flag" : "Flagged"}
                            </span>
                          )}
                          {item.approvalStatus === "pending" && (
                            <span className="rounded-full bg-[#DCEB97]/65 px-2 py-0.5 font-medium text-[#172E23]">
                              Pending
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onNavigateTab("members", { memberFilter: targetFilter })
                        }
                        className="shrink-0 rounded-full border border-[#172E23]/20 px-3 py-1 text-xs font-medium text-[#172E23] transition-colors hover:bg-[#172E23] hover:text-white"
                      >
                        Review
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* ROW 3: Secondary KPI Cards */}
      <section aria-label="Operational KPIs" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          {
            label: "Active Chapters",
            value: metrics.activeChapters,
            sublabel: "Regional & municipal",
            tab: "chapters" as OverviewTargetTab,
            icon: <Building2 className="h-4 w-4 text-[#172E23]" aria-hidden="true" />,
          },
          {
            label: "Published Events",
            value: metrics.publishedEvents,
            sublabel: "Assemblies & trainings",
            tab: "events" as OverviewTargetTab,
            icon: <Calendar className="h-4 w-4 text-[#172E23]" aria-hidden="true" />,
          },
          {
            label: "Published Articles",
            value: metrics.publishedArticles,
            sublabel: "News & field notes",
            tab: "articles" as OverviewTargetTab,
            icon: <FileText className="h-4 w-4 text-[#172E23]" aria-hidden="true" />,
          },
          {
            label: "Published Farms",
            value: metrics.publishedFarms,
            sublabel: "Youth farm directory",
            tab: "farms" as OverviewTargetTab,
            icon: <Sprout className="h-4 w-4 text-[#172E23]" aria-hidden="true" />,
          },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => onNavigateTab(kpi.tab)}
            className="group flex flex-col justify-between rounded-2xl border border-[#172E23]/12 bg-white p-5 text-left transition-colors hover:border-[#172E23]/35 hover:bg-[#F5F4EE]/35"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#DCEB97]/55">
                {kpi.icon}
              </span>
              <ArrowRight
                className="h-3.5 w-3.5 text-[#828D6C] transition-transform group-hover:translate-x-0.5 group-hover:text-[#172E23]"
                aria-hidden="true"
              />
            </div>
            <div className="mt-4">
              <p className="font-mono text-2xl font-semibold text-[#172E23]">{kpi.value}</p>
              <p className="mt-0.5 text-sm font-medium text-[#172E23]">{kpi.label}</p>
              <p className="text-[11px] text-[#828D6C]">{kpi.sublabel}</p>
            </div>
          </button>
        ))}
      </section>

      {/* ROW 4: Registration Trends (30d) + Membership Status Breakdown */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Registration Trends */}
        <section className="rounded-2xl border border-[#172E23]/12 bg-white p-6 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#172E23]">
                Registration Trends (Last 30 Days)
              </h2>
              <p className="mt-0.5 text-xs text-[#202520]/65">
                Daily applications received based on database registration timestamps
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-lg font-semibold text-[#172E23]">{totalLast30}</p>
              <p className="text-[11px] text-[#828D6C]">Last 30 days</p>
            </div>
          </div>

          {totalLast30 === 0 ? (
            <div className="mt-6 flex h-40 flex-col items-center justify-center rounded-xl border border-dashed border-[#172E23]/15 bg-[#F5F4EE]/40 px-4 text-center">
              <Users className="h-5 w-5 text-[#828D6C]" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-[#172E23]">
                No applications in the last 30 days
              </p>
              <p className="mt-0.5 text-xs text-[#202520]/65">
                New public and admin-created applications will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="mt-4">
              <div className="relative">
                {hoveredDayIndex !== null && registrationTrend[hoveredDayIndex] && (
                  <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-[#172E23] px-3 py-1 text-[11px] font-medium text-white">
                    <span>{formatShortDate(registrationTrend[hoveredDayIndex].date)}</span>
                    <span className="text-[#DCEB97]">
                      {registrationTrend[hoveredDayIndex].count}{" "}
                      {registrationTrend[hoveredDayIndex].count === 1
                        ? "application"
                        : "applications"}
                    </span>
                  </div>
                )}
                <svg
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  className="h-40 w-full overflow-visible"
                  role="img"
                  aria-label="Applications received over the last 30 days"
                >
                  {/* Minimal horizontal grid lines */}
                  {[0, 0.5, 1].map((ratio) => {
                    const y = padY + plotH * (1 - ratio);
                    return (
                      <line
                        key={ratio}
                        x1={padX}
                        y1={y}
                        x2={chartW - padX}
                        y2={y}
                        stroke="#172E23"
                        strokeOpacity={ratio === 0 ? 0.16 : 0.08}
                        strokeDasharray={ratio === 0 ? undefined : "3 3"}
                      />
                    );
                  })}

                  {/* Daily bars */}
                  {registrationTrend.map((point, idx) => {
                    const h = point.count > 0 ? Math.max(6, (point.count / maxDailyCount) * plotH) : 2;
                    const x = padX + idx * barStep + (barStep - barW) / 2;
                    const y = padY + plotH - h;
                    const isHovered = hoveredDayIndex === idx;
                    return (
                      <g
                        key={point.date}
                        onMouseEnter={() => setHoveredDayIndex(idx)}
                        onMouseLeave={() => setHoveredDayIndex(null)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={padX + idx * barStep}
                          y={padY}
                          width={barStep}
                          height={plotH}
                          fill="transparent"
                        />
                        <rect
                          x={x}
                          y={y}
                          width={barW}
                          height={h}
                          rx={barW / 2}
                          fill={
                            point.count === 0
                              ? "#E4E6DC"
                              : isHovered
                                ? "#828D6C"
                                : "#172E23"
                          }
                        />
                      </g>
                    );
                  })}
                </svg>

                <div className="mt-1 flex justify-between px-2 text-[11px] text-[#828D6C]">
                  <span>{formatShortDate(registrationTrend[0]?.date ?? "")}</span>
                  <span>
                    {formatShortDate(
                      registrationTrend[Math.floor(registrationTrend.length / 2)]?.date ?? ""
                    )}
                  </span>
                  <span>
                    {formatShortDate(
                      registrationTrend[registrationTrend.length - 1]?.date ?? ""
                    )}
                  </span>
                </div>
              </div>

              {isLimitedDataset && (
                <p className="mt-3 rounded-xl bg-[#F5F4EE] px-3 py-2 text-[11px] text-[#202520]/70">
                  Limited recent dataset ({totalLast30} application
                  {totalLast30 === 1 ? "" : "s"} across {activeDays} active{" "}
                  {activeDays === 1 ? "day" : "days"}). Trend percentages are omitted until more
                  history is recorded.
                </p>
              )}
            </div>
          )}
        </section>

        {/* Membership Status Breakdown */}
        <section className="rounded-2xl border border-[#172E23]/12 bg-white p-6 lg:col-span-5">
          <h2 className="text-base font-semibold text-[#172E23]">
            Membership Status Breakdown
          </h2>
          <p className="mt-0.5 text-xs text-[#202520]/65">
            Distribution across active workflow states (excluding {metrics.archivedMembers}{" "}
            archived)
          </p>

          {/* Horizontal stacked bar */}
          <div className="mt-5 flex h-3 w-full overflow-hidden rounded-full bg-[#F5F4EE]">
            {statusTotal > 0 &&
              statusRows.map((row) => {
                if (row.count === 0) return null;
                const pct = (row.count / statusTotal) * 100;
                return (
                  <div
                    key={row.key}
                    style={{ width: `${pct}%` }}
                    className={`${row.barClass} transition-all`}
                    title={`${row.label}: ${row.count}`}
                  />
                );
              })}
          </div>

          <ul className="mt-5 space-y-2.5">
            {statusRows.map((row) => {
              const pct = statusTotal > 0 ? Math.round((row.count / statusTotal) * 100) : 0;
              return (
                <li
                  key={row.key}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-2.5">
                    <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full ${row.badgeClass}`}>
                      {row.icon}
                    </span>
                    <span className="font-medium text-[#172E23]">{row.label}</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-xs">
                    <span className="font-semibold text-[#172E23]">{row.count}</span>
                    <span className="w-9 text-right text-[#828D6C]">{pct}%</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {/* ROW 5: Upcoming Events + Recent Content & Activity */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Upcoming Events */}
        <section className="rounded-2xl border border-[#172E23]/12 bg-white p-6 lg:col-span-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#172E23]">Upcoming Events</h2>
              <p className="mt-0.5 text-xs text-[#202520]/65">
                Next published events scheduled on the calendar
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("events")}
              className="rounded-full border border-[#172E23]/20 px-3.5 py-1.5 text-xs font-medium text-[#172E23] transition-colors hover:bg-[#172E23] hover:text-white"
            >
              Manage Events
            </button>
          </div>

          {upcomingEvents.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-[#172E23]/15 bg-[#F5F4EE]/40 px-4 py-7 text-center">
              <Calendar className="mx-auto h-5 w-5 text-[#828D6C]" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-[#172E23]">No upcoming events</p>
              <p className="mt-0.5 text-xs text-[#202520]/65">
                Publish a future event in Events Management to see it here.
              </p>
            </div>
          ) : (
            <ol className="mt-5 space-y-3">
              {upcomingEvents.map((ev) => {
                const d = new Date(ev.eventDate);
                const month = d.toLocaleDateString("en-US", { month: "short" });
                const day = d.getDate();
                return (
                  <li
                    key={ev.id}
                    className="flex items-start gap-3.5 rounded-xl border border-[#172E23]/10 bg-[#F5F4EE]/45 p-3.5"
                  >
                    <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-[#172E23] text-white">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#DCEB97]">
                        {month}
                      </span>
                      <span className="font-mono text-sm font-semibold leading-none">
                        {day}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-[#172E23]">
                          {ev.title}
                        </p>
                        <span className="rounded-full bg-[#DCEB97]/65 px-2 py-0.5 text-[10px] font-semibold text-[#172E23]">
                          Published
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#202520]/70">
                        {ev.location}, {ev.province}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {/* Recent Content & Activity */}
        <section className="rounded-2xl border border-[#172E23]/12 bg-white p-6 lg:col-span-6">
          <div>
            <h2 className="text-base font-semibold text-[#172E23]">
              Recent Content &amp; Activity
            </h2>
            <p className="mt-0.5 text-xs text-[#202520]/65">
              Latest updates across articles, events, chapters, and farms
            </p>
          </div>

          {recentContent.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-[#172E23]/15 bg-[#F5F4EE]/40 px-4 py-7 text-center">
              <p className="text-sm font-medium text-[#172E23]">No content records yet</p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-[#172E23]/10">
              {recentContent.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onNavigateTab(item.module)}
                    className="flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-[#F5F4EE]/55"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-[#F5F4EE] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#172E23]">
                          {item.typeLabel}
                        </span>
                        <span className="truncate text-sm font-medium text-[#172E23]">
                          {item.title}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#828D6C]">
                        {item.subtitle} &middot; {item.statusLabel}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-[#828D6C]">
                      {new Date(item.updatedAt).toLocaleDateString()}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* ROW 6: Recent Audit Activity */}
      <section className="rounded-2xl border border-[#172E23]/12 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#172E23]">Recent Audit Activity</h2>
            <p className="mt-0.5 text-xs text-[#202520]/65">
              Most recent administrative and system events recorded in the audit log
            </p>
          </div>
          <span className="text-xs text-[#828D6C]">
            Showing latest {recentAudit.length}
          </span>
        </div>

        {recentAudit.length === 0 ? (
          <p className="mt-4 text-sm text-[#828D6C]">No audit events recorded yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#172E23]/12 text-[#828D6C]">
                <tr>
                  <th className="py-2.5 pr-4 font-medium uppercase tracking-wider">Action</th>
                  <th className="py-2.5 pr-4 font-medium uppercase tracking-wider">Entity</th>
                  <th className="py-2.5 pr-4 font-medium uppercase tracking-wider">
                    Administrator
                  </th>
                  <th className="py-2.5 font-medium uppercase tracking-wider">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#172E23]/10">
                {recentAudit.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F5F4EE]/45">
                    <td className="py-2.5 pr-4">
                      <span className="font-medium text-[#172E23]">
                        {formatAuditAction(log.action)}
                      </span>
                      <span className="ml-2 font-mono text-[10px] text-[#828D6C]">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 capitalize text-[#202520]/80">
                      {log.entityType.replace("_", " ")}
                    </td>
                    <td className="py-2.5 pr-4 text-[#202520]/80">
                      {log.actorName || `${log.actorType} (${log.actorId || "-"})`}
                    </td>
                    <td className="py-2.5 text-[#828D6C]">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
