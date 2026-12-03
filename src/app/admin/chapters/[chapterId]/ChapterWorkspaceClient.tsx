"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  ClipboardList,
  Eye,
  LayoutDashboard,
  Network,
  Search,
  Settings,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { AdminModal } from "@/components/AdminModal";
import { AdminOrgChartManager } from "@/components/AdminOrgChartManager";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { MemberAvatar } from "@/components/ui/MemberAvatar";
import {
  MobileRecordRow,
  MobileSingleRowToolbar,
  type MobileRowActionItem,
} from "@/components/admin/MobileManagementPrimitives";
import { UI } from "@/lib/ui";

type WorkspaceTab = "overview" | "members" | "applications" | "org_chart" | "settings";

interface ChapterDetail {
  id: number;
  slug: string;
  name: string;
  province: string;
  municipality: string;
  barangay: string | null;
  description: string;
  coordinatorName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  status: string;
  isDemo: boolean;
}

interface RosterMember {
  id: number;
  membershipNumber: string | null;
  fullName: string;
  email: string;
  contactNumber: string;
  birthDate: string;
  province: string;
  municipality: string;
  barangay: string;
  chapterId: number | null;
  chapterAffiliationText: string | null;
  interestArea: string;
  orientationStatus: string;
  verificationStatus: string;
  approvalStatus: string;
  approvedAt: string | null;
  joinedChapterAt: string;
  isRevoked: boolean;
  revocationReason: string | null;
  isArchived: boolean;
  archiveReason: string | null;
  createdAt: string;
}

interface DuplicateFlagSummary {
  id: number;
  severity: string;
  confidenceScore: number;
  flagReason: string;
  matchingFields: string[];
  reviewStatus: string;
  matchedMember?: {
    id: number;
    membershipNumber: string | null;
    fullName: string;
    birthDate: string;
    email: string;
    contactNumber: string;
    province: string;
    municipality: string;
    barangay: string;
    approvalStatus: string;
  } | null;
}

interface ApplicationRow {
  id: number;
  fullName: string;
  email: string;
  contactNumber: string;
  birthDate: string;
  province: string;
  municipality: string;
  barangay: string;
  chapterAffiliationText: string | null;
  interestArea: string;
  orientationStatus: string;
  approvalStatus: string;
  createdAt: string;
  pendingFlag: DuplicateFlagSummary | null;
}

interface ActivityItem {
  id: number;
  memberId: number;
  joinedAt: string;
  leftAt: string | null;
  assignmentReason: string;
  leftReason: string | null;
  memberName: string;
  membershipNumber: string | null;
}

interface ChapterOption {
  id: number;
  name: string;
  municipality: string;
  province: string;
  status: string;
  slug: string;
}

interface SearchMemberCandidate {
  id: number;
  membershipNumber: string | null;
  fullName: string;
  email: string;
  province: string;
  municipality: string;
  chapterId: number | null;
  chapterAffiliationText: string | null;
}

interface WorkspacePayload {
  chapter: ChapterDetail;
  stats: {
    approvedActiveCount: number;
    pendingApplicationsCount: number;
    flaggedApplicationsCount: number;
    formationProgress: { current: number; required: number };
  };
  recentActivity: ActivityItem[];
  roster: {
    items: RosterMember[];
    total: number;
    page: number;
    pageSize: number;
  };
  applications: ApplicationRow[];
  allChapters: ChapterOption[];
}

const VALID_WORKSPACE_TABS = new Set<WorkspaceTab>([
  "overview",
  "members",
  "applications",
  "org_chart",
  "settings",
]);

export function ChapterWorkspaceClient({
  chapterId,
}: {
  chapterId: number;
  admin?: { adminId: number; name: string; role: string };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab") as WorkspaceTab | null;
  const tab: WorkspaceTab = rawTab && VALID_WORKSPACE_TABS.has(rawTab) ? rawTab : "overview";

  const setTab = useCallback(
    (nextTab: WorkspaceTab) => {
      const params = new URLSearchParams(searchParams.toString());
      if (nextTab === "overview") {
        params.delete("tab");
      } else {
        params.set("tab", nextTab);
      }
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const [data, setData] = useState<WorkspacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  // Roster filters
  const [rosterQuery, setRosterQuery] = useState("");
  const [rosterStatus, setRosterStatus] = useState<"active" | "all" | "inactive">("active");
  const [rosterPage, setRosterPage] = useState(1);
  const [descExpanded, setDescExpanded] = useState(false);
  const tabNavRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const activeEl = tabNavRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    activeEl?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [tab]);

  // Modals
  const [viewMember, setViewMember] = useState<RosterMember | null>(null);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [memberSearchQuery, setMemberSearchQuery] = useState("");
  const [memberCandidates, setMemberCandidates] = useState<SearchMemberCandidate[]>([]);
  const [searchingMembers, setSearchingMembers] = useState(false);
  const [assignReason, setAssignReason] = useState("");

  const [transferTarget, setTransferTarget] = useState<RosterMember | null>(null);
  const [transferToChapterId, setTransferToChapterId] = useState("");
  const [transferReason, setTransferReason] = useState("");

  const [removeTarget, setRemoveTarget] = useState<RosterMember | null>(null);
  const [removeReason, setRemoveReason] = useState("");

  const [reviewApp, setReviewApp] = useState<ApplicationRow | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [modalError, setModalError] = useState("");

  // Settings form
  const [settingsForm, setSettingsForm] = useState({
    name: "",
    province: "",
    municipality: "",
    barangay: "",
    coordinatorName: "",
    contactEmail: "",
    contactPhone: "",
    description: "",
    status: "active",
  });
  const [settingsSaving, setSettingsSaving] = useState(false);

  const loadWorkspace = useCallback(async () => {
    const params = new URLSearchParams({
      q: rosterQuery,
      status: rosterStatus,
      page: String(rosterPage),
      pageSize: "15",
    });
    const res = await fetch(`/api/admin/chapters/${chapterId}?${params.toString()}`);
    const payload = await res.json();
    if (!res.ok) {
      setError(payload.error || "Unable to load chapter workspace.");
      setLoading(false);
      return;
    }
    setData(payload);
    setSettingsForm({
      name: payload.chapter.name || "",
      province: payload.chapter.province || "",
      municipality: payload.chapter.municipality || "",
      barangay: payload.chapter.barangay || "",
      coordinatorName: payload.chapter.coordinatorName || "",
      contactEmail: payload.chapter.contactEmail || "",
      contactPhone: payload.chapter.contactPhone || "",
      description: payload.chapter.description || "",
      status: payload.chapter.status || "active",
    });
    setLoading(false);
  }, [chapterId, rosterQuery, rosterStatus, rosterPage]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      q: rosterQuery,
      status: rosterStatus,
      page: String(rosterPage),
      pageSize: "15",
    });
    fetch(`/api/admin/chapters/${chapterId}?${params.toString()}`)
      .then(async (res) => {
        const payload = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(payload.error || "Unable to load chapter workspace.");
          setLoading(false);
          return;
        }
        setData(payload);
        setSettingsForm({
          name: payload.chapter.name || "",
          province: payload.chapter.province || "",
          municipality: payload.chapter.municipality || "",
          barangay: payload.chapter.barangay || "",
          coordinatorName: payload.chapter.coordinatorName || "",
          contactEmail: payload.chapter.contactEmail || "",
          contactPhone: payload.chapter.contactPhone || "",
          description: payload.chapter.description || "",
          status: payload.chapter.status || "active",
        });
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setError("Network error while loading chapter workspace.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [chapterId, rosterQuery, rosterStatus, rosterPage]);

  useEffect(() => {
    if (!assignModalOpen) return;
    let active = true;
    fetch(`/api/admin/chapters/${chapterId}?searchMembers=${encodeURIComponent(memberSearchQuery)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (active && d) {
          setMemberCandidates(d.items || []);
        }
        if (active) setSearchingMembers(false);
      })
      .catch(() => {
        if (active) setSearchingMembers(false);
      });
    return () => {
      active = false;
    };
  }, [assignModalOpen, memberSearchQuery, chapterId]);

  async function runChapterAction(body: Record<string, unknown>, successText: string) {
    setActionLoading(true);
    setModalError("");
    try {
      const res = await fetch(`/api/admin/chapters/${chapterId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await res.json();
      if (!res.ok) {
        setModalError(d.error || "Action failed.");
        return false;
      }
      setStatusMsg(successText);
      await loadWorkspace();
      return true;
    } catch {
      setModalError("Network error while performing action.");
      return false;
    } finally {
      setActionLoading(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSettingsSaving(true);
    setStatusMsg("");
    setError("");
    try {
      const res = await fetch("/api/admin/chapters", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: chapterId,
          ...settingsForm,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Failed to update chapter settings.");
        return;
      }
      setStatusMsg("Chapter settings updated.");
      await loadWorkspace();
    } catch {
      setError("Network error while saving chapter settings.");
    } finally {
      setSettingsSaving(false);
    }
  }

  const NAV: Array<{ id: WorkspaceTab; label: string; icon: React.ReactNode }> = [
    { id: "overview", label: "Overview", icon: <LayoutDashboard className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "members", label: "Members", icon: <Users className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "applications", label: "Applications", icon: <ClipboardList className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "org_chart", label: "Org Chart", icon: <Network className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "settings", label: "Settings", icon: <Settings className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> },
  ];

  const chapter = data?.chapter;
  const stats = data?.stats;
  const totalPages = data ? Math.max(1, Math.ceil(data.roster.total / data.roster.pageSize)) : 1;
  const progressPct = stats
    ? Math.min(100, Math.round((stats.formationProgress.current / stats.formationProgress.required) * 100))
    : 0;

  return (
    <div className="space-y-6 text-[#202520]">
      {/* A. Breadcrumb */}
      <div className="flex items-center justify-between gap-2">
        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 items-center gap-1.5 text-xs text-[#828D6C]"
        >
          <Link
            href="/admin/chapters"
            className="shrink-0 font-medium text-[#172E23] hover:underline"
          >
            Chapters
          </Link>
          <span aria-hidden="true" className="shrink-0">/</span>
          <span className="truncate">{chapter ? chapter.name : `Chapter #${chapterId}`}</span>
        </nav>

        <Link
          href="/admin/chapters"
          className="hidden items-center gap-1.5 rounded-full border border-[#172E23]/20 bg-white px-4 py-1.5 text-xs font-medium text-[#172E23] transition-colors hover:bg-[#F5F4EE] lg:inline-flex"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Chapters
        </Link>
      </div>

      <div>
        {statusMsg && (
          <div
            role="status"
            className="mb-5 flex items-center justify-between rounded-xl border border-[#172E23]/20 bg-white px-4 py-3 text-sm text-[#172E23]"
          >
            <span>{statusMsg}</span>
            <button
              type="button"
              onClick={() => setStatusMsg("")}
              className="text-xs font-medium text-[#828D6C] hover:text-[#172E23]"
            >
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-700/30 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        {loading && !data ? (
          <div className="rounded-2xl border border-[#172E23]/12 bg-white p-12 text-center text-sm text-[#828D6C]">
            Loading chapter workspace...
          </div>
        ) : data && chapter && stats ? (
          <div className="space-y-4 lg:space-y-6">
            {/* B. Chapter Profile Header Card */}
            <section className="rounded-2xl border border-[#172E23]/12 bg-white p-3.5 lg:p-6">
              <div className="flex flex-col justify-between gap-3.5 sm:flex-row sm:items-center lg:gap-6">
                <div className="flex items-center gap-3 lg:gap-5">
                  <span
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#172E23] text-[#DCEB97] lg:h-20 lg:w-20"
                    aria-hidden="true"
                  >
                    <Building2 className="h-5 w-5 lg:h-8 lg:w-8" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 lg:gap-2">
                      <h1 className="text-lg font-semibold leading-snug text-[#172E23] lg:text-2xl">
                        {chapter.name}
                      </h1>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize lg:px-2.5 lg:text-xs ${
                          chapter.status === "active"
                            ? "bg-[#DCEB97] text-[#172E23]"
                            : "bg-[#202520]/10 text-[#202520]/75"
                        }`}
                      >
                        {chapter.status}
                      </span>
                      {chapter.isDemo && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 lg:px-2.5 lg:text-xs">
                          Demo Record
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 hidden text-xs font-medium uppercase tracking-[0.12em] text-[#828D6C] lg:block">
                      Chapter Management
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[#202520]/70 lg:mt-1">
                      {chapter.barangay ? `Brgy. ${chapter.barangay}, ` : ""}
                      {chapter.municipality}, {chapter.province}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 lg:flex-wrap lg:gap-2.5">
                  <Link
                    href={`/chapters/${chapter.slug}`}
                    target="_blank"
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#172E23]/20 bg-white px-3.5 text-xs font-semibold text-[#172E23] transition-colors hover:bg-[#F5F4EE] lg:h-11 lg:px-5 lg:text-sm"
                  >
                    <Eye className="h-3.5 w-3.5 lg:h-4 lg:w-4" aria-hidden="true" />
                    <span className="lg:hidden">Public Page</span>
                    <span className="hidden lg:inline">View Public Chapter</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setTab("settings")}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#172E23] px-3.5 text-xs font-semibold text-[#DCEB97] transition-colors hover:bg-[#172E23]/90 lg:h-11 lg:px-5 lg:text-sm"
                  >
                    <Settings className="h-3.5 w-3.5 lg:h-4 lg:w-4" aria-hidden="true" />
                    Edit Chapter
                  </button>
                </div>
              </div>
            </section>

            {/* C. Tab Navigation — single-row scrollable on mobile */}
            <nav
              ref={tabNavRef}
              aria-label="Chapter workspace sections"
              className="no-scrollbar flex flex-nowrap gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible lg:pb-0"
            >
              {NAV.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    aria-current={active ? "page" : undefined}
                    className={`shrink-0 whitespace-nowrap ${
                      active ? UI.chipActive : UI.chipInactive
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                    {item.id === "applications" &&
                      (stats?.pendingApplicationsCount ?? 0) > 0 && (
                        <span
                          className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            active
                              ? "bg-[#DCEB97] text-[#172E23]"
                              : "bg-[#172E23] text-[#DCEB97]"
                          }`}
                        >
                          {stats?.pendingApplicationsCount}
                        </span>
                      )}
                  </button>
                );
              })}
            </nav>

            {/* D. Active Tab Content */}
            {/* OVERVIEW TAB */}
            {tab === "overview" && (
              <div className="space-y-4 lg:space-y-6">
                <div className="grid grid-cols-3 gap-2 sm:gap-4">
                  <div className="rounded-2xl border border-[#172E23]/12 bg-white p-3 sm:p-5">
                    <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#828D6C] sm:text-xs">
                      <span className="sm:hidden">Active</span>
                      <span className="hidden sm:inline">Approved Active Members</span>
                    </p>
                    <p className="mt-1 font-mono text-xl font-semibold text-[#172E23] sm:mt-2 sm:text-3xl">
                      {stats.approvedActiveCount}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#172E23]/12 bg-white p-3 sm:p-5">
                    <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#828D6C] sm:text-xs">
                      <span className="sm:hidden">Pending</span>
                      <span className="hidden sm:inline">Pending Applications</span>
                    </p>
                    <p className="mt-1 font-mono text-xl font-semibold text-[#172E23] sm:mt-2 sm:text-3xl">
                      {stats.pendingApplicationsCount}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#172E23]/12 bg-white p-3 sm:p-5">
                    <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#828D6C] sm:text-xs">
                      <span className="sm:hidden">Flagged</span>
                      <span className="hidden sm:inline">Flagged Applications</span>
                    </p>
                    <p className="mt-1 font-mono text-xl font-semibold text-amber-700 sm:mt-2 sm:text-3xl">
                      {stats.flaggedApplicationsCount}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6">
                  {/* Chapter Details & 15-Member Formation Reference */}
                  <div className="space-y-4 lg:col-span-7 lg:space-y-6">
                    <div className="rounded-2xl border border-[#172E23]/12 bg-white p-3.5 lg:p-6">
                      <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#828D6C] lg:text-sm">
                        Chapter Details
                      </h2>
                      <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:text-sm lg:mt-4 lg:gap-4">
                        <div>
                          <dt className="text-[11px] uppercase tracking-wider text-[#828D6C] lg:text-xs">
                            Coordinator
                          </dt>
                          <dd className="mt-0.5 font-medium text-[#172E23] lg:mt-1">
                            {chapter.coordinatorName || "Not assigned"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] uppercase tracking-wider text-[#828D6C] lg:text-xs">
                            Contact
                          </dt>
                          <dd className="mt-0.5 break-words text-[#202520] lg:mt-1">
                            {chapter.contactEmail || chapter.contactPhone || "—"}
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-[11px] uppercase tracking-wider text-[#828D6C] lg:text-xs">
                            Description
                          </dt>
                          <dd className="mt-0.5 text-[#202520]/80 lg:mt-1">
                            {chapter.description && chapter.description.length > 160 && !descExpanded ? (
                              <>
                                {chapter.description.slice(0, 160)}&hellip;{" "}
                                <button
                                  type="button"
                                  onClick={() => setDescExpanded(true)}
                                  className="font-semibold text-[#172E23] underline"
                                >
                                  Show More
                                </button>
                              </>
                            ) : (
                              <>
                                {chapter.description}
                                {chapter.description && chapter.description.length > 160 && (
                                  <>
                                    {" "}
                                    <button
                                      type="button"
                                      onClick={() => setDescExpanded(false)}
                                      className="font-semibold text-[#172E23] underline"
                                    >
                                      Show Less
                                    </button>
                                  </>
                                )}
                              </>
                            )}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="rounded-2xl border border-[#172E23]/12 bg-white p-3.5 lg:p-6">
                      <div className="flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-[#172E23]">
                          Club Formation Reference (15 Active Members)
                        </h2>
                        <span className="font-mono text-xs font-semibold text-[#172E23]">
                          {stats.formationProgress.current} / {stats.formationProgress.required}
                        </span>
                      </div>
                      <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#F5F4EE]">
                        <div
                          className="h-full rounded-full bg-[#172E23] transition-all"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      <p className="mt-2.5 text-xs text-[#202520]/70">
                        Informational benchmark based on the brochure requirement of at least 15
                        active members to establish a 4-H Club. Existing chapters remain active
                        regardless of count.
                      </p>
                    </div>
                  </div>

                  {/* Recent Chapter Activity */}
                  <div className="rounded-2xl border border-[#172E23]/12 bg-white p-6 lg:col-span-5">
                    <h2 className="text-sm font-semibold text-[#172E23]">
                      Recent Chapter Membership Activity
                    </h2>
                    {data.recentActivity.length === 0 ? (
                      <p className="mt-4 text-xs text-[#828D6C]">
                        No chapter assignment or transfer history recorded yet.
                      </p>
                    ) : (
                      <ul className="mt-4 divide-y divide-[#172E23]/10 text-xs">
                        {data.recentActivity.map((act) => (
                          <li key={act.id} className="py-3">
                            <p className="font-semibold text-[#172E23]">
                              {act.memberName}{" "}
                              {act.membershipNumber && (
                                <span className="font-mono font-normal text-[#828D6C]">
                                  ({act.membershipNumber})
                                </span>
                              )}
                            </p>
                            <p className="mt-0.5 text-[#202520]/80">
                              {act.leftAt
                                ? `Left chapter: ${act.leftReason || "Transferred / Removed"}`
                                : `Joined: ${act.assignmentReason}`}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#828D6C]">
                              {new Date(act.leftAt || act.joinedAt).toLocaleString()}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* MEMBERS TAB */}
            {tab === "members" && (
              <div className="space-y-4 md:space-y-5">
                <MobileSingleRowToolbar
                  searchValue={rosterQuery}
                  onSearchChange={(val) => {
                    setRosterQuery(val);
                    setRosterPage(1);
                  }}
                  searchPlaceholder="Search ID, name, or email..."
                  searchAriaLabel="Search chapter members"
                  filterTitle="Filter Chapter Roster"
                  hasActiveFilters={rosterStatus !== "active"}
                  filterContent={
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#172E23]">
                        Roster Status
                      </label>
                      <CustomSelect
                        aria-label="Filter roster status"
                        value={rosterStatus}
                        onValueChange={(val) => {
                          setRosterStatus(val as "active" | "all" | "inactive");
                          setRosterPage(1);
                        }}
                        options={[
                          { value: "active", label: "Active Approved" },
                          { value: "all", label: "All Assigned" },
                          { value: "inactive", label: "Revoked / Archived" },
                        ]}
                        className="w-full"
                      />
                    </div>
                  }
                  onCreateClick={() => {
                    setModalError("");
                    setAssignReason("");
                    setMemberSearchQuery("");
                    setAssignModalOpen(true);
                  }}
                  createLabel="Assign Existing Member"
                />

                <div className="hidden flex-col justify-between gap-3 md:flex sm:flex-row sm:items-center">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#828D6C]" />
                      <input
                        type="search"
                        value={rosterQuery}
                        onChange={(e) => {
                          setRosterQuery(e.target.value);
                          setRosterPage(1);
                        }}
                        placeholder="Search ID, name, or email..."
                        className={UI.searchInput}
                      />
                    </div>
                    <CustomSelect
                      aria-label="Filter roster status"
                      value={rosterStatus}
                      onValueChange={(val) => {
                        setRosterStatus(val as "active" | "all" | "inactive");
                        setRosterPage(1);
                      }}
                      options={[
                        { value: "active", label: "Active Approved" },
                        { value: "all", label: "All Assigned" },
                        { value: "inactive", label: "Revoked / Archived" },
                      ]}
                      className="w-48"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setModalError("");
                      setAssignReason("");
                      setMemberSearchQuery("");
                      setAssignModalOpen(true);
                    }}
                    className={UI.btnPrimary}
                  >
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    Assign Existing Member
                  </button>
                </div>

                {/* Mobile Compact Chapter Roster */}
                <div className="divide-y divide-[#172E23]/10 overflow-hidden rounded-2xl border border-[#172E23]/12 bg-white md:hidden">
                  {data.roster.items.length === 0 ? (
                    <p className="px-4 py-8 text-center text-sm text-[#828D6C]">
                      No approved members assigned to this chapter yet.
                    </p>
                  ) : (
                    data.roster.items.map((m) => {
                      const actions: MobileRowActionItem[] = [
                        {
                          label: "Quick View Details",
                          tone: "primary",
                          onClick: () => setViewMember(m),
                        },
                        {
                          label: "Open Member Profile",
                          onClick: () => router.push(`/admin/members/${m.id}`),
                        },
                      ];
                      if (!m.isRevoked && !m.isArchived) {
                        actions.push(
                          {
                            label: "Transfer to Chapter",
                            onClick: () => {
                              setModalError("");
                              setTransferToChapterId("");
                              setTransferReason("");
                              setTransferTarget(m);
                            },
                          },
                          {
                            label: "Remove from Chapter",
                            tone: "danger",
                            onClick: () => {
                              setModalError("");
                              setRemoveReason("");
                              setRemoveTarget(m);
                            },
                          }
                        );
                      }

                      return (
                        <MobileRecordRow
                          key={m.id}
                          leading={
                            <MemberAvatar
                              src={(m as { profilePhotoUrl?: string | null }).profilePhotoUrl}
                              name={m.fullName}
                              size="sm"
                            />
                          }
                          title={
                            <Link
                              href={`/admin/members/${m.id}`}
                              className="hover:underline"
                            >
                              {m.fullName}
                            </Link>
                          }
                          badge={
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${
                                m.isRevoked
                                  ? "bg-red-100 text-red-800"
                                  : m.isArchived
                                    ? "bg-[#202520]/10 text-[#202520]"
                                    : "bg-[#DCEB97] text-[#172E23]"
                              }`}
                            >
                              {m.isRevoked
                                ? "Revoked"
                                : m.isArchived
                                  ? "Archived"
                                  : m.approvalStatus}
                            </span>
                          }
                          meta={`${m.membershipNumber || "—"} · Joined ${new Date(
                            m.joinedChapterAt
                          ).toLocaleDateString()}`}
                          actions={actions}
                        />
                      );
                    })
                  )}
                </div>

                <div className="hidden overflow-x-auto rounded-2xl border border-[#172E23]/12 bg-white md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#18382B]/15 bg-[#F7F6F0] text-xs uppercase text-[#738269]">
                      <tr>
                        <th className="px-4 py-3">Membership ID</th>
                        <th className="px-4 py-3">Full Name</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Date Approved</th>
                        <th className="px-4 py-3">Joined Chapter</th>
                        <th className="px-4 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#18382B]/10">
                      {data.roster.items.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-sm text-[#828D6C]">
                            No approved members assigned to this chapter yet.
                          </td>
                        </tr>
                      ) : (
                        data.roster.items.map((m) => (
                          <tr key={m.id} className="hover:bg-[#F5F4EE]/45">
                            <td className="px-4 py-3 font-mono text-xs font-semibold text-[#172E23]">
                              {m.membershipNumber || "—"}
                            </td>
                            <td className="px-4 py-3">
                              <Link
                                href={`/admin/members/${m.id}`}
                                className="group flex items-center gap-2.5"
                              >
                                <MemberAvatar
                                  src={(m as { profilePhotoUrl?: string | null }).profilePhotoUrl}
                                  name={m.fullName}
                                  size="sm"
                                />
                                <div>
                                  <p className="font-medium text-[#172E23] group-hover:underline">
                                    {m.fullName}
                                  </p>
                                  <p className="text-xs text-[#828D6C]">{m.email}</p>
                                </div>
                              </Link>
                            </td>
                            <td className="px-4 py-3 text-xs">
                              <div className="flex flex-wrap gap-1.5">
                                <span className="rounded-full bg-[#DCEB97] px-2.5 py-0.5 font-medium capitalize text-[#172E23]">
                                  {m.approvalStatus}
                                </span>
                                {m.isRevoked && (
                                  <span className="rounded-full bg-red-100 px-2.5 py-0.5 font-medium text-red-800">
                                    Revoked
                                  </span>
                                )}
                                {m.isArchived && (
                                  <span className="rounded-full bg-[#202520]/10 px-2.5 py-0.5 font-medium text-[#202520]">
                                    Archived
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs text-[#202520]/80">
                              {m.approvedAt
                                ? new Date(m.approvedAt).toLocaleDateString()
                                : "—"}
                            </td>
                            <td className="px-4 py-3 text-xs text-[#202520]/80">
                              {new Date(m.joinedChapterAt).toLocaleDateString()}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setViewMember(m)}
                                  className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/20 px-3 py-1 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                                >
                                  <Eye className="h-3 w-3" aria-hidden="true" />
                                  View
                                </button>
                                {!m.isRevoked && !m.isArchived && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setModalError("");
                                        setTransferToChapterId("");
                                        setTransferReason("");
                                        setTransferTarget(m);
                                      }}
                                      className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/20 px-3 py-1 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                                    >
                                      <ArrowRightLeft className="h-3 w-3" aria-hidden="true" />
                                      Transfer
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setModalError("");
                                        setRemoveReason("");
                                        setRemoveTarget(m);
                                      }}
                                      className="inline-flex items-center gap-1 rounded-full border border-red-200 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                                    >
                                      <UserMinus className="h-3 w-3" aria-hidden="true" />
                                      Remove
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between text-xs text-[#202520]/70">
                    <span>
                      Page {rosterPage} of {totalPages} ({data.roster.total} total)
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={rosterPage <= 1}
                        onClick={() => setRosterPage((p) => Math.max(1, p - 1))}
                        className={UI.btnSecondary}
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={rosterPage >= totalPages}
                        onClick={() => setRosterPage((p) => Math.min(totalPages, p + 1))}
                        className={UI.btnSecondary}
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* APPLICATIONS TAB */}
            {tab === "applications" && (
              <>
                <div className="divide-y divide-[#172E23]/10 overflow-hidden rounded-2xl border border-[#172E23]/12 bg-white md:hidden">
                  {data.applications.length === 0 ? (
                    <p className="px-4 py-8 text-center text-sm text-[#828D6C]">
                      No pending or declined applications for this chapter.
                    </p>
                  ) : (
                    data.applications.map((app) => {
                      const actions: MobileRowActionItem[] = [];
                      if (app.pendingFlag) {
                        actions.push({
                          label: "Review Duplicate",
                          tone: "primary",
                          onClick: () => {
                            setModalError("");
                            setReviewApp(app);
                          },
                        });
                      } else if (app.approvalStatus === "pending") {
                        actions.push(
                          {
                            label: "Approve Application",
                            tone: "primary",
                            disabled: actionLoading,
                            onClick: () =>
                              void runChapterAction(
                                { action: "approve_application", memberId: app.id },
                                `Approved ${app.fullName} and issued official Membership ID.`
                              ),
                          },
                          {
                            label: "Decline Application",
                            tone: "danger",
                            disabled: actionLoading,
                            onClick: () =>
                              void runChapterAction(
                                { action: "decline_application", memberId: app.id },
                                `Declined application for ${app.fullName}.`
                              ),
                          }
                        );
                      }

                      return (
                        <MobileRecordRow
                          key={app.id}
                          title={app.fullName}
                          badge={
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${
                                app.pendingFlag
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-[#F5F4EE] text-[#172E23]"
                              }`}
                            >
                              {app.pendingFlag ? "Duplicate" : app.approvalStatus}
                            </span>
                          }
                          meta={`${app.email} · ${new Date(
                            app.createdAt
                          ).toLocaleDateString()}`}
                          actions={actions}
                        />
                      );
                    })
                  )}
                </div>

                <div className="hidden overflow-x-auto rounded-2xl border border-[#172E23]/12 bg-white md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#18382B]/15 bg-[#F7F6F0] text-xs uppercase text-[#738269]">
                    <tr>
                      <th className="px-4 py-3">Applicant</th>
                      <th className="px-4 py-3">Registered</th>
                      <th className="px-4 py-3">Requested Chapter</th>
                      <th className="px-4 py-3">Status &amp; Warnings</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#18382B]/10">
                    {data.applications.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#828D6C]">
                          No pending or declined applications for this chapter.
                        </td>
                      </tr>
                    ) : (
                      data.applications.map((app) => (
                        <tr key={app.id} className="hover:bg-[#F5F4EE]/45">
                          <td className="px-4 py-3">
                            <p className="font-medium text-[#172E23]">{app.fullName}</p>
                            <p className="text-xs text-[#828D6C]">
                              {app.email} &middot; {app.contactNumber}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#202520]/80">
                            {new Date(app.createdAt).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-[#172E23]">
                            {chapter.name}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-full bg-[#F5F4EE] px-2.5 py-0.5 font-medium capitalize text-[#172E23]">
                                {app.approvalStatus}
                              </span>
                              {app.pendingFlag && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 font-medium text-amber-900">
                                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                  Possible Duplicate
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-2">
                              {app.pendingFlag ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setModalError("");
                                    setReviewApp(app);
                                  }}
                                  className="rounded-full bg-amber-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                                >
                                  Review Duplicate
                                </button>
                              ) : (
                                app.approvalStatus === "pending" && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={actionLoading}
                                      onClick={() =>
                                        runChapterAction(
                                          { action: "approve_application", memberId: app.id },
                                          `Approved ${app.fullName} and issued official Membership ID.`
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded-full bg-[#172E23] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#202520]"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      disabled={actionLoading}
                                      onClick={() =>
                                        runChapterAction(
                                          { action: "decline_application", memberId: app.id },
                                          `Declined application for ${app.fullName}.`
                                        )
                                      }
                                      className="rounded-full border border-[#172E23]/25 bg-white px-3.5 py-1.5 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                                    >
                                      Decline
                                    </button>
                                  </>
                                )
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              </>
            )}

            {/* ORG CHART TAB */}
            {tab === "org_chart" && <AdminOrgChartManager fixedChapterId={chapterId} />}

            {/* SETTINGS TAB */}
            {tab === "settings" && (
              <form
                onSubmit={handleSaveSettings}
                className="max-w-3xl space-y-5 rounded-2xl border border-[#172E23]/12 bg-white p-6"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#172E23]">
                      Chapter Name
                    </label>
                    <input
                      type="text"
                      required
                      value={settingsForm.name}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, name: e.target.value })
                      }
                      className={`mt-1.5 ${UI.input}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#172E23]">Province</label>
                    <input
                      type="text"
                      required
                      value={settingsForm.province}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, province: e.target.value })
                      }
                      className={`mt-1.5 ${UI.input}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#172E23]">
                      Municipality / City
                    </label>
                    <input
                      type="text"
                      required
                      value={settingsForm.municipality}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, municipality: e.target.value })
                      }
                      className={`mt-1.5 ${UI.input}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#172E23]">Barangay</label>
                    <input
                      type="text"
                      value={settingsForm.barangay}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, barangay: e.target.value })
                      }
                      className={`mt-1.5 ${UI.input}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#172E23]">Status</label>
                    <CustomSelect
                      aria-label="Chapter status"
                      value={settingsForm.status}
                      onValueChange={(val) =>
                        setSettingsForm({ ...settingsForm, status: val })
                      }
                      options={[
                        { value: "active", label: "Active" },
                        { value: "inactive", label: "Inactive" },
                      ]}
                      className="mt-1.5 w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#172E23]">
                      Coordinator Name
                    </label>
                    <input
                      type="text"
                      value={settingsForm.coordinatorName}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, coordinatorName: e.target.value })
                      }
                      className={`mt-1.5 ${UI.input}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#172E23]">
                      Contact Phone
                    </label>
                    <input
                      type="text"
                      value={settingsForm.contactPhone}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, contactPhone: e.target.value })
                      }
                      className={`mt-1.5 ${UI.input}`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#172E23]">
                      Contact Email
                    </label>
                    <input
                      type="email"
                      value={settingsForm.contactEmail}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, contactEmail: e.target.value })
                      }
                      className={`mt-1.5 ${UI.input}`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#172E23]">
                      Description
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={settingsForm.description}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, description: e.target.value })
                      }
                      className={`mt-1.5 ${UI.input}`}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[#172E23]/12 pt-4">
                  <p className="text-xs text-[#828D6C]">
                    Coordinator fields are informational only and do not grant admin login access.
                  </p>
                  <button type="submit" disabled={settingsSaving} className={UI.btnPrimary}>
                    {settingsSaving ? "Saving..." : "Save Chapter Settings"}
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : null}

        {/* VIEW MEMBER MODAL */}
        <AdminModal
          open={Boolean(viewMember)}
          onClose={() => setViewMember(null)}
          title={viewMember?.fullName || "Member Details"}
          subtitle={viewMember?.membershipNumber || "Official Member Record"}
        >
          {viewMember && (
            <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs uppercase text-[#828D6C]">Membership ID</dt>
                <dd className="mt-1 font-mono font-semibold text-[#172E23]">
                  {viewMember.membershipNumber || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-[#828D6C]">Orientation</dt>
                <dd className="mt-1 capitalize text-[#172E23]">
                  {viewMember.orientationStatus}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-[#828D6C]">Email</dt>
                <dd className="mt-1">{viewMember.email}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-[#828D6C]">Contact</dt>
                <dd className="mt-1">{viewMember.contactNumber}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs uppercase text-[#828D6C]">Address</dt>
                <dd className="mt-1">
                  Brgy. {viewMember.barangay}, {viewMember.municipality}, {viewMember.province}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs uppercase text-[#828D6C]">Interest Area</dt>
                <dd className="mt-1">{viewMember.interestArea}</dd>
              </div>
            </dl>
          )}
        </AdminModal>

        {/* ASSIGN EXISTING MEMBER MODAL */}
        <AdminModal
          open={assignModalOpen}
          onClose={() => setAssignModalOpen(false)}
          title="Assign Existing Federation Member"
          subtitle="Search approved federation members. Members already in another chapter must be transferred."
        >
          <div className="space-y-4">
            {modalError && (
              <div className="rounded-xl border border-red-700/30 bg-red-50 p-3 text-xs text-red-800">
                {modalError}
              </div>
            )}
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#828D6C]" />
              <input
                type="search"
                value={memberSearchQuery}
                onChange={(e) => setMemberSearchQuery(e.target.value)}
                placeholder="Search approved member by name, email, or 4H ID..."
                className={UI.searchInput}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Assignment Reason (optional)
              </label>
              <input
                type="text"
                value={assignReason}
                onChange={(e) => setAssignReason(e.target.value)}
                placeholder="e.g., Initial barangay chapter placement"
                className={`mt-1 ${UI.input}`}
              />
            </div>

            <div className="max-h-72 divide-y divide-[#172E23]/10 overflow-y-auto rounded-xl border border-[#172E23]/12">
              {searchingMembers ? (
                <p className="p-4 text-center text-xs text-[#828D6C]">Searching...</p>
              ) : memberCandidates.length === 0 ? (
                <p className="p-4 text-center text-xs text-[#828D6C]">
                  No matching approved members found.
                </p>
              ) : (
                memberCandidates.map((cand) => {
                  const inThisChapter = cand.chapterId === chapterId;
                  const inOtherChapter = cand.chapterId !== null && !inThisChapter;
                  return (
                    <div
                      key={cand.id}
                      className="flex items-center justify-between gap-3 p-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#172E23]">{cand.fullName}</p>
                        <p className="font-mono text-[11px] text-[#828D6C]">
                          {cand.membershipNumber || "No ID"} &middot;{" "}
                          {cand.chapterAffiliationText || "Unassigned"}
                        </p>
                      </div>
                      {inThisChapter ? (
                        <span className="rounded-full bg-[#DCEB97] px-2.5 py-1 font-medium text-[#172E23]">
                          Already Here
                        </span>
                      ) : inOtherChapter ? (
                        <span className="rounded-full bg-amber-100 px-2.5 py-1 font-medium text-amber-900">
                          Assigned Elsewhere
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={async () => {
                            const ok = await runChapterAction(
                              {
                                action: "assign_member",
                                memberId: cand.id,
                                reason: assignReason,
                              },
                              `Assigned ${cand.fullName} to ${chapter?.name}.`
                            );
                            if (ok) setAssignModalOpen(false);
                          }}
                          className="rounded-full bg-[#172E23] px-3 py-1.5 font-medium text-white hover:bg-[#202520]"
                        >
                          Assign
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </AdminModal>

        {/* TRANSFER CHAPTER MODAL */}
        <AdminModal
          open={Boolean(transferTarget)}
          onClose={() => setTransferTarget(null)}
          title="Transfer Chapter Affiliation"
          subtitle={
            transferTarget
              ? `${transferTarget.fullName} (${transferTarget.membershipNumber}) retains their original Membership ID.`
              : ""
          }
          footer={
            <>
              <button
                type="button"
                onClick={() => setTransferTarget(null)}
                className={UI.btnSecondary}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading || !transferToChapterId || transferReason.trim().length < 3}
                onClick={async () => {
                  if (!transferTarget) return;
                  const ok = await runChapterAction(
                    {
                      action: "transfer_member",
                      memberId: transferTarget.id,
                      toChapterId: Number(transferToChapterId),
                      reason: transferReason,
                    },
                    `Transferred ${transferTarget.fullName} while preserving ${transferTarget.membershipNumber}.`
                  );
                  if (ok) setTransferTarget(null);
                }}
                className={UI.btnPrimary}
              >
                {actionLoading ? "Transferring..." : "Confirm Transfer"}
              </button>
            </>
          }
        >
          <div className="space-y-4">
            {modalError && (
              <div className="rounded-xl border border-red-700/30 bg-red-50 p-3 text-xs text-red-800">
                {modalError}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Destination Chapter *
              </label>
              <CustomSelect
                aria-label="Destination Chapter"
                required
                searchable
                placeholder="Select destination chapter..."
                value={transferToChapterId}
                onValueChange={(val) => setTransferToChapterId(val)}
                options={(data?.allChapters || [])
                  .filter((c) => c.id !== chapterId)
                  .map((c) => ({
                    value: String(c.id),
                    label: `${c.name} (${c.municipality})`,
                  }))}
                className="mt-1.5 w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Transfer Reason *
              </label>
              <textarea
                rows={3}
                value={transferReason}
                onChange={(e) => setTransferReason(e.target.value)}
                placeholder="State the reason for transferring this member..."
                className={`mt-1.5 ${UI.input}`}
              />
            </div>
          </div>
        </AdminModal>

        {/* REMOVE AFFILIATION MODAL */}
        <AdminModal
          open={Boolean(removeTarget)}
          onClose={() => setRemoveTarget(null)}
          title="Remove Chapter Affiliation"
          subtitle="Unassigns the member from this chapter without revoking their federation membership or Membership ID."
          footer={
            <>
              <button
                type="button"
                onClick={() => setRemoveTarget(null)}
                className={UI.btnSecondary}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading || removeReason.trim().length < 3}
                onClick={async () => {
                  if (!removeTarget) return;
                  const ok = await runChapterAction(
                    {
                      action: "remove_affiliation",
                      memberId: removeTarget.id,
                      reason: removeReason,
                    },
                    `Removed ${removeTarget.fullName} from ${chapter?.name}. Federation membership preserved.`
                  );
                  if (ok) setRemoveTarget(null);
                }}
                className="rounded-full bg-red-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50"
              >
                {actionLoading ? "Removing..." : "Confirm Removal"}
              </button>
            </>
          }
        >
          <div className="space-y-4">
            {modalError && (
              <div className="rounded-xl border border-red-700/30 bg-red-50 p-3 text-xs text-red-800">
                {modalError}
              </div>
            )}
            <p className="text-xs text-[#202520]/80">
              Member: <strong>{removeTarget?.fullName}</strong> (
              <span className="font-mono">{removeTarget?.membershipNumber}</span>)
            </p>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Removal Reason *
              </label>
              <textarea
                rows={3}
                value={removeReason}
                onChange={(e) => setRemoveReason(e.target.value)}
                placeholder="State the reason for removing chapter affiliation..."
                className={`mt-1.5 ${UI.input}`}
              />
            </div>
          </div>
        </AdminModal>

        {/* REVIEW DUPLICATE APPLICATION MODAL */}
        <AdminModal
          open={Boolean(reviewApp)}
          onClose={() => setReviewApp(null)}
          title="Duplicate Application Review"
          subtitle={reviewApp ? `${reviewApp.fullName} — ${reviewApp.pendingFlag?.flagReason}` : ""}
        >
          {reviewApp?.pendingFlag && (
            <div className="space-y-4 text-xs">
              {modalError && (
                <div className="rounded-xl border border-red-700/30 bg-red-50 p-3 text-red-800">
                  {modalError}
                </div>
              )}
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#172E23]/12 bg-[#F5F4EE] p-4 sm:grid-cols-2">
                <div>
                  <p className="font-semibold uppercase text-[#828D6C]">Applicant</p>
                  <p className="mt-1 font-semibold text-[#172E23]">{reviewApp.fullName}</p>
                  <p>{reviewApp.email}</p>
                  <p>{reviewApp.birthDate}</p>
                </div>
                <div>
                  <p className="font-semibold uppercase text-[#828D6C]">Existing Match</p>
                  <p className="mt-1 font-semibold text-[#172E23]">
                    {reviewApp.pendingFlag.matchedMember?.fullName || "—"}
                  </p>
                  <p className="font-mono">
                    {reviewApp.pendingFlag.matchedMember?.membershipNumber || "Pending"}
                  </p>
                  <p>{reviewApp.pendingFlag.matchedMember?.email}</p>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={async () => {
                    setActionLoading(true);
                    try {
                      const res = await fetch("/api/admin/members", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          id: reviewApp.id,
                          action: "confirm_unique",
                          reason: "Confirmed unique from chapter workspace",
                        }),
                      });
                      if (res.ok) {
                        setReviewApp(null);
                        setStatusMsg(`Confirmed ${reviewApp.fullName} as unique.`);
                        loadWorkspace();
                      }
                    } finally {
                      setActionLoading(false);
                    }
                  }}
                  className={UI.btnPrimary}
                >
                  Confirm Unique
                </button>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={async () => {
                    setActionLoading(true);
                    try {
                      const res = await fetch("/api/admin/members", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          id: reviewApp.id,
                          action: "confirm_duplicate",
                          reason: "Confirmed duplicate from chapter workspace",
                        }),
                      });
                      if (res.ok) {
                        setReviewApp(null);
                        setStatusMsg(`Archived ${reviewApp.fullName} as confirmed duplicate.`);
                        loadWorkspace();
                      }
                    } finally {
                      setActionLoading(false);
                    }
                  }}
                  className="rounded-full bg-red-700 px-4 py-2 font-medium text-white hover:bg-red-800"
                >
                  Confirm Duplicate &amp; Archive
                </button>
              </div>
            </div>
          )}
        </AdminModal>
      </div>
    </div>
  );
}
