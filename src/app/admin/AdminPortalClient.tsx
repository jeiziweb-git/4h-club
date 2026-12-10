"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArchiveRestore,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Eye,
  Globe,
  ListChecks,
  Mail,
  Pencil,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from "lucide-react";
import { AdminModal } from "@/components/AdminModal";
import { AdminOrgChartManager } from "@/components/AdminOrgChartManager";
import { AdminOverviewDashboard, type OverviewData } from "@/components/AdminOverviewDashboard";
import {
  BulkIdPrintDialog,
  type PrintableMemberItem,
} from "@/components/admin/BulkIdPrintDialog";
import {
  BulkApproveMembersModal,
} from "@/components/admin/BulkApproveMembersModal";
import { BulkOrientationModal } from "@/components/admin/BulkOrientationModal";
import {
  ContentPhotosManager,
  uploadPendingContentPhotos,
  type PendingContentPhoto,
} from "@/components/admin/ContentPhotosManager";
import { BulkPublicDirectoryDialog } from "@/components/admin/BulkPublicDirectoryDialog";
import { getBulkApprovalEligibility } from "@/lib/member-approval-bulk";
import {
  getBulkOrientationEligibility,
  type BulkOrientationTargetStatus,
} from "@/lib/member-orientation-bulk";
import {
  DeleteMembersConfirmModal,
  type DeleteMemberTarget,
} from "@/components/admin/DeleteMembersConfirmModal";
import {
  MemberActionsDropdown,
  type MemberActionMenuItem,
} from "@/components/admin/MemberActionsDropdown";
import {
  ResendApprovalEmailModal,
  type ResendApprovalEmailTarget,
} from "@/components/admin/ResendApprovalEmailModal";
import { isEligibleForPublicDirectory } from "@/lib/public-directory-eligibility";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { MemberAvatar } from "@/components/ui/MemberAvatar";
import {
  MobileRecordRow,
  MobileSingleRowToolbar,
  type MobileRowActionItem,
} from "@/components/admin/MobileManagementPrimitives";
import { PsgcAddressSelector } from "@/components/ui/PsgcAddressSelector";
import { toast } from "@/components/ui/toast";
import type { IdTemplateConfig } from "@/lib/id-template";
import {
  canApproveMembers,
  canDeleteMembers,
  canDownloadPrintableIds,
} from "@/lib/roles";
import {
  formatAreaHectares,
  formatAreaSqMeters,
  loadFarmBoundaryLocalDraft,
  type FarmBoundaryLocalDraft,
} from "@/lib/farm-boundary";

const DynamicFarmLocationPicker = dynamic(
  () =>
    import("@/components/maps/FarmLocationPicker").then(
      (mod) => mod.FarmLocationPicker
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[360px] items-center justify-center rounded-2xl border border-[#172E23]/12 bg-[#F5F4EE] text-xs text-[#828D6C]">
        Loading interactive map...
      </div>
    ),
  }
);

const DynamicFarmBoundaryEditorModal = dynamic(
  () =>
    import("@/components/maps/FarmBoundaryEditorModal").then(
      (mod) => mod.FarmBoundaryEditorModal
    ),
  { ssr: false }
);
import {
  INTEREST_AREAS,
  SEX_ASSIGNED_AT_BIRTH_OPTIONS,
  normalizeAndValidateResourceUrl,
  RESOURCE_CATEGORIES,
} from "@/lib/validation";
import { UI } from "@/lib/ui";

interface AdminUser {
  adminId: number;
  email: string;
  name: string;
  role: string;
}

type AdminTab =
  | "overview"
  | "members"
  | "events"
  | "articles"
  | "chapters"
  | "org_chart"
  | "farms"
  | "resources"
  | "settings";

interface MatchedMemberSummary {
  id: number;
  membershipNumber: string | null;
  fullName: string;
  birthDate: string;
  email: string;
  contactNumber: string;
  province: string;
  municipality: string;
  barangay: string;
  chapterAffiliationText: string | null;
  approvalStatus: string;
  isRevoked: boolean;
  isArchived: boolean;
}

interface DuplicateFlagSummary {
  id: number;
  severity: string;
  confidenceScore: number;
  flagReason: string;
  matchingFields: string[];
  reviewStatus: string;
  resolutionNotes: string | null;
  createdAt: string;
  matchedMember: MatchedMemberSummary | null;
}

interface MemberRow {
  id: number;
  membershipNumber: string | null;
  fullName: string;
  email: string;
  contactNumber: string;
  birthDate: string;
  province: string;
  municipality: string;
  barangay: string;
  chapterAffiliationText: string | null;
  registrationStatus: string;
  verificationStatus: string;
  approvalStatus: string;
  orientationStatus?: string;
  isRevoked: boolean;
  revocationReason: string | null;
  isArchived: boolean;
  archiveReason: string | null;
  duplicateOfMemberId: number | null;
  pendingFlag: DuplicateFlagSummary | null;
  flags: DuplicateFlagSummary[];
  publicDirectorySlug?: string | null;
  publicDirectoryConsent?: boolean;
  publicDirectoryConsentAt?: string | null;
  publicDirectoryConsentSource?: string | null;
  publicDirectoryConsentBasis?: string | null;
  publicDirectoryWithdrawnAt?: string | null;
  publicDirectorySuppressed?: boolean;
  createdAt: string;
}

interface EventRow {
  id: number;
  title: string;
  summary?: string;
  description?: string;
  eventDate: string;
  location: string;
  province: string;
  category: string;
  isPublished: boolean;
}

interface ArticleRow {
  id: number;
  title: string;
  excerpt?: string;
  content?: string;
  category: string;
  authorName: string;
  isFeatured: boolean;
  isPublished: boolean;
}

interface ChapterRow {
  id: number;
  slug?: string;
  name: string;
  province: string;
  municipality: string;
  barangay?: string | null;
  description?: string;
  coordinatorName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  status: string;
}

interface FarmRow {
  id: number;
  name: string;
  province: string;
  municipality: string;
  ownerDisplayName: string;
  description?: string;
  publicLocationLabel?: string;
  approximateLat?: number | null;
  approximateLng?: number | null;
  productCategories?: string[] | string;
  publicContact?: string | null;
  isPublished: boolean;
  locationConsent: boolean;
}

interface ExternalLinkRow {
  id: number;
  title: string;
  url: string;
  category: string;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
}

interface SettingRow {
  id: number;
  key: string;
  value: string;
}

const EMPTY_EVENT = {
  title: "",
  summary: "",
  description: "",
  eventDate: "",
  location: "",
  province: "",
  category: "training",
  isPublished: true,
};

const EMPTY_ARTICLE = {
  title: "",
  excerpt: "",
  content: "",
  category: "story",
  authorName: "",
  isFeatured: false,
  isPublished: true,
};

const EMPTY_CHAPTER = {
  name: "",
  province: "",
  municipality: "",
  barangay: "",
  description: "",
  coordinatorName: "",
  contactEmail: "",
  contactPhone: "",
  status: "active",
};

const EMPTY_FARM = {
  name: "",
  primaryMemberId: "",
  primaryRelationshipType: "steward",
  chapterId: "",
  ownerDisplayName: "",
  description: "",
  province: "",
  municipality: "",
  publicLocationLabel: "",
  approximateLat: "",
  approximateLng: "",
  selectedLocationLabel: "",
  categoriesText: "",
  publicContact: "",
  locationConsent: true,
  isPublished: true,
};

const EMPTY_LINK = {
  title: "",
  url: "",
  description: "",
  category: RESOURCE_CATEGORIES[0] as string,
  sortOrder: "0",
  isActive: true,
};

const SETTINGS_KEYS = [
  "org_name",
  "org_tagline",
  "hero_headline",
  "hero_subheadline",
  "contact_email",
  "contact_phone",
  "office_address",
  "leadership_name",
  "leadership_role",
  "leadership_message",
] as const;

const DEFAULT_SETTINGS_FORM: Record<string, string> = {
  org_name: "",
  org_tagline: "",
  hero_headline: "",
  hero_subheadline: "",
  contact_email: "",
  contact_phone: "",
  office_address: "",
  leadership_name: "",
  leadership_role: "",
  leadership_message: "",
};

function toDateTimeLocal(value: string): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const TAB_ROUTES: Record<AdminTab, string> = {
  overview: "/admin",
  members: "/admin/members",
  events: "/admin/events",
  articles: "/admin/news",
  chapters: "/admin/chapters",
  org_chart: "/admin/organization",
  farms: "/admin/farms",
  resources: "/admin/resources",
  settings: "/admin/settings",
};

export function AdminPortalClient({
  initialAdmin,
  activeTab = "overview",
}: {
  initialAdmin: AdminUser | null;
  activeTab?: AdminTab;
}) {
  const router = useRouter();
  const admin = initialAdmin;
  const tab = activeTab;
  const setTab = useCallback(
    (nextTab: AdminTab) => {
      router.push(TAB_ROUTES[nextTab]);
    },
    [router]
  );
  const [statusMsg, setStatusMsg] = useState("");

  // Data states
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [memberQuery, setMemberQuery] = useState("");
  const [memberFilter, setMemberFilter] = useState("all");
  const [memberPage, setMemberPage] = useState(1);
  const [memberTotal, setMemberTotal] = useState(0);
  const [selectedMemberIds, setSelectedMemberIds] = useState<number[]>([]);
  const [bulkPrintOpen, setBulkPrintOpen] = useState(false);
  const [bulkPrintLoading, setBulkPrintLoading] = useState(false);
  const [bulkPrintError, setBulkPrintError] = useState("");
  const [bulkPrintItems, setBulkPrintItems] = useState<PrintableMemberItem[]>([]);
  const [bulkPrintTemplate, setBulkPrintTemplate] = useState<IdTemplateConfig | null>(null);
  const [bulkPrintTemplateName, setBulkPrintTemplateName] = useState("Default 4-H ID Layout");
  const [mobileExportOpen, setMobileExportOpen] = useState(false);
  const [bulkDirectoryOpen, setBulkDirectoryOpen] = useState(false);
  const [bulkApproveOpen, setBulkApproveOpen] = useState(false);
  const [bulkOrientationTarget, setBulkOrientationTarget] =
    useState<BulkOrientationTargetStatus | null>(null);
  const [desktopBulkMenuOpen, setDesktopBulkMenuOpen] = useState(false);

  useEffect(() => {
    if (!desktopBulkMenuOpen && !mobileExportOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDesktopBulkMenuOpen(false);
        setMobileExportOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [desktopBulkMenuOpen, mobileExportOpen]);

  const bulkOrientationSummary = useMemo(() => {
    const selectedOnPage = members.filter((m) =>
      selectedMemberIds.includes(m.id),
    );
    const candidates = selectedOnPage.map((m) => ({
      id: m.id,
      fullName: m.fullName,
      approvalStatus: m.approvalStatus,
      isRevoked: m.isRevoked,
      isArchived: m.isArchived,
      orientationStatus: m.orientationStatus ?? "pending",
    }));
    const attendedEligible = candidates.filter(
      (c) => getBulkOrientationEligibility(c, "attended").eligible,
    );
    const pendingEligible = candidates.filter(
      (c) => getBulkOrientationEligibility(c, "pending").eligible,
    );
    return {
      totalSelected: selectedOnPage.length,
      attendedEligible,
      attendedSkippedCount: selectedOnPage.length - attendedEligible.length,
      pendingEligible,
      pendingSkippedCount: selectedOnPage.length - pendingEligible.length,
    };
  }, [members, selectedMemberIds]);

  const bulkApproveSummary = useMemo(() => {
    const selectedOnPage = members.filter((m) =>
      selectedMemberIds.includes(m.id),
    );
    const eligible = selectedOnPage
      .map((m) => ({
        id: m.id,
        fullName: m.fullName,
        approvalStatus: m.approvalStatus,
        isRevoked: m.isRevoked,
        isArchived: m.isArchived,
        pendingFlag: m.pendingFlag ?? null,
      }))
      .filter((m) => getBulkApprovalEligibility(m).eligible);
    return {
      totalSelected: selectedOnPage.length,
      eligible,
      ineligibleCount: selectedOnPage.length - eligible.length,
    };
  }, [members, selectedMemberIds]);

  const handleBulkExport = useCallback(
    async (mode: "selected" | "all_matching") => {
      setBulkPrintOpen(true);
      setBulkPrintLoading(true);
      setBulkPrintError("");
      try {
        const res = await fetch("/api/admin/members/printable-ids", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            mode === "selected"
              ? { mode: "selected", memberIds: selectedMemberIds }
              : { mode: "all_matching", query: memberQuery }
          ),
        });
        const rawText = await res.text();
        let data: {
          error?: string;
          items?: PrintableMemberItem[];
          templateConfig?: IdTemplateConfig;
          activeTemplateName?: string;
        } = {};
        try {
          data = JSON.parse(rawText);
        } catch {
          // Non-JSON response
        }
        if (!res.ok) {
          const msg = data.error || `Request failed (HTTP ${res.status}).`;
          setBulkPrintError(msg);
          setBulkPrintItems([]);
          toast.error(msg);
          return;
        }
        setBulkPrintItems(data.items || []);
        setBulkPrintTemplate(data.templateConfig || null);
        setBulkPrintTemplateName(
          data.activeTemplateName || "Default 4-H ID Layout"
        );
      } catch {
        const msg = "Network error while preparing printable IDs.";
        setBulkPrintError(msg);
        toast.error(msg);
      } finally {
        setBulkPrintLoading(false);
      }
    },
    [memberQuery, selectedMemberIds]
  );

  const [events, setEvents] = useState<EventRow[]>([]);
  const [articles, setArticles] = useState<ArticleRow[]>([]);
  const [chapters, setChapters] = useState<ChapterRow[]>([]);
  const [farms, setFarms] = useState<FarmRow[]>([]);
  const [links, setLinks] = useState<ExternalLinkRow[]>([]);

  // Search filters for list-first views
  const [eventQuery, setEventQuery] = useState("");
  const [articleQuery, setArticleQuery] = useState("");
  const [chapterQuery, setChapterQuery] = useState("");
  const [farmQuery, setFarmQuery] = useState("");
  const [resourceQuery, setResourceQuery] = useState("");

  // Modal & form states
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<number | null>(null);
  const [eventSaving, setEventSaving] = useState(false);
  const [eventError, setEventError] = useState("");
  const [newEvent, setNewEvent] = useState(EMPTY_EVENT);
  const [pendingEventPhotos, setPendingEventPhotos] = useState<
    PendingContentPhoto[]
  >([]);

  const [articleModalOpen, setArticleModalOpen] = useState(false);
  const [editingArticleId, setEditingArticleId] = useState<number | null>(null);
  const [articleSaving, setArticleSaving] = useState(false);
  const [articleError, setArticleError] = useState("");
  const [newArticle, setNewArticle] = useState(EMPTY_ARTICLE);
  const [pendingArticlePhotos, setPendingArticlePhotos] = useState<
    PendingContentPhoto[]
  >([]);

  const [chapterModalOpen, setChapterModalOpen] = useState(false);
  const [editingChapterId, setEditingChapterId] = useState<number | null>(null);
  const [chapterSaving, setChapterSaving] = useState(false);
  const [chapterError, setChapterError] = useState("");
  const [newChapter, setNewChapter] = useState(EMPTY_CHAPTER);

  const [farmModalOpen, setFarmModalOpen] = useState(false);
  const [editingFarmId, setEditingFarmId] = useState<number | null>(null);
  const [farmSaving, setFarmSaving] = useState(false);
  const [farmError, setFarmError] = useState("");
  const [newFarm, setNewFarm] = useState(EMPTY_FARM);
  const [boundaryEditorOpen, setBoundaryEditorOpen] = useState(false);
  const [boundaryDraft, setBoundaryDraft] = useState<FarmBoundaryLocalDraft | null>(null);
  const [farmMemberCandidates, setFarmMemberCandidates] = useState<
    Array<{
      id: number;
      fullName: string;
      membershipNumber: string | null;
      chapterId: number | null;
      chapterName: string | null;
    }>
  >([]);
  const [farmGalleryImages, setFarmGalleryImages] = useState<
    Array<{
      id: number;
      imageKey: string;
      caption: string | null;
      displayOrder: number;
      isCover: boolean;
      url: string | null;
    }>
  >([]);
  const [farmImgFile, setFarmImgFile] = useState<File | null>(null);
  const [farmImgCaption, setFarmImgCaption] = useState("");
  const [farmImgBusy, setFarmImgBusy] = useState(false);

  useEffect(() => {
    if (!farmModalOpen) return;
    let active = true;
    fetch("/api/admin/farms?searchMembers=")
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (active && d?.items) setFarmMemberCandidates(d.items);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [farmModalOpen]);

  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [editingLinkId, setEditingLinkId] = useState<number | null>(null);
  const [linkError, setLinkError] = useState("");
  const [linkSaving, setLinkSaving] = useState(false);
  const [newLink, setNewLink] = useState(EMPTY_LINK);

  // Website Settings form state
  const [settingsDraft, setSettingsDraft] = useState<Record<string, string>>(DEFAULT_SETTINGS_FORM);
  const [savedSettingsSnapshot, setSavedSettingsSnapshot] = useState<Record<string, string>>(
    DEFAULT_SETTINGS_FORM
  );
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Shared Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<{
    label: string;
    endpoint: string;
  } | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const [createMemberOpen, setCreateMemberOpen] = useState(false);
  const [createMemberLoading, setCreateMemberLoading] = useState(false);
  const [createMemberError, setCreateMemberError] = useState("");
  const [archiveReasonFilter, setArchiveReasonFilter] = useState("");
  const [reviewMember, setReviewMember] = useState<MemberRow | null>(null);
  const [revokeMember, setRevokeMember] = useState<MemberRow | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const [memberActionLoading, setMemberActionLoading] = useState(false);
  const [memberActionError, setMemberActionError] = useState("");
  const [deleteTargets, setDeleteTargets] = useState<DeleteMemberTarget[]>([]);
  const [memberDeleteLoading, setMemberDeleteLoading] = useState(false);
  const [memberDeleteError, setMemberDeleteError] = useState("");
  const [resendTarget, setResendTarget] =
    useState<ResendApprovalEmailTarget | null>(null);
  const [newMember, setNewMember] = useState({
    firstName: "",
    middleName: "",
    lastName: "",
    email: "",
    contactNumber: "",
    birthDate: "",
    sexAssignedAtBirth: "",
    interestArea: INTEREST_AREAS[0] as string,
    province: "Oriental Mindoro",
    municipality: "City of Calapan",
    barangay: "",
    provinceCode: "",
    cityCode: "",
    barangayCode: "",
    addressDetails: "",
    manualAddressFallback: false,
    chapterId: "",
    chapterAffiliationText: "",
    emergencyContactName: "",
    emergencyContactNumber: "",
    emergencyContactAddress: "",
    approvalStatus: "pending" as "pending" | "approved" | "declined",
    adminNotes: "",
  });

  useEffect(() => {
    if (!createMemberOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !createMemberLoading) {
        setCreateMemberOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [createMemberOpen, createMemberLoading]);

  const loadTabData = useCallback(async () => {
    if (!admin) return;
    if (tab === "overview") {
      setOverviewLoading(true);
      try {
        const r = await fetch("/api/admin/overview");
        if (r.ok) setOverview(await r.json());
      } finally {
        setOverviewLoading(false);
      }
    } else if (tab === "members") {
      const [mRes, cRes] = await Promise.all([
        fetch(
          `/api/admin/members?q=${encodeURIComponent(memberQuery)}&filter=${memberFilter}&archiveReason=${encodeURIComponent(archiveReasonFilter)}&page=${memberPage}`
        ),
        fetch("/api/admin/chapters"),
      ]);
      if (mRes.ok) {
        const d = await mRes.json();
        setMembers(d.items);
        setMemberTotal(d.total);
      }
      if (cRes.ok) {
        setChapters((await cRes.json()).items);
      }
    } else if (tab === "events") {
      const r = await fetch("/api/admin/events");
      if (r.ok) setEvents((await r.json()).items);
    } else if (tab === "articles") {
      const r = await fetch("/api/admin/articles");
      if (r.ok) setArticles((await r.json()).items);
    } else if (tab === "chapters") {
      const r = await fetch("/api/admin/chapters");
      if (r.ok) setChapters((await r.json()).items);
    } else if (tab === "farms") {
      const r = await fetch("/api/admin/farms");
      if (r.ok) setFarms((await r.json()).items);
    } else if (tab === "resources" || tab === "settings") {
      const r = await fetch("/api/admin/settings");
      if (r.ok) {
        const d = await r.json();
        setLinks(d.links);
        const rows: SettingRow[] = d.settings || [];
        const mapped: Record<string, string> = { ...DEFAULT_SETTINGS_FORM };
        for (const row of rows) {
          mapped[row.key] = row.value;
        }
        setSettingsDraft(mapped);
        setSavedSettingsSnapshot(mapped);
      }
    }
  }, [admin, tab, memberQuery, memberFilter, archiveReasonFilter, memberPage]);

  const isSettingsDirty = useMemo(() => {
    const keys = new Set([
      ...SETTINGS_KEYS,
      ...Object.keys(savedSettingsSnapshot),
      ...Object.keys(settingsDraft),
    ]);
    for (const k of keys) {
      if ((settingsDraft[k] ?? "") !== (savedSettingsSnapshot[k] ?? "")) {
        return true;
      }
    }
    return false;
  }, [settingsDraft, savedSettingsSnapshot]);

  useEffect(() => {
    if (!isSettingsDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isSettingsDirty]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (!active) return;
      await loadTabData();
    };
    void run();
    return () => {
      active = false;
    };
  }, [loadTabData]);

  if (!admin) {
    return null;
  }

  return (
    <>
      {statusMsg && (
          <div className="mb-4 rounded-2xl border border-[#172E23]/20 bg-white px-5 py-3 text-sm font-medium text-[#172E23] shadow-xs">
            {statusMsg}
          </div>
        )}

        {tab === "overview" && (
          <AdminOverviewDashboard
            overview={overview}
            loading={overviewLoading}
            onRefresh={() => {
              void loadTabData();
            }}
            onNavigateTab={(nextTab, options) => {
              if (options?.memberFilter) {
                setMemberFilter(options.memberFilter);
                setMemberPage(1);
              }
              setTab(nextTab);
              setStatusMsg("");
              window.scrollTo({ top: 0, left: 0, behavior: "auto" });
            }}
          />
        )}

        {tab === "members" && (
          <div className="space-y-4 md:space-y-6">
            <MobileSingleRowToolbar
              searchValue={memberQuery}
              onSearchChange={(val) => {
                setMemberQuery(val);
                setMemberPage(1);
              }}
              searchPlaceholder="Search name or 4H-ID..."
              searchAriaLabel="Search members"
              filterTitle="Filter Members"
              hasActiveFilters={memberFilter !== "all" || Boolean(archiveReasonFilter)}
              filterContent={
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#172E23]">
                      Application Status
                    </label>
                    <CustomSelect
                      aria-label="Filter members"
                      value={memberFilter}
                      onValueChange={(val) => {
                        setMemberFilter(val);
                        setMemberPage(1);
                      }}
                      options={[
                        { value: "all", label: "All Applications" },
                        { value: "pending", label: "Pending Approval" },
                        { value: "flagged", label: "Flagged" },
                        { value: "approved", label: "Approved" },
                        { value: "declined", label: "Rejected" },
                        { value: "revoked", label: "Revoked" },
                        { value: "archived", label: "Archived" },
                      ]}
                      className="w-full"
                    />
                  </div>
                  {memberFilter === "archived" && (
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#172E23]">
                        Archive Reason
                      </label>
                      <input
                        type="search"
                        value={archiveReasonFilter}
                        onChange={(e) => {
                          setArchiveReasonFilter(e.target.value);
                          setMemberPage(1);
                        }}
                        placeholder="Filter archive reason..."
                        className={UI.input}
                      />
                    </div>
                  )}
                  {admin && canDownloadPrintableIds(admin.role) && (
                    <button
                      type="button"
                      onClick={() => void handleBulkExport("all_matching")}
                      className={`w-full justify-center ${UI.btnSecondary}`}
                    >
                      <Printer className="h-4 w-4" aria-hidden="true" />
                      Export All Matching Approved IDs
                    </button>
                  )}
                </>
              }
              onCreateClick={() => {
                setCreateMemberError("");
                setCreateMemberOpen(true);
              }}
              createLabel="Create Member"
            />

            <div className="hidden flex-col justify-between gap-3 md:flex sm:flex-row sm:items-center">
              <h1 className="hidden text-2xl font-semibold text-[#172E23] lg:block">
                Membership &amp; Digital ID Records ({memberTotal})
              </h1>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#828D6C]" />
                  <input
                    type="search"
                    value={memberQuery}
                    onChange={(e) => {
                      setMemberQuery(e.target.value);
                      setMemberPage(1);
                    }}
                    placeholder="Search name or 4H-ID..."
                    className={UI.searchInput}
                  />
                </div>
                <CustomSelect
                  aria-label="Filter members"
                  value={memberFilter}
                  onValueChange={(val) => {
                    setMemberFilter(val);
                    setMemberPage(1);
                  }}
                  options={[
                    { value: "all", label: "All Applications" },
                    { value: "pending", label: "Pending Approval" },
                    { value: "flagged", label: "Flagged" },
                    { value: "approved", label: "Approved" },
                    { value: "declined", label: "Rejected" },
                    { value: "revoked", label: "Revoked" },
                    { value: "archived", label: "Archived" },
                  ]}
                  className="min-w-[14rem]"
                />
                {memberFilter === "archived" && (
                  <input
                    type="search"
                    value={archiveReasonFilter}
                    onChange={(e) => {
                      setArchiveReasonFilter(e.target.value);
                      setMemberPage(1);
                    }}
                    placeholder="Filter archive reason..."
                    className={UI.input}
                  />
                )}
                {admin && canDownloadPrintableIds(admin.role) && (
                  <button
                    type="button"
                    onClick={() => void handleBulkExport("all_matching")}
                    title="Download All Matching Approved IDs"
                    aria-label="Export all matching approved IDs"
                    className={UI.btnSecondary}
                  >
                    <Printer className="h-4 w-4" aria-hidden="true" />
                    Export All
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setCreateMemberError("");
                    setCreateMemberOpen(true);
                  }}
                  className={UI.btnPrimary}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Create Member
                </button>
              </div>
            </div>

            {admin && selectedMemberIds.length > 0 && (
              <>
                {/* Mobile Compact Bulk Summary + Actions Trigger */}
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#172E23]/12 bg-white px-3.5 py-2.5 md:hidden">
                  <div className="flex items-center gap-2 text-xs text-[#172E23]">
                    <span className="font-semibold">
                      {selectedMemberIds.length} selected
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMemberIds([]);
                        setMobileExportOpen(false);
                      }}
                      className="text-[#828D6C] underline"
                    >
                      Clear
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileExportOpen(true)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#172E23] px-3.5 text-xs font-semibold text-[#DCEB97]"
                  >
                    <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Bulk Actions</span>
                    <ChevronDown className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                  </button>
                </div>

                {mobileExportOpen && (
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Bulk Member Actions"
                    className="fixed inset-0 z-50 flex items-end justify-center bg-[#172E23]/50 backdrop-blur-[1px] md:hidden"
                    onClick={(e) => {
                      if (e.target === e.currentTarget) setMobileExportOpen(false);
                    }}
                  >
                    <div className="w-full rounded-t-3xl border-t border-[#172E23]/15 bg-[#F5F4EE] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl">
                      <div className="flex items-center justify-between gap-3 border-b border-[#172E23]/12 pb-3">
                        <div>
                          <h2 className="text-sm font-semibold text-[#172E23]">
                            Bulk Actions
                          </h2>
                          <p className="text-[11px] text-[#738269]">
                            {selectedMemberIds.length} member
                            {selectedMemberIds.length === 1 ? "" : "s"} selected
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setMobileExportOpen(false)}
                          aria-label="Close bulk actions menu"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#172E23]"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="mt-4 max-h-[65dvh] space-y-4 overflow-y-auto">
                        <div className="space-y-2">
                          <p className="px-1 text-[11px] font-semibold tracking-wider text-[#738269] uppercase">
                            Membership
                          </p>
                          {canApproveMembers(admin.role) && (
                            <button
                              type="button"
                              disabled={bulkApproveSummary.eligible.length === 0}
                              onClick={() => {
                                setMobileExportOpen(false);
                                setBulkApproveOpen(true);
                              }}
                              className={`w-full justify-center ${UI.btnPrimary}`}
                            >
                              <UserCheck className="h-4 w-4" aria-hidden="true" />
                              Approve Selected Pending Members (
                              {bulkApproveSummary.eligible.length})
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={
                              bulkOrientationSummary.attendedEligible.length === 0
                            }
                            onClick={() => {
                              setMobileExportOpen(false);
                              setBulkOrientationTarget("attended");
                            }}
                            className={`w-full justify-center ${UI.btnSecondary}`}
                          >
                            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                            Mark Orientation as Attended (
                            {bulkOrientationSummary.attendedEligible.length})
                          </button>
                          <button
                            type="button"
                            disabled={
                              bulkOrientationSummary.pendingEligible.length === 0
                            }
                            onClick={() => {
                              setMobileExportOpen(false);
                              setBulkOrientationTarget("pending");
                            }}
                            className={`w-full justify-center ${UI.btnSecondary}`}
                          >
                            <Clock className="h-4 w-4" aria-hidden="true" />
                            Mark Orientation as Pending (
                            {bulkOrientationSummary.pendingEligible.length})
                          </button>
                          {admin.role === "super_admin" && (
                            <button
                              type="button"
                              onClick={() => {
                                setMobileExportOpen(false);
                                setBulkDirectoryOpen(true);
                              }}
                              className={`w-full justify-center ${UI.btnSecondary}`}
                            >
                              <Globe className="h-4 w-4" aria-hidden="true" />
                              Manage Public Directory ({selectedMemberIds.length})
                            </button>
                          )}
                        </div>

                        {canDownloadPrintableIds(admin.role) && (
                          <div className="space-y-2 border-t border-[#172E23]/12 pt-3">
                            <p className="px-1 text-[11px] font-semibold tracking-wider text-[#738269] uppercase">
                              Export
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setMobileExportOpen(false);
                                void handleBulkExport("selected");
                              }}
                              className={`w-full justify-center ${UI.btnSecondary}`}
                            >
                              <Printer className="h-4 w-4" aria-hidden="true" />
                              Download Selected IDs ({selectedMemberIds.length})
                            </button>
                          </div>
                        )}

                        {canDeleteMembers(admin.role) && (
                          <div className="space-y-2 border-t border-[#172E23]/12 pt-3">
                            <p className="px-1 text-[11px] font-semibold tracking-wider text-red-700 uppercase">
                              Danger Zone
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setMobileExportOpen(false);
                                setDeleteTargets(
                                  members
                                    .filter((m) => selectedMemberIds.includes(m.id))
                                    .map((m) => ({
                                      id: m.id,
                                      fullName: m.fullName,
                                      membershipNumber: m.membershipNumber,
                                    }))
                                );
                                setMemberDeleteError("");
                              }}
                              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-red-700/30 bg-red-50 px-4 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                              Delete Selected Members ({selectedMemberIds.length})
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Desktop Contextual Bulk Selection Toolbar */}
                <div className="hidden items-center justify-between gap-3 rounded-2xl border border-[#172E23]/12 bg-white px-4 py-2.5 md:flex">
                  <div className="flex items-center gap-3 text-xs text-[#172E23]">
                    <span className="font-semibold">
                      {selectedMemberIds.length} member
                      {selectedMemberIds.length === 1 ? "" : "s"} selected
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMemberIds([]);
                        setDesktopBulkMenuOpen(false);
                      }}
                      className="text-[#828D6C] underline hover:text-[#172E23]"
                    >
                      Clear selection
                    </button>
                  </div>

                  <div className="relative">
                    <button
                      type="button"
                      aria-haspopup="menu"
                      aria-expanded={desktopBulkMenuOpen}
                      onClick={() => setDesktopBulkMenuOpen((prev) => !prev)}
                      className={UI.btnPrimary}
                    >
                      <ListChecks className="h-4 w-4" aria-hidden="true" />
                      Bulk Actions
                      <ChevronDown className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                    </button>

                    {desktopBulkMenuOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-20"
                          onClick={() => setDesktopBulkMenuOpen(false)}
                        />
                        <div
                          role="menu"
                          aria-label="Bulk Actions"
                          className="absolute right-0 z-30 mt-2 w-80 rounded-2xl border border-[#172E23]/15 bg-white p-2 shadow-xl"
                        >
                          <p className="px-3 py-1 text-[10px] font-semibold tracking-wider text-[#738269] uppercase">
                            Membership
                          </p>
                          {canApproveMembers(admin.role) && (
                            <button
                              type="button"
                              role="menuitem"
                              disabled={bulkApproveSummary.eligible.length === 0}
                              title={
                                bulkApproveSummary.eligible.length === 0
                                  ? "No eligible pending applications selected"
                                  : undefined
                              }
                              onClick={() => {
                                setDesktopBulkMenuOpen(false);
                                setBulkApproveOpen(true);
                              }}
                              className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE] disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              <span className="flex items-center gap-2">
                                <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                                <span>Approve Selected Pending Members</span>
                              </span>
                              <span className="rounded-full bg-[#F5F4EE] px-2 py-0.5 font-mono text-[11px]">
                                {bulkApproveSummary.eligible.length}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            role="menuitem"
                            disabled={
                              bulkOrientationSummary.attendedEligible.length === 0
                            }
                            title={
                              bulkOrientationSummary.attendedEligible.length === 0
                                ? "Requires approved active members with Pending orientation"
                                : undefined
                            }
                            onClick={() => {
                              setDesktopBulkMenuOpen(false);
                              setBulkOrientationTarget("attended");
                            }}
                            className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE] disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <span className="flex items-center gap-2">
                              <ClipboardCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                              <span>Mark Orientation as Attended</span>
                            </span>
                            <span className="rounded-full bg-[#F5F4EE] px-2 py-0.5 font-mono text-[11px]">
                              {bulkOrientationSummary.attendedEligible.length}
                            </span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            disabled={
                              bulkOrientationSummary.pendingEligible.length === 0
                            }
                            title={
                              bulkOrientationSummary.pendingEligible.length === 0
                                ? "Requires approved active members with Attended orientation"
                                : undefined
                            }
                            onClick={() => {
                              setDesktopBulkMenuOpen(false);
                              setBulkOrientationTarget("pending");
                            }}
                            className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE] disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <span className="flex items-center gap-2">
                              <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                              <span>Mark Orientation as Pending</span>
                            </span>
                            <span className="rounded-full bg-[#F5F4EE] px-2 py-0.5 font-mono text-[11px]">
                              {bulkOrientationSummary.pendingEligible.length}
                            </span>
                          </button>
                          {admin.role === "super_admin" && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setDesktopBulkMenuOpen(false);
                                setBulkDirectoryOpen(true);
                              }}
                              className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                            >
                              <span className="flex items-center gap-2">
                                <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
                                <span>Manage Public Directory</span>
                              </span>
                              <span className="rounded-full bg-[#F5F4EE] px-2 py-0.5 font-mono text-[11px]">
                                {selectedMemberIds.length}
                              </span>
                            </button>
                          )}

                          {canDownloadPrintableIds(admin.role) && (
                            <div className="my-1.5 border-t border-[#172E23]/10 pt-1.5">
                              <p className="px-3 py-1 text-[10px] font-semibold tracking-wider text-[#738269] uppercase">
                                Export
                              </p>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setDesktopBulkMenuOpen(false);
                                  void handleBulkExport("selected");
                                }}
                                className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                              >
                                <span className="flex items-center gap-2">
                                  <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
                                  <span>Download Selected IDs</span>
                                </span>
                                <span className="rounded-full bg-[#F5F4EE] px-2 py-0.5 font-mono text-[11px]">
                                  {selectedMemberIds.length}
                                </span>
                              </button>
                            </div>
                          )}

                          {canDeleteMembers(admin.role) && (
                            <div className="my-1.5 border-t border-[#172E23]/10 pt-1.5">
                              <p className="px-3 py-1 text-[10px] font-semibold tracking-wider text-red-700 uppercase">
                                Danger Zone
                              </p>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setDesktopBulkMenuOpen(false);
                                  setMemberDeleteError("");
                                  setDeleteTargets(
                                    members
                                      .filter((m) => selectedMemberIds.includes(m.id))
                                      .map((m) => ({
                                        id: m.id,
                                        fullName: m.fullName,
                                        membershipNumber: m.membershipNumber,
                                      }))
                                  );
                                }}
                                className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-red-700 hover:bg-red-50"
                              >
                                <span className="flex items-center gap-2">
                                  <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                                  <span>Delete Selected Members</span>
                                </span>
                                <span className="rounded-full bg-red-50 px-2 py-0.5 font-mono text-[11px]">
                                  {selectedMemberIds.length}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* Mobile Compact Members List */}
            <div className="divide-y divide-[#172E23]/10 overflow-hidden rounded-2xl border border-[#172E23]/12 bg-white md:hidden">
              {members.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-[#738269]">
                  No member records found.
                </p>
              ) : (
                members.map((m) => {
                  const isPrintableEligible =
                    m.approvalStatus === "approved" &&
                    Boolean(m.membershipNumber) &&
                    !m.isRevoked &&
                    !m.isArchived;

                  const canApprove = Boolean(admin && canApproveMembers(admin.role));
                  const canDelete = Boolean(admin && canDeleteMembers(admin.role));
                  const canResendEmail =
                    admin?.role === "super_admin" &&
                    m.approvalStatus === "approved" &&
                    !m.isRevoked &&
                    !m.isArchived &&
                    Boolean(m.membershipNumber) &&
                    Boolean(m.email);
                  const canRestore =
                    (m.isArchived || m.isRevoked) &&
                    (!m.isRevoked || admin?.role === "super_admin");

                  const approveMember = async () => {
                    setMemberActionLoading(true);
                    try {
                      const res = await fetch("/api/admin/members", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          id: m.id,
                          approvalStatus: "approved",
                        }),
                      });
                      const d = (await res.json()) as {
                        error?: string;
                        item: { fullName: string; membershipNumber: string };
                        emailNotification?: { status?: string };
                      };
                      if (!res.ok) {
                        const msg = d.error || "Unable to approve member.";
                        setStatusMsg(msg);
                        toast.error(msg);
                        return;
                      }
                      const emailStatus = d.emailNotification?.status;
                      const feedback =
                        emailStatus === "accepted"
                          ? `Member approved. Approval email submitted to Brevo. (${d.item.membershipNumber})`
                          : emailStatus === "failed"
                            ? "Member approved, but the notification email failed. You can retry from the Member Profile."
                            : `Approved ${d.item.fullName} — Official ID: ${d.item.membershipNumber}`;
                      setStatusMsg(feedback);
                      if (emailStatus === "failed") {
                        toast.error(feedback);
                      } else {
                        toast.success(feedback);
                      }
                      loadTabData();
                    } finally {
                      setMemberActionLoading(false);
                    }
                  };

                  const rejectMember = async () => {
                    const res = await fetch("/api/admin/members", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        id: m.id,
                        approvalStatus: "declined",
                      }),
                    });
                    if (res.ok) {
                      const msg = `Rejected application for ${m.fullName}`;
                      setStatusMsg(msg);
                      toast.success(msg);
                      loadTabData();
                    }
                  };

                  const toggleOrientation = async () => {
                    const nextOrientation =
                      m.orientationStatus === "attended" ? "pending" : "attended";
                    const res = await fetch("/api/admin/members", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        id: m.id,
                        action: "set_orientation",
                        orientationStatus: nextOrientation,
                      }),
                    });
                    if (res.ok) {
                      const msg = `Updated orientation for ${m.fullName} to ${nextOrientation}`;
                      setStatusMsg(msg);
                      toast.success(msg);
                      loadTabData();
                    }
                  };

                  const restoreMember = async () => {
                    const res = await fetch("/api/admin/members", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        id: m.id,
                        action: "restore",
                      }),
                    });
                    const d = await res.json();
                    if (!res.ok) {
                      const msg = d.error || "Unable to restore record.";
                      setStatusMsg(msg);
                      toast.error(msg);
                      return;
                    }
                    const msg = `Restored ${m.fullName} to Pending review.`;
                    setStatusMsg(msg);
                    toast.success(msg);
                    loadTabData();
                  };

                  const openDeleteModal = () => {
                    setMemberDeleteError("");
                    setDeleteTargets([
                      {
                        id: m.id,
                        fullName: m.fullName,
                        membershipNumber: m.membershipNumber,
                      },
                    ]);
                  };

                  const mobileMenuItems: MobileRowActionItem[] = [
                    {
                      label: "View Profile",
                      tone: "primary",
                      onClick: () => router.push(`/admin/members/${m.id}`),
                    },
                  ];
                  if (m.pendingFlag) {
                    mobileMenuItems.unshift({
                      label: "Review Duplicate",
                      onClick: () => {
                        setMemberActionError("");
                        setReviewMember(m);
                      },
                    });
                  } else if (m.isRevoked || m.isArchived) {
                    if (canRestore) {
                      mobileMenuItems.push({
                        label: "Restore Member",
                        onClick: () => void restoreMember(),
                      });
                    }
                  } else if (m.approvalStatus === "approved") {
                    if (canResendEmail) {
                      mobileMenuItems.push({
                        label: "Resend Approval Email",
                        onClick: () =>
                          setResendTarget({
                            id: m.id,
                            fullName: m.fullName,
                            email: m.email,
                            membershipNumber: m.membershipNumber,
                          }),
                      });
                    }
                    if (canApprove) {
                      mobileMenuItems.push({
                        label:
                          m.orientationStatus === "attended"
                            ? "Unmark Orientation"
                            : "Mark Orientation",
                        onClick: () => void toggleOrientation(),
                      });
                      mobileMenuItems.push({
                        label: "Revoke & Archive",
                        tone: "danger",
                        onClick: () => {
                          setMemberActionError("");
                          setRevokeReason("");
                          setRevokeMember(m);
                        },
                      });
                    }
                  } else if (canApprove) {
                    if (m.approvalStatus === "pending") {
                      mobileMenuItems.push({
                        label: "Reject Application",
                        tone: "danger",
                        onClick: () => void rejectMember(),
                      });
                    }
                    mobileMenuItems.push({
                      label:
                        m.orientationStatus === "attended"
                          ? "Unmark Orientation"
                          : "Mark Orientation",
                      onClick: () => void toggleOrientation(),
                    });
                  }
                  if (canDelete) {
                    mobileMenuItems.push({
                      label: "Delete Member",
                      tone: "danger",
                      onClick: openDeleteModal,
                    });
                  }

                  const mobilePrimaryAction = m.pendingFlag ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMemberActionError("");
                        setReviewMember(m);
                      }}
                      className="rounded-full bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white"
                    >
                      Review Duplicate
                    </button>
                  ) : m.isRevoked || m.isArchived ? (
                    canRestore ? (
                      <button
                        type="button"
                        onClick={() => void restoreMember()}
                        className="rounded-full border border-[#172E23]/25 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#172E23]"
                      >
                        Restore
                      </button>
                    ) : (
                      <Link
                        href={`/admin/members/${m.id}`}
                        className="rounded-full border border-[#172E23]/20 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#172E23]"
                      >
                        View Profile
                      </Link>
                    )
                  ) : m.approvalStatus !== "approved" && canApprove ? (
                    <button
                      type="button"
                      disabled={memberActionLoading}
                      onClick={() => void approveMember()}
                      className="rounded-full bg-[#172E23] px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-60"
                    >
                      Approve
                    </button>
                  ) : (
                    <Link
                      href={`/admin/members/${m.id}`}
                      className="rounded-full border border-[#172E23]/20 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#172E23]"
                    >
                      View Profile
                    </Link>
                  );

                  const badgeLabel = m.isRevoked
                    ? "Pending (Revoked)"
                    : m.isArchived
                      ? "Archived"
                      : m.pendingFlag
                        ? "Flagged"
                        : m.approvalStatus;

                  const isPublicOn = isEligibleForPublicDirectory({
                    approvalStatus: m.approvalStatus,
                    isRevoked: m.isRevoked,
                    isArchived: m.isArchived,
                    birthDate: m.birthDate,
                    publicDirectoryConsent: Boolean(m.publicDirectoryConsent),
                    publicDirectoryConsentAt: m.publicDirectoryConsentAt ?? null,
                    publicDirectoryConsentSource: m.publicDirectoryConsentSource ?? null,
                    publicDirectoryConsentBasis: m.publicDirectoryConsentBasis ?? null,
                    publicDirectoryWithdrawnAt: m.publicDirectoryWithdrawnAt ?? null,
                    publicDirectorySuppressed: Boolean(m.publicDirectorySuppressed),
                    publicDirectorySlug: m.publicDirectorySlug ?? null,
                  });

                  return (
                    <MobileRecordRow
                      key={m.id}
                      checkbox={
                        admin ? (
                          <input
                            type="checkbox"
                            disabled={
                              admin.role !== "super_admin" &&
                              !isPrintableEligible &&
                              !(
                                m.approvalStatus === "approved" &&
                                !m.isRevoked &&
                                !m.isArchived
                              ) &&
                              !(
                                canApproveMembers(admin.role) &&
                                m.approvalStatus === "pending" &&
                                !m.isRevoked &&
                                !m.isArchived
                              )
                            }
                            aria-label={`Select ${m.fullName}`}
                            checked={selectedMemberIds.includes(m.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedMemberIds((prev) =>
                                  prev.includes(m.id) ? prev : [...prev, m.id]
                                );
                              } else {
                                setSelectedMemberIds((prev) =>
                                  prev.filter((id) => id !== m.id)
                                );
                              }
                            }}
                          />
                        ) : undefined
                      }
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
                              : m.pendingFlag
                                ? "bg-amber-100 text-amber-900"
                                : m.approvalStatus === "approved" && !m.isArchived
                                  ? "bg-[#DCEB97] text-[#172E23]"
                                  : "bg-[#F5F4EE] text-[#172E23]"
                          }`}
                        >
                          {badgeLabel}
                        </span>
                      }
                      meta={`${m.membershipNumber ?? "Pending ID"} · ${m.municipality} · Directory: ${isPublicOn ? "ON" : "OFF"}`}
                      primaryAction={mobilePrimaryAction}
                      actions={mobileMenuItems}
                    />
                  );
                })
              )}
            </div>

            <div className="hidden overflow-x-auto rounded-2xl border border-[#172E23]/12 bg-white md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#172E23]/12 bg-[#F5F4EE] text-xs uppercase text-[#828D6C]">
                  <tr>
                    {admin && (
                      <th className="w-10 px-3 py-3">
                        <input
                          type="checkbox"
                          aria-label="Select members on this page"
                          checked={
                            members.length > 0 &&
                            members
                              .filter(
                                (m) =>
                                  admin.role === "super_admin" ||
                                  (m.approvalStatus === "approved" &&
                                    !m.isRevoked &&
                                    !m.isArchived) ||
                                  (canApproveMembers(admin.role) &&
                                    m.approvalStatus === "pending" &&
                                    !m.isRevoked &&
                                    !m.isArchived)
                              )
                              .every((m) => selectedMemberIds.includes(m.id)) &&
                            members.some(
                              (m) =>
                                admin.role === "super_admin" ||
                                (m.approvalStatus === "approved" &&
                                  !m.isRevoked &&
                                  !m.isArchived) ||
                                (canApproveMembers(admin.role) &&
                                  m.approvalStatus === "pending" &&
                                  !m.isRevoked &&
                                  !m.isArchived)
                            )
                          }
                          onChange={(e) => {
                            const eligibleIds = members
                              .filter(
                                (m) =>
                                  admin.role === "super_admin" ||
                                  (m.approvalStatus === "approved" &&
                                    !m.isRevoked &&
                                    !m.isArchived) ||
                                  (canApproveMembers(admin.role) &&
                                    m.approvalStatus === "pending" &&
                                    !m.isRevoked &&
                                    !m.isArchived)
                              )
                              .map((m) => m.id);
                            if (e.target.checked) {
                              setSelectedMemberIds((prev) =>
                                Array.from(new Set([...prev, ...eligibleIds]))
                              );
                            } else {
                              setSelectedMemberIds((prev) =>
                                prev.filter((id) => !eligibleIds.includes(id))
                              );
                            }
                          }}
                        />
                      </th>
                    )}
                    <th className="px-4 py-3">ID Number</th>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#18382B]/10">
                  {members.length === 0 ? (
                    <tr>
                      <td
                        colSpan={admin ? 6 : 5}
                        className="px-4 py-8 text-center text-[#738269]"
                      >
                        No member records found.
                      </td>
                    </tr>
                  ) : (
                    members.map((m) => {
                      const isPrintableEligible =
                        m.approvalStatus === "approved" &&
                        Boolean(m.membershipNumber) &&
                        !m.isRevoked &&
                        !m.isArchived;
                      const isPublicOn = isEligibleForPublicDirectory({
                        approvalStatus: m.approvalStatus,
                        isRevoked: m.isRevoked,
                        isArchived: m.isArchived,
                        birthDate: m.birthDate,
                        publicDirectoryConsent: Boolean(m.publicDirectoryConsent),
                        publicDirectoryConsentAt: m.publicDirectoryConsentAt ?? null,
                        publicDirectoryConsentSource:
                          m.publicDirectoryConsentSource ?? null,
                        publicDirectoryConsentBasis:
                          m.publicDirectoryConsentBasis ?? null,
                        publicDirectoryWithdrawnAt: m.publicDirectoryWithdrawnAt ?? null,
                        publicDirectorySuppressed: Boolean(m.publicDirectorySuppressed),
                        publicDirectorySlug: m.publicDirectorySlug ?? null,
                      });

                      const canApprove = Boolean(admin && canApproveMembers(admin.role));
                      const canDelete = Boolean(admin && canDeleteMembers(admin.role));
                      const canResendEmail =
                        admin?.role === "super_admin" &&
                        m.approvalStatus === "approved" &&
                        !m.isRevoked &&
                        !m.isArchived &&
                        Boolean(m.membershipNumber) &&
                        Boolean(m.email);
                      const canRestore =
                        (m.isArchived || m.isRevoked) &&
                        (!m.isRevoked || admin?.role === "super_admin");

                      const approveMember = async () => {
                        setMemberActionLoading(true);
                        try {
                          const res = await fetch("/api/admin/members", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              id: m.id,
                              approvalStatus: "approved",
                            }),
                          });
                          const d = (await res.json()) as {
                            error?: string;
                            item: { fullName: string; membershipNumber: string };
                            emailNotification?: { status?: string };
                          };
                          if (!res.ok) {
                            const msg = d.error || "Unable to approve member.";
                            setStatusMsg(msg);
                            toast.error(msg);
                            return;
                          }
                          const emailStatus = d.emailNotification?.status;
                          const feedback =
                            emailStatus === "accepted"
                              ? `Member approved. Approval email submitted to Brevo. (${d.item.membershipNumber})`
                              : emailStatus === "failed"
                                ? "Member approved, but the notification email failed. You can retry from the Member Profile."
                                : `Approved ${d.item.fullName} — Official ID: ${d.item.membershipNumber}`;
                          setStatusMsg(feedback);
                          if (emailStatus === "failed") {
                            toast.error(feedback);
                          } else {
                            toast.success(feedback);
                          }
                          loadTabData();
                        } finally {
                          setMemberActionLoading(false);
                        }
                      };

                      const rejectMember = async () => {
                        const res = await fetch("/api/admin/members", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            id: m.id,
                            approvalStatus: "declined",
                          }),
                        });
                        if (res.ok) {
                          const msg = `Rejected application for ${m.fullName}`;
                          setStatusMsg(msg);
                          toast.success(msg);
                          loadTabData();
                        }
                      };

                      const toggleOrientation = async () => {
                        const nextOrientation =
                          m.orientationStatus === "attended"
                            ? "pending"
                            : "attended";
                        const res = await fetch("/api/admin/members", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            id: m.id,
                            action: "set_orientation",
                            orientationStatus: nextOrientation,
                          }),
                        });
                        if (res.ok) {
                          const msg = `Updated orientation for ${m.fullName} to ${nextOrientation}`;
                          setStatusMsg(msg);
                          toast.success(msg);
                          loadTabData();
                        }
                      };

                      const restoreMember = async () => {
                        const res = await fetch("/api/admin/members", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            id: m.id,
                            action: "restore",
                          }),
                        });
                        const d = await res.json();
                        if (!res.ok) {
                          const msg = d.error || "Unable to restore record.";
                          setStatusMsg(msg);
                          toast.error(msg);
                          return;
                        }
                        const msg = `Restored ${m.fullName} to Pending review.`;
                        setStatusMsg(msg);
                        toast.success(msg);
                        loadTabData();
                      };

                      const menuItems: MemberActionMenuItem[] = [];
                      if (m.pendingFlag) {
                        menuItems.push({
                          id: "review-dup",
                          label: "Review Duplicate",
                          icon: <ShieldAlert className="h-3.5 w-3.5" />,
                          onSelect: () => {
                            setMemberActionError("");
                            setReviewMember(m);
                          },
                        });
                        menuItems.push({
                          id: "view-profile",
                          label: "View Profile",
                          icon: <Eye className="h-3.5 w-3.5" />,
                          onSelect: () => router.push(`/admin/members/${m.id}`),
                        });
                      } else if (m.isRevoked || m.isArchived) {
                        menuItems.push({
                          id: "view-profile",
                          label: "View Profile",
                          icon: <Eye className="h-3.5 w-3.5" />,
                          onSelect: () => router.push(`/admin/members/${m.id}`),
                        });
                        if (canRestore) {
                          menuItems.push({
                            id: "restore",
                            label: "Restore Member",
                            icon: <ArchiveRestore className="h-3.5 w-3.5" />,
                            onSelect: () => void restoreMember(),
                          });
                        }
                      } else if (m.approvalStatus === "approved") {
                        menuItems.push({
                          id: "view-profile",
                          label: "View Profile",
                          icon: <Eye className="h-3.5 w-3.5" />,
                          onSelect: () => router.push(`/admin/members/${m.id}`),
                        });
                        if (canResendEmail) {
                          menuItems.push({
                            id: "resend-email",
                            label: "Resend Approval Email",
                            icon: <Mail className="h-3.5 w-3.5" />,
                            onSelect: () =>
                              setResendTarget({
                                id: m.id,
                                fullName: m.fullName,
                                email: m.email,
                                membershipNumber: m.membershipNumber,
                              }),
                          });
                        }
                        if (canApprove) {
                          menuItems.push({
                            id: "orientation",
                            label:
                              m.orientationStatus === "attended"
                                ? "Unmark Orientation"
                                : "Mark Orientation",
                            icon: <UserCheck className="h-3.5 w-3.5" />,
                            onSelect: () => void toggleOrientation(),
                          });
                          menuItems.push({
                            id: "revoke",
                            label: "Revoke & Archive",
                            icon: <ShieldAlert className="h-3.5 w-3.5" />,
                            tone: "danger",
                            dividerBefore: true,
                            onSelect: () => {
                              setMemberActionError("");
                              setRevokeReason("");
                              setRevokeMember(m);
                            },
                          });
                        }
                      } else {
                        menuItems.push({
                          id: "view-profile",
                          label: "View Profile",
                          icon: <Eye className="h-3.5 w-3.5" />,
                          onSelect: () => router.push(`/admin/members/${m.id}`),
                        });
                        if (canApprove) {
                          menuItems.push({
                            id: "orientation",
                            label:
                              m.orientationStatus === "attended"
                                ? "Unmark Orientation"
                                : "Mark Orientation",
                            icon: <UserCheck className="h-3.5 w-3.5" />,
                            onSelect: () => void toggleOrientation(),
                          });
                          if (m.approvalStatus === "pending") {
                            menuItems.push({
                              id: "reject",
                              label: "Reject Application",
                              icon: <XCircle className="h-3.5 w-3.5" />,
                              tone: "danger",
                              dividerBefore: true,
                              onSelect: () => void rejectMember(),
                            });
                          }
                        }
                      }

                      if (canDelete) {
                        const hasDestructiveAbove = menuItems.some(
                          (item) => item.tone === "danger"
                        );
                        menuItems.push({
                          id: "delete",
                          label: "Delete Member",
                          icon: <Trash2 className="h-3.5 w-3.5" />,
                          tone: "danger",
                          dividerBefore: !hasDestructiveAbove,
                          onSelect: () => {
                            setMemberDeleteError("");
                            setDeleteTargets([
                              {
                                id: m.id,
                                fullName: m.fullName,
                                membershipNumber: m.membershipNumber,
                              },
                            ]);
                          },
                        });
                      }

                      return (
                      <tr key={m.id} className="hover:bg-[#F5F4EE]/45">
                        {admin && (
                          <td className="px-3 py-3">
                            <input
                              type="checkbox"
                              disabled={
                                admin.role !== "super_admin" &&
                                !isPrintableEligible &&
                                !(
                                  m.approvalStatus === "approved" &&
                                  !m.isRevoked &&
                                  !m.isArchived
                                ) &&
                                !(
                                  canApproveMembers(admin.role) &&
                                  m.approvalStatus === "pending" &&
                                  !m.isRevoked &&
                                  !m.isArchived
                                )
                              }
                              aria-label={`Select ${m.fullName}`}
                              checked={selectedMemberIds.includes(m.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedMemberIds((prev) =>
                                    prev.includes(m.id) ? prev : [...prev, m.id]
                                  );
                                } else {
                                  setSelectedMemberIds((prev) =>
                                    prev.filter((id) => id !== m.id)
                                  );
                                }
                              }}
                            />
                          </td>
                        )}
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#172E23]">
                          {m.membershipNumber ?? (
                            <span className="font-sans text-xs font-medium text-[#828D6C]">
                              Not Assigned
                            </span>
                          )}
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
                              <div className="font-medium text-[#172E23] group-hover:underline">
                                {m.fullName}
                              </div>
                              <div className="text-xs text-[#828D6C]">{m.email}</div>
                            </div>
                          </Link>
                          {m.pendingFlag && (
                            <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-900">
                              Flagged: {m.pendingFlag.flagReason}
                            </div>
                          )}
                          {m.isArchived && m.archiveReason && (
                            <div className="mt-1 text-[11px] text-[#828D6C]">
                              Archive: {m.archiveReason}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {m.municipality}, {m.province}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="flex flex-wrap gap-1.5">
                            {m.isRevoked ? (
                              <span className="inline-flex rounded-full bg-red-100 px-2.5 py-0.5 font-medium text-red-800">
                                Pending (Revoked)
                              </span>
                            ) : (
                              <span className="inline-flex rounded-full bg-[#F5F4EE] px-2.5 py-0.5 font-medium capitalize text-[#172E23]">
                                {m.approvalStatus}
                              </span>
                            )}
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 font-medium capitalize ${
                                m.orientationStatus === "attended"
                                  ? "bg-[#DCEB97] text-[#172E23]"
                                  : "bg-[#F5F4EE] text-[#828D6C]"
                              }`}
                            >
                              Orientation: {m.orientationStatus || "pending"}
                            </span>
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 font-medium ${
                                isPublicOn
                                  ? "bg-[#DCEB97]/70 text-[#172E23]"
                                  : "bg-[#F5F4EE] text-[#828D6C]"
                              }`}
                            >
                              Directory: {isPublicOn ? "ON" : "OFF"}
                            </span>
                            {m.isArchived && !m.isRevoked && (
                              <span className="inline-flex rounded-full bg-[#202520]/10 px-2.5 py-0.5 font-medium text-[#202520]">
                                Archived
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            {m.pendingFlag ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setMemberActionError("");
                                  setReviewMember(m);
                                }}
                                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-amber-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-amber-700"
                              >
                                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                                Review Duplicate
                              </button>
                            ) : m.isRevoked || m.isArchived ? (
                              canRestore ? (
                                <button
                                  type="button"
                                  onClick={() => void restoreMember()}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#172E23]/25 bg-white px-3.5 text-xs font-medium text-[#172E23] transition-colors hover:bg-[#F5F4EE]"
                                >
                                  <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                                  Restore
                                </button>
                              ) : (
                                <Link
                                  href={`/admin/members/${m.id}`}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#172E23]/20 bg-white px-3.5 text-xs font-medium text-[#172E23] transition-colors hover:bg-[#F5F4EE]"
                                >
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  View Profile
                                </Link>
                              )
                            ) : m.approvalStatus !== "approved" && canApprove ? (
                              <button
                                type="button"
                                disabled={memberActionLoading}
                                onClick={() => void approveMember()}
                                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#172E23] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#202520] disabled:opacity-60"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Approve
                              </button>
                            ) : (
                              <Link
                                href={`/admin/members/${m.id}`}
                                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#172E23]/20 bg-white px-3.5 text-xs font-medium text-[#172E23] transition-colors hover:bg-[#F5F4EE]"
                              >
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                View Profile
                              </Link>
                            )}
                            <MemberActionsDropdown
                              recordTitle={m.fullName}
                              items={menuItems}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <BulkIdPrintDialog
              open={bulkPrintOpen}
              onClose={() => setBulkPrintOpen(false)}
              loading={bulkPrintLoading}
              error={bulkPrintError}
              items={bulkPrintItems}
              templateConfig={bulkPrintTemplate}
              activeTemplateName={bulkPrintTemplateName}
            />

            <BulkPublicDirectoryDialog
              open={bulkDirectoryOpen}
              onClose={() => setBulkDirectoryOpen(false)}
              selectedMembers={members
                .filter((m) => selectedMemberIds.includes(m.id))
                .map((m) => ({
                  id: m.id,
                  fullName: m.fullName,
                  membershipNumber: m.membershipNumber,
                  approvalStatus: m.approvalStatus,
                  isRevoked: m.isRevoked,
                  isArchived: m.isArchived,
                  birthDate: m.birthDate,
                  publicDirectoryConsent: Boolean(m.publicDirectoryConsent),
                  publicDirectoryConsentAt: m.publicDirectoryConsentAt ?? null,
                  publicDirectoryConsentSource: m.publicDirectoryConsentSource ?? null,
                  publicDirectoryConsentBasis: m.publicDirectoryConsentBasis ?? null,
                  publicDirectoryWithdrawnAt: m.publicDirectoryWithdrawnAt ?? null,
                  publicDirectorySuppressed: Boolean(m.publicDirectorySuppressed),
                  publicDirectorySlug: m.publicDirectorySlug ?? null,
                }))}
              onCompleted={async () => {
                await loadTabData();
              }}
            />

            <BulkApproveMembersModal
              open={bulkApproveOpen}
              totalSelected={bulkApproveSummary.totalSelected}
              eligibleMembers={bulkApproveSummary.eligible}
              ineligibleCount={bulkApproveSummary.ineligibleCount}
              onClose={() => setBulkApproveOpen(false)}
              onCompleted={async (processedIds) => {
                setSelectedMemberIds((prev) =>
                  prev.filter((id) => !processedIds.includes(id)),
                );
                await loadTabData();
              }}
            />

            <BulkOrientationModal
              open={bulkOrientationTarget !== null}
              targetStatus={bulkOrientationTarget ?? "attended"}
              totalSelected={bulkOrientationSummary.totalSelected}
              eligibleMembers={
                bulkOrientationTarget === "pending"
                  ? bulkOrientationSummary.pendingEligible
                  : bulkOrientationSummary.attendedEligible
              }
              skippedCount={
                bulkOrientationTarget === "pending"
                  ? bulkOrientationSummary.pendingSkippedCount
                  : bulkOrientationSummary.attendedSkippedCount
              }
              onClose={() => setBulkOrientationTarget(null)}
              onCompleted={async (processedIds) => {
                setSelectedMemberIds((prev) =>
                  prev.filter((id) => !processedIds.includes(id)),
                );
                await loadTabData();
              }}
            />

            {/* Side-by-Side Duplicate Comparison Modal */}
            {reviewMember && reviewMember.pendingFlag && (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="dup-review-title"
                className="fixed inset-0 z-50 flex items-center justify-center bg-[#172E23]/50 p-4 backdrop-blur-[1px]"
              >
                <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#172E23]/15 bg-white p-6 shadow-xl sm:p-8">
                  <div className="flex items-start justify-between gap-4 border-b border-[#172E23]/12 pb-4">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-800">
                        Duplicate Review &middot; {reviewMember.pendingFlag.confidenceScore}%
                        Confidence
                      </p>
                      <h2
                        id="dup-review-title"
                        className="mt-1 text-xl font-semibold text-[#172E23]"
                      >
                        Compare Member Records
                      </h2>
                      <p className="mt-1 text-xs text-[#202520]/75">
                        Reason: {reviewMember.pendingFlag.flagReason}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReviewMember(null)}
                      aria-label="Close review modal"
                      className="rounded-full p-1.5 text-[#172E23]/70 hover:bg-[#F5F4EE]"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  {memberActionError && (
                    <div
                      role="alert"
                      className="mt-4 rounded-xl border border-red-700/30 bg-red-50 p-3 text-sm text-red-800"
                    >
                      {memberActionError}
                    </div>
                  )}

                  <div className="mt-5 overflow-x-auto rounded-2xl border border-[#172E23]/12">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#172E23]/12 bg-[#F5F4EE] text-xs uppercase text-[#828D6C]">
                        <tr>
                          <th className="px-4 py-3">Field</th>
                          <th className="px-4 py-3">Existing Member</th>
                          <th className="px-4 py-3">Flagged Application</th>
                          <th className="px-4 py-3">Comparison</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#172E23]/10 text-xs">
                        {[
                          {
                            label: "Membership ID",
                            left: reviewMember.pendingFlag.matchedMember?.membershipNumber ?? "-",
                            right: reviewMember.membershipNumber ?? "Pending Review",
                          },
                          {
                            label: "Full Name",
                            left: reviewMember.pendingFlag.matchedMember?.fullName ?? "-",
                            right: reviewMember.fullName,
                          },
                          {
                            label: "Date of Birth",
                            left: reviewMember.pendingFlag.matchedMember?.birthDate ?? "-",
                            right: reviewMember.birthDate,
                          },
                          {
                            label: "Email",
                            left: reviewMember.pendingFlag.matchedMember?.email ?? "-",
                            right: reviewMember.email,
                          },
                          {
                            label: "Contact Number",
                            left: reviewMember.pendingFlag.matchedMember?.contactNumber ?? "-",
                            right: reviewMember.contactNumber,
                          },
                          {
                            label: "Location",
                            left: reviewMember.pendingFlag.matchedMember
                              ? `${reviewMember.pendingFlag.matchedMember.barangay}, ${reviewMember.pendingFlag.matchedMember.municipality}, ${reviewMember.pendingFlag.matchedMember.province}`
                              : "-",
                            right: `${reviewMember.barangay}, ${reviewMember.municipality}, ${reviewMember.province}`,
                          },
                          {
                            label: "Approval Status",
                            left: reviewMember.pendingFlag.matchedMember?.approvalStatus ?? "-",
                            right: reviewMember.approvalStatus,
                          },
                        ].map((row) => {
                          const lNorm = row.left.trim().toLowerCase();
                          const rNorm = row.right.trim().toLowerCase();
                          const statusLabel =
                            lNorm === "-" || rNorm === "-"
                              ? "Missing"
                              : lNorm === rNorm
                                ? "Exact Match"
                                : reviewMember.pendingFlag?.matchingFields.some((f) =>
                                      f.toLowerCase().includes(row.label.toLowerCase().split(" ")[0])
                                    )
                                  ? "Similar"
                                  : "Different";
                          return (
                            <tr key={row.label}>
                              <td className="px-4 py-2.5 font-medium text-[#172E23]">
                                {row.label}
                              </td>
                              <td className="px-4 py-2.5">{row.left}</td>
                              <td className="px-4 py-2.5">{row.right}</td>
                              <td className="px-4 py-2.5">
                                <span
                                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                                    statusLabel === "Exact Match"
                                      ? "bg-amber-100 text-amber-900"
                                      : statusLabel === "Similar"
                                        ? "bg-[#DCEB97] text-[#172E23]"
                                        : "bg-[#F5F4EE] text-[#202520]/70"
                                  }`}
                                >
                                  {statusLabel}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-6 flex flex-wrap justify-end gap-2.5 border-t border-[#172E23]/12 pt-5">
                    <button
                      type="button"
                      disabled={memberActionLoading}
                      onClick={async () => {
                        setMemberActionLoading(true);
                        setMemberActionError("");
                        try {
                          const res = await fetch("/api/admin/members", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              id: reviewMember.id,
                              action: "dismiss_flag",
                            }),
                          });
                          const d = await res.json();
                          if (!res.ok) {
                            setMemberActionError(d.error || "Failed to dismiss flag.");
                            return;
                          }
                          setReviewMember(null);
                          setStatusMsg("Flag dismissed. Application is ready for approval.");
                          loadTabData();
                        } finally {
                          setMemberActionLoading(false);
                        }
                      }}
                      className={UI.btnSecondary}
                    >
                      Dismiss Flag
                    </button>
                    <button
                      type="button"
                      disabled={memberActionLoading}
                      onClick={async () => {
                        setMemberActionLoading(true);
                        setMemberActionError("");
                        try {
                          const res = await fetch("/api/admin/members", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              id: reviewMember.id,
                              action: "confirm_duplicate",
                            }),
                          });
                          const d = await res.json();
                          if (!res.ok) {
                            setMemberActionError(d.error || "Failed to confirm duplicate.");
                            return;
                          }
                          setReviewMember(null);
                          setStatusMsg(
                            `Confirmed duplicate for ${reviewMember.fullName} and archived.`
                          );
                          loadTabData();
                        } finally {
                          setMemberActionLoading(false);
                        }
                      }}
                      className="inline-flex h-11 items-center justify-center rounded-full border border-red-700/30 bg-red-50 px-6 text-sm font-semibold text-red-800 hover:bg-red-100"
                    >
                      Confirm Duplicate &amp; Archive
                    </button>
                    <button
                      type="button"
                      disabled={memberActionLoading}
                      onClick={async () => {
                        setMemberActionLoading(true);
                        setMemberActionError("");
                        try {
                          const res = await fetch("/api/admin/members", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              id: reviewMember.id,
                              action: "confirm_unique",
                            }),
                          });
                          const d = await res.json();
                          if (!res.ok) {
                            setMemberActionError(d.error || "Failed to confirm unique.");
                            return;
                          }
                          setReviewMember(null);
                          setStatusMsg(
                            `Confirmed unique person for ${reviewMember.fullName}. Ready for approval.`
                          );
                          loadTabData();
                        } finally {
                          setMemberActionLoading(false);
                        }
                      }}
                      className={UI.btnPrimary}
                    >
                      Confirm Unique
                    </button>
                  </div>
                </div>
              </div>
            )}

            <ResendApprovalEmailModal
              target={resendTarget}
              onClose={() => setResendTarget(null)}
              onComplete={loadTabData}
            />

            <DeleteMembersConfirmModal
              open={deleteTargets.length > 0}
              onClose={() => setDeleteTargets([])}
              targets={deleteTargets}
              loading={memberDeleteLoading}
              error={memberDeleteError}
              onConfirm={async () => {
                if (deleteTargets.length === 0) return;
                setMemberDeleteLoading(true);
                setMemberDeleteError("");
                const isSingle = deleteTargets.length === 1;
                try {
                  const res = await fetch(
                    isSingle
                      ? `/api/admin/members/${deleteTargets[0].id}`
                      : "/api/admin/members",
                    {
                      method: "DELETE",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(
                        isSingle
                          ? { confirmation: "DELETE" }
                          : {
                              memberIds: deleteTargets.map((t) => t.id),
                              confirmation: "DELETE",
                            }
                      ),
                    }
                  );
                  const data = (await res.json().catch(() => ({}))) as {
                    error?: string;
                    deletedCount?: number;
                    deletedMemberIds?: number[];
                    missingMemberIds?: number[];
                    orphanedFiles?: string[];
                  };
                  if (!res.ok) {
                    const msg = data.error || "Failed to delete member(s).";
                    setMemberDeleteError(msg);
                    toast.error(msg);
                    return;
                  }
                  const deletedIds = new Set(
                    data.deletedMemberIds ?? deleteTargets.map((t) => t.id)
                  );
                  setSelectedMemberIds((prev) =>
                    prev.filter((id) => !deletedIds.has(id))
                  );
                  const count = data.deletedCount ?? deletedIds.size;
                  const missingCount = data.missingMemberIds?.length ?? 0;
                  const orphanCount = data.orphanedFiles?.length ?? 0;

                  const summaryParts = [
                    `Permanently deleted ${count} member${count === 1 ? "" : "s"}.`,
                  ];
                  if (missingCount > 0) {
                    summaryParts.push(`${missingCount} already removed.`);
                  }
                  if (orphanCount > 0) {
                    summaryParts.push(
                      `${orphanCount} storage file(s) flagged for later cleanup.`
                    );
                  }
                  const summary = summaryParts.join(" ");
                  setStatusMsg(summary);
                  toast.success(summary);
                  setDeleteTargets([]);
                  loadTabData();
                } catch {
                  const msg = "Network error while deleting member(s).";
                  setMemberDeleteError(msg);
                  toast.error(msg);
                } finally {
                  setMemberDeleteLoading(false);
                }
              }}
            />

            {/* Revoke & Archive Confirmation Modal */}
            {revokeMember && (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="revoke-modal-title"
                className="fixed inset-0 z-50 flex items-center justify-center bg-[#172E23]/50 p-4 backdrop-blur-[1px]"
              >
                <div className="w-full max-w-md rounded-2xl border border-[#172E23]/15 bg-white p-6 shadow-xl">
                  <h2 id="revoke-modal-title" className="text-lg font-semibold text-[#172E23]">
                    Revoke &amp; Archive Membership
                  </h2>
                  <p className="mt-2 text-sm text-[#202520]/80">
                    Revoking <strong>{revokeMember.fullName}</strong> (
                    <span className="font-mono">{revokeMember.membershipNumber}</span>) marks
                    their Digital ID as inactive and archives this record.
                  </p>

                  {memberActionError && (
                    <div
                      role="alert"
                      className="mt-4 rounded-xl border border-red-700/30 bg-red-50 p-3 text-sm text-red-800"
                    >
                      {memberActionError}
                    </div>
                  )}

                  <div className="mt-4">
                    <label
                      htmlFor="revoke-reason"
                      className="block text-sm font-medium text-[#172E23]"
                    >
                      Revocation Reason <span className="text-red-700">*</span>
                    </label>
                    <textarea
                      id="revoke-reason"
                      rows={3}
                      required
                      value={revokeReason}
                      onChange={(e) => setRevokeReason(e.target.value)}
                      placeholder="e.g., Confirmed duplicate of active member 4H-20261128001"
                      className={`mt-1.5 ${UI.textarea}`}
                    />
                  </div>

                  <div className="mt-6 flex justify-end gap-2.5">
                    <button
                      type="button"
                      disabled={memberActionLoading}
                      onClick={() => setRevokeMember(null)}
                      className={UI.btnSecondary}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={memberActionLoading}
                      onClick={async () => {
                        if (revokeReason.trim().length < 3) {
                          setMemberActionError("Please enter a revocation reason.");
                          return;
                        }
                        setMemberActionLoading(true);
                        setMemberActionError("");
                        try {
                          const res = await fetch("/api/admin/members", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              id: revokeMember.id,
                              action: "revoke_and_archive",
                              reason: revokeReason,
                            }),
                          });
                          const d = await res.json();
                          if (!res.ok) {
                            setMemberActionError(d.error || "Failed to revoke membership.");
                            return;
                          }
                          setRevokeMember(null);
                          setStatusMsg(
                            `Revoked and archived ${revokeMember.membershipNumber ?? revokeMember.fullName}.`
                          );
                          loadTabData();
                        } finally {
                          setMemberActionLoading(false);
                        }
                      }}
                      className="inline-flex h-11 items-center justify-center rounded-full bg-red-700 px-6 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                    >
                      {memberActionLoading ? "Revoking..." : "Confirm Revoke & Archive"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {createMemberOpen && (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="create-member-title"
                className="fixed inset-0 z-50 flex items-center justify-center bg-[#172E23]/50 p-4 backdrop-blur-[1px]"
              >
                <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#172E23]/15 bg-white p-6 shadow-xl sm:p-8">
                  <div className="flex items-start justify-between gap-4 border-b border-[#172E23]/12 pb-4">
                    <div>
                      <h2
                        id="create-member-title"
                        className="text-xl font-semibold text-[#172E23]"
                      >
                        Create Member Record
                      </h2>
                      <p className="mt-1 text-xs text-[#202520]/65">
                        A unique 4H membership number will be generated automatically upon
                        creation.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={createMemberLoading}
                      onClick={() => setCreateMemberOpen(false)}
                      aria-label="Close modal"
                      className="rounded-full p-1.5 text-[#172E23]/70 hover:bg-[#F5F4EE]"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  {createMemberError && (
                    <div
                      role="alert"
                      className="mt-4 rounded-xl border border-red-700/30 bg-red-50 p-3.5 text-sm text-red-800"
                    >
                      {createMemberError}
                    </div>
                  )}

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (createMemberLoading) return;
                      setCreateMemberLoading(true);
                      setCreateMemberError("");
                      try {
                        const res = await fetch("/api/admin/members", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            ...newMember,
                            chapterId: newMember.chapterId
                              ? Number(newMember.chapterId)
                              : null,
                            sexAssignedAtBirth: newMember.sexAssignedAtBirth || null,
                            emergencyContactName: newMember.emergencyContactName || null,
                            emergencyContactNumber: newMember.emergencyContactNumber || null,
                            emergencyContactAddress: newMember.emergencyContactAddress || null,
                          }),
                        });
                        const data = await res.json();
                        if (!res.ok) {
                          setCreateMemberError(
                            data.error || "Unable to create member record."
                          );
                          return;
                        }
                        setCreateMemberOpen(false);
                        setNewMember({
                          firstName: "",
                          middleName: "",
                          lastName: "",
                          email: "",
                          contactNumber: "",
                          birthDate: "",
                          sexAssignedAtBirth: "",
                          interestArea: INTEREST_AREAS[0] as string,
                          province: "Oriental Mindoro",
                          municipality: "City of Calapan",
                          barangay: "",
                          provinceCode: "",
                          cityCode: "",
                          barangayCode: "",
                          addressDetails: "",
                          manualAddressFallback: false,
                          chapterId: "",
                          chapterAffiliationText: "",
                          emergencyContactName: "",
                          emergencyContactNumber: "",
                          emergencyContactAddress: "",
                          approvalStatus: "pending",
                          adminNotes: "",
                        });
                        setStatusMsg(
                          data.item.membershipNumber
                            ? `Created & approved ${data.item.fullName} (${data.item.membershipNumber}).`
                            : `Created pending application for ${data.item.fullName} (ID assigned upon approval).`
                        );
                        await loadTabData();
                      } catch {
                        setCreateMemberError("Network error while creating member.");
                      } finally {
                        setCreateMemberLoading(false);
                      }
                    }}
                    className="mt-5 space-y-6"
                  >
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#828D6C]">
                        Personal Information
                      </h3>
                      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="admin-m-first-name"
                            className="block text-sm font-medium text-[#172E23]"
                          >
                            First Name <span className="text-red-700">*</span>
                          </label>
                          <input
                            id="admin-m-first-name"
                            type="text"
                            required
                            value={newMember.firstName}
                            onChange={(e) =>
                              setNewMember({ ...newMember, firstName: e.target.value })
                            }
                            className={`mt-1.5 ${UI.input}`}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="admin-m-middle-name"
                            className="block text-sm font-medium text-[#172E23]"
                          >
                            Middle Name
                          </label>
                          <input
                            id="admin-m-middle-name"
                            type="text"
                            value={newMember.middleName}
                            onChange={(e) =>
                              setNewMember({ ...newMember, middleName: e.target.value })
                            }
                            placeholder="Optional"
                            className={`mt-1.5 ${UI.input}`}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="admin-m-last-name"
                            className="block text-sm font-medium text-[#172E23]"
                          >
                            Last Name <span className="text-red-700">*</span>
                          </label>
                          <input
                            id="admin-m-last-name"
                            type="text"
                            required
                            value={newMember.lastName}
                            onChange={(e) =>
                              setNewMember({ ...newMember, lastName: e.target.value })
                            }
                            className={`mt-1.5 ${UI.input}`}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="admin-m-sex"
                            className="block text-sm font-medium text-[#172E23]"
                          >
                            Sex Assigned at Birth
                          </label>
                          <CustomSelect
                            id="admin-m-sex"
                            aria-label="Sex Assigned at Birth"
                            value={newMember.sexAssignedAtBirth}
                            onValueChange={(val) =>
                              setNewMember({ ...newMember, sexAssignedAtBirth: val })
                            }
                            options={[
                              { value: "", label: "Optional — Select" },
                              ...SEX_ASSIGNED_AT_BIRTH_OPTIONS.map((opt) => ({
                                value: opt,
                                label: opt,
                              })),
                            ]}
                            className="mt-1.5 w-full"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="admin-m-email"
                            className="block text-sm font-medium text-[#172E23]"
                          >
                            Email Address <span className="text-red-700">*</span>
                          </label>
                          <input
                            id="admin-m-email"
                            type="email"
                            required
                            value={newMember.email}
                            onChange={(e) =>
                              setNewMember({ ...newMember, email: e.target.value })
                            }
                            className={`mt-1.5 ${UI.input}`}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="admin-m-phone"
                            className="block text-sm font-medium text-[#172E23]"
                          >
                            Contact Number <span className="text-red-700">*</span>
                          </label>
                          <input
                            id="admin-m-phone"
                            type="tel"
                            required
                            value={newMember.contactNumber}
                            onChange={(e) =>
                              setNewMember({ ...newMember, contactNumber: e.target.value })
                            }
                            className={`mt-1.5 ${UI.input}`}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="admin-m-dob"
                            className="block text-sm font-medium text-[#172E23]"
                          >
                            Date of Birth <span className="text-red-700">*</span>
                          </label>
                          <input
                            id="admin-m-dob"
                            type="date"
                            required
                            value={newMember.birthDate}
                            onChange={(e) =>
                              setNewMember({ ...newMember, birthDate: e.target.value })
                            }
                            className={`mt-1.5 ${UI.input}`}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="admin-m-interest"
                            className="block text-sm font-medium text-[#172E23]"
                          >
                            Primary Interest Area <span className="text-red-700">*</span>
                          </label>
                          <CustomSelect
                            id="admin-m-interest"
                            aria-label="Primary Interest Area"
                            required
                            value={newMember.interestArea}
                            onValueChange={(val) =>
                              setNewMember({ ...newMember, interestArea: val })
                            }
                            options={INTEREST_AREAS.map((area) => ({
                              value: area,
                              label: area,
                            }))}
                            className="mt-1.5 w-full"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#828D6C]">
                        Location &amp; Chapter Affiliation
                      </h3>
                      <div className="mt-3">
                        <PsgcAddressSelector
                          idPrefix="admin-m"
                          defaultToCalapan
                          compact
                          value={{
                            province: newMember.province,
                            municipality: newMember.municipality,
                            barangay: newMember.barangay,
                            provinceCode: newMember.provinceCode,
                            cityCode: newMember.cityCode,
                            barangayCode: newMember.barangayCode,
                            addressDetails: newMember.addressDetails,
                            manualAddressFallback: newMember.manualAddressFallback,
                          }}
                          onChange={(next) =>
                            setNewMember((prev) => ({
                              ...prev,
                              province: next.province,
                              municipality: next.municipality,
                              barangay: next.barangay,
                              provinceCode: next.provinceCode || "",
                              cityCode: next.cityCode || "",
                              barangayCode: next.barangayCode || "",
                              addressDetails: next.addressDetails || "",
                              manualAddressFallback: Boolean(next.manualAddressFallback),
                            }))
                          }
                        />
                      </div>
                      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="sm:col-span-2">
                          <label
                            htmlFor="admin-m-chapter"
                            className="block text-sm font-medium text-[#172E23]"
                          >
                            Existing 4H Chapter (optional)
                          </label>
                          <CustomSelect
                            id="admin-m-chapter"
                            aria-label="Existing 4H Chapter"
                            searchable
                            value={newMember.chapterId}
                            onValueChange={(val) =>
                              setNewMember({ ...newMember, chapterId: val })
                            }
                            options={[
                              { value: "", label: "Independent / Not yet assigned" },
                              ...chapters
                                .filter((c) => c.status === "active")
                                .map((ch) => ({
                                  value: String(ch.id),
                                  label: `${ch.name} (${ch.municipality}, ${ch.province})`,
                                })),
                            ]}
                            className="mt-1.5 w-full"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="admin-m-club"
                            className="block text-sm font-medium text-[#172E23]"
                          >
                            Other / School Club
                          </label>
                          <input
                            id="admin-m-club"
                            type="text"
                            value={newMember.chapterAffiliationText}
                            onChange={(e) =>
                              setNewMember({
                                ...newMember,
                                chapterAffiliationText: e.target.value,
                              })
                            }
                            placeholder="Optional"
                            className={`mt-1.5 ${UI.input}`}
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#828D6C]">
                        Administrative Controls
                      </h3>
                      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="admin-m-status"
                            className="block text-sm font-medium text-[#172E23]"
                          >
                            Membership Approval Status
                          </label>
                          <CustomSelect
                            id="admin-m-status"
                            aria-label="Membership Approval Status"
                            value={newMember.approvalStatus}
                            onValueChange={(val) =>
                              setNewMember({
                                ...newMember,
                                approvalStatus: val as
                                  | "pending"
                                  | "approved"
                                  | "declined",
                              })
                            }
                            options={[
                              { value: "pending", label: "Pending" },
                              { value: "approved", label: "Approved" },
                              { value: "declined", label: "Declined" },
                            ]}
                            className="mt-1.5 w-full"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="admin-m-emergency-name"
                            className="block text-sm font-medium text-[#172E23]"
                          >
                            Emergency Contact Name
                          </label>
                          <input
                            id="admin-m-emergency-name"
                            type="text"
                            value={newMember.emergencyContactName}
                            onChange={(e) =>
                              setNewMember({
                                ...newMember,
                                emergencyContactName: e.target.value,
                              })
                            }
                            placeholder="Optional"
                            className={`mt-1.5 ${UI.input}`}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="admin-m-emergency-phone"
                            className="block text-sm font-medium text-[#172E23]"
                          >
                            Emergency Contact Number
                          </label>
                          <input
                            id="admin-m-emergency-phone"
                            type="tel"
                            value={newMember.emergencyContactNumber}
                            onChange={(e) =>
                              setNewMember({
                                ...newMember,
                                emergencyContactNumber: e.target.value,
                              })
                            }
                            placeholder="Optional"
                            className={`mt-1.5 ${UI.input}`}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label
                            htmlFor="admin-m-emergency-address"
                            className="block text-sm font-medium text-[#172E23]"
                          >
                            Emergency Contact Address
                          </label>
                          <input
                            id="admin-m-emergency-address"
                            type="text"
                            value={newMember.emergencyContactAddress}
                            onChange={(e) =>
                              setNewMember({
                                ...newMember,
                                emergencyContactAddress: e.target.value,
                              })
                            }
                            placeholder="Optional"
                            className={`mt-1.5 ${UI.input}`}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label
                            htmlFor="admin-m-notes"
                            className="block text-sm font-medium text-[#172E23]"
                          >
                            Administrative Notes (optional)
                          </label>
                          <textarea
                            id="admin-m-notes"
                            rows={2}
                            value={newMember.adminNotes}
                            onChange={(e) =>
                              setNewMember({ ...newMember, adminNotes: e.target.value })
                            }
                            placeholder="Recorded in membership history log..."
                            className={`mt-1.5 ${UI.textarea}`}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-end gap-3 border-t border-[#172E23]/12 pt-5">
                      <button
                        type="button"
                        disabled={createMemberLoading}
                        onClick={() => setCreateMemberOpen(false)}
                        className={UI.btnSecondary}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={createMemberLoading}
                        className={UI.btnPrimary}
                      >
                        {createMemberLoading ? "Creating Member..." : "Create Member"}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "events" && (() => {
          const q = eventQuery.trim().toLowerCase();
          const filteredEvents = q
            ? events.filter(
                (ev) =>
                  ev.title.toLowerCase().includes(q) ||
                  ev.location.toLowerCase().includes(q) ||
                  ev.province.toLowerCase().includes(q) ||
                  ev.category.toLowerCase().includes(q)
              )
            : events;

          return (
            <div className="space-y-4 md:space-y-6">
              <MobileSingleRowToolbar
                searchValue={eventQuery}
                onSearchChange={setEventQuery}
                searchPlaceholder="Search events..."
                searchAriaLabel="Search events"
                onCreateClick={() => {
                  setEditingEventId(null);
                  setEventError("");
                  setNewEvent(EMPTY_EVENT);
                  setEventModalOpen(true);
                }}
                createLabel="Add Event"
              />

              <div className="hidden flex-col justify-between gap-3 md:flex sm:flex-row sm:items-center">
                <div>
                  <h1 className="hidden text-2xl font-semibold text-[#172E23] lg:block">
                    Events Management ({filteredEvents.length})
                  </h1>
                  <p className="mt-1 text-xs text-[#202520]/65">
                    Create, edit, publish, or remove 4-H assemblies, trainings, and field days.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#828D6C]" />
                    <input
                      type="search"
                      value={eventQuery}
                      onChange={(e) => setEventQuery(e.target.value)}
                      placeholder="Search events..."
                      className={UI.searchInput}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEventId(null);
                      setEventError("");
                      setNewEvent(EMPTY_EVENT);
                      setEventModalOpen(true);
                    }}
                    className={UI.btnPrimary}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Event
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[#172E23]/10 overflow-hidden rounded-2xl border border-[#172E23]/12 bg-white md:hidden">
                {filteredEvents.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-[#828D6C]">
                    No events found. Tap + to create one.
                  </p>
                ) : (
                  filteredEvents.map((ev) => (
                    <MobileRecordRow
                      key={ev.id}
                      title={ev.title}
                      badge={
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            ev.isPublished
                              ? "bg-[#DCEB97] text-[#172E23]"
                              : "bg-[#F5F4EE] text-[#202520]/70"
                          }`}
                        >
                          {ev.isPublished ? "Published" : "Draft"}
                        </span>
                      }
                      meta={`${new Date(ev.eventDate).toLocaleDateString()} · ${ev.location}`}
                      actions={[
                        {
                          label: "Edit Event",
                          tone: "primary",
                          onClick: () => {
                            setEditingEventId(ev.id);
                            setEventError("");
                            setNewEvent({
                              title: ev.title,
                              summary: ev.summary || "",
                              description: ev.description || "",
                              eventDate: toDateTimeLocal(ev.eventDate),
                              location: ev.location,
                              province: ev.province,
                              category: ev.category || "training",
                              isPublished: ev.isPublished,
                            });
                            setEventModalOpen(true);
                          },
                        },
                        {
                          label: ev.isPublished ? "Unpublish" : "Publish",
                          onClick: async () => {
                            await fetch("/api/admin/events", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ id: ev.id, isPublished: !ev.isPublished }),
                            });
                            loadTabData();
                          },
                        },
                        {
                          label: "Delete Event",
                          tone: "danger",
                          onClick: () =>
                            setDeleteTarget({
                              label: `event "${ev.title}"`,
                              endpoint: `/api/admin/events?id=${ev.id}`,
                            }),
                        },
                      ]}
                    />
                  ))
                )}
              </div>

              <div className="hidden overflow-x-auto rounded-2xl border border-[#172E23]/12 bg-white md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#18382B]/15 bg-[#F7F6F0] text-xs uppercase text-[#738269]">
                    <tr>
                      <th className="px-4 py-3">Title</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Location</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#18382B]/10">
                    {filteredEvents.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-sm text-[#828D6C]">
                          No events found. Click &ldquo;Add Event&rdquo; to create one.
                        </td>
                      </tr>
                    ) : (
                      filteredEvents.map((ev) => (
                        <tr key={ev.id} className="hover:bg-[#F5F4EE]/45">
                          <td className="px-4 py-3 font-medium text-[#18382B]">{ev.title}</td>
                          <td className="px-4 py-3 text-xs">
                            {new Date(ev.eventDate).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {ev.location}, {ev.province}
                          </td>
                          <td className="px-4 py-3 text-xs capitalize">
                            {ev.category.replace("_", " ")}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                ev.isPublished
                                  ? "bg-[#DCEB97] text-[#172E23]"
                                  : "bg-[#F5F4EE] text-[#202520]/70"
                              }`}
                            >
                              {ev.isPublished ? "Published" : "Draft"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingEventId(ev.id);
                                  setEventError("");
                                  setNewEvent({
                                    title: ev.title,
                                    summary: ev.summary || "",
                                    description: ev.description || "",
                                    eventDate: toDateTimeLocal(ev.eventDate),
                                    location: ev.location,
                                    province: ev.province,
                                    category: ev.category || "training",
                                    isPublished: ev.isPublished,
                                  });
                                  setEventModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/25 px-3 py-1 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await fetch("/api/admin/events", {
                                    method: "PATCH",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ id: ev.id, isPublished: !ev.isPublished }),
                                  });
                                  loadTabData();
                                }}
                                className="rounded-full border border-[#172E23]/25 px-3 py-1 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                              >
                                {ev.isPublished ? "Unpublish" : "Publish"}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    label: `event "${ev.title}"`,
                                    endpoint: `/api/admin/events?id=${ev.id}`,
                                  })
                                }
                                aria-label={`Delete ${ev.title}`}
                                className="rounded-full p-2 text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}

        {tab === "articles" && (() => {
          const q = articleQuery.trim().toLowerCase();
          const filteredArticles = q
            ? articles.filter(
                (a) =>
                  a.title.toLowerCase().includes(q) ||
                  a.authorName.toLowerCase().includes(q) ||
                  a.category.toLowerCase().includes(q)
              )
            : articles;

          return (
            <div className="space-y-4 md:space-y-6">
              <MobileSingleRowToolbar
                searchValue={articleQuery}
                onSearchChange={setArticleQuery}
                searchPlaceholder="Search articles..."
                searchAriaLabel="Search articles"
                onCreateClick={() => {
                  setEditingArticleId(null);
                  setArticleError("");
                  setNewArticle(EMPTY_ARTICLE);
                  setArticleModalOpen(true);
                }}
                createLabel="Add Article"
              />

              <div className="hidden flex-col justify-between gap-3 md:flex sm:flex-row sm:items-center">
                <div>
                  <h1 className="hidden text-2xl font-semibold text-[#172E23] lg:block">
                    News &amp; Articles ({filteredArticles.length})
                  </h1>
                  <p className="mt-1 text-xs text-[#202520]/65">
                    Publish stories, announcements, field notes, and youth initiatives.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#828D6C]" />
                    <input
                      type="search"
                      value={articleQuery}
                      onChange={(e) => setArticleQuery(e.target.value)}
                      placeholder="Search articles..."
                      className={UI.searchInput}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingArticleId(null);
                      setArticleError("");
                      setNewArticle(EMPTY_ARTICLE);
                      setArticleModalOpen(true);
                    }}
                    className={UI.btnPrimary}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Article
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[#172E23]/10 overflow-hidden rounded-2xl border border-[#172E23]/12 bg-white md:hidden">
                {filteredArticles.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-[#828D6C]">
                    No articles found. Tap + to publish one.
                  </p>
                ) : (
                  filteredArticles.map((a) => (
                    <MobileRecordRow
                      key={a.id}
                      title={a.title}
                      badge={
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            a.isPublished
                              ? "bg-[#DCEB97] text-[#172E23]"
                              : "bg-[#F5F4EE] text-[#202520]/70"
                          }`}
                        >
                          {a.isPublished ? "Published" : "Draft"}
                        </span>
                      }
                      meta={`${a.category.replace("_", " ")} · ${a.authorName}`}
                      actions={[
                        {
                          label: "Edit Article",
                          tone: "primary",
                          onClick: () => {
                            setEditingArticleId(a.id);
                            setArticleError("");
                            setNewArticle({
                              title: a.title,
                              excerpt: a.excerpt || "",
                              content: a.content || "",
                              category: a.category || "story",
                              authorName: a.authorName,
                              isFeatured: a.isFeatured,
                              isPublished: a.isPublished,
                            });
                            setArticleModalOpen(true);
                          },
                        },
                        {
                          label: a.isPublished ? "Unpublish" : "Publish",
                          onClick: async () => {
                            await fetch("/api/admin/articles", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ id: a.id, isPublished: !a.isPublished }),
                            });
                            loadTabData();
                          },
                        },
                        {
                          label: "Delete Article",
                          tone: "danger",
                          onClick: () =>
                            setDeleteTarget({
                              label: `article "${a.title}"`,
                              endpoint: `/api/admin/articles?id=${a.id}`,
                            }),
                        },
                      ]}
                    />
                  ))
                )}
              </div>

              <div className="hidden overflow-x-auto rounded-2xl border border-[#172E23]/12 bg-white md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#18382B]/15 bg-[#F7F6F0] text-xs uppercase text-[#738269]">
                    <tr>
                      <th className="px-4 py-3">Title</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Author</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#18382B]/10">
                    {filteredArticles.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#828D6C]">
                          No articles found. Click &ldquo;Add Article&rdquo; to publish one.
                        </td>
                      </tr>
                    ) : (
                      filteredArticles.map((a) => (
                        <tr key={a.id} className="hover:bg-[#F5F4EE]/45">
                          <td className="px-4 py-3 font-medium text-[#18382B]">
                            {a.title}
                            {a.isFeatured && (
                              <span className="ml-2 inline-flex rounded-full bg-[#DCEB97]/60 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#172E23]">
                                Featured
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs capitalize">
                            {a.category.replace("_", " ")}
                          </td>
                          <td className="px-4 py-3 text-xs">{a.authorName}</td>
                          <td className="px-4 py-3 text-xs">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                a.isPublished
                                  ? "bg-[#DCEB97] text-[#172E23]"
                                  : "bg-[#F5F4EE] text-[#202520]/70"
                              }`}
                            >
                              {a.isPublished ? "Published" : "Draft"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingArticleId(a.id);
                                  setArticleError("");
                                  setNewArticle({
                                    title: a.title,
                                    excerpt: a.excerpt || "",
                                    content: a.content || "",
                                    category: a.category || "story",
                                    authorName: a.authorName,
                                    isFeatured: a.isFeatured,
                                    isPublished: a.isPublished,
                                  });
                                  setArticleModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/25 px-3 py-1 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await fetch("/api/admin/articles", {
                                    method: "PATCH",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ id: a.id, isPublished: !a.isPublished }),
                                  });
                                  loadTabData();
                                }}
                                className="rounded-full border border-[#172E23]/25 px-3 py-1 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                              >
                                {a.isPublished ? "Unpublish" : "Publish"}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    label: `article "${a.title}"`,
                                    endpoint: `/api/admin/articles?id=${a.id}`,
                                  })
                                }
                                aria-label={`Delete ${a.title}`}
                                className="rounded-full p-2 text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}

        {tab === "chapters" && (() => {
          const q = chapterQuery.trim().toLowerCase();
          const filteredChapters = q
            ? chapters.filter(
                (ch) =>
                  ch.name.toLowerCase().includes(q) ||
                  ch.municipality.toLowerCase().includes(q) ||
                  ch.province.toLowerCase().includes(q)
              )
            : chapters;

          return (
            <div className="space-y-4 md:space-y-6">
              <MobileSingleRowToolbar
                searchValue={chapterQuery}
                onSearchChange={setChapterQuery}
                searchPlaceholder="Search chapters..."
                searchAriaLabel="Search chapters"
                onCreateClick={() => {
                  setEditingChapterId(null);
                  setChapterError("");
                  setNewChapter(EMPTY_CHAPTER);
                  setChapterModalOpen(true);
                }}
                createLabel="Add Chapter"
              />

              <div className="hidden flex-col justify-between gap-3 md:flex sm:flex-row sm:items-center">
                <div>
                  <h1 className="hidden text-2xl font-semibold text-[#172E23] lg:block">
                    Chapters Management ({filteredChapters.length})
                  </h1>
                  <p className="mt-1 text-xs text-[#202520]/65">
                    Manage regional and municipal 4-H youth chapters and coordinators.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#828D6C]" />
                    <input
                      type="search"
                      value={chapterQuery}
                      onChange={(e) => setChapterQuery(e.target.value)}
                      placeholder="Search chapters..."
                      className={UI.searchInput}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingChapterId(null);
                      setChapterError("");
                      setNewChapter(EMPTY_CHAPTER);
                      setChapterModalOpen(true);
                    }}
                    className={UI.btnPrimary}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Chapter
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[#172E23]/10 overflow-hidden rounded-2xl border border-[#172E23]/12 bg-white md:hidden">
                {filteredChapters.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-[#828D6C]">
                    No chapters found. Tap + to create one.
                  </p>
                ) : (
                  filteredChapters.map((ch) => (
                    <MobileRecordRow
                      key={ch.id}
                      title={
                        <Link
                          href={`/admin/chapters/${ch.id}`}
                          className="hover:underline"
                        >
                          {ch.name}
                        </Link>
                      }
                      badge={
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${
                            ch.status === "active"
                              ? "bg-[#DCEB97] text-[#172E23]"
                              : "bg-[#F5F4EE] text-[#202520]/70"
                          }`}
                        >
                          {ch.status}
                        </span>
                      }
                      meta={`${ch.municipality}, ${ch.province}${
                        ch.coordinatorName ? ` · ${ch.coordinatorName}` : ""
                      }`}
                      actions={[
                        {
                          label: "Open Chapter Workspace",
                          tone: "primary",
                          onClick: () => router.push(`/admin/chapters/${ch.id}`),
                        },
                        {
                          label: "Edit Chapter",
                          onClick: () => {
                            setEditingChapterId(ch.id);
                            setChapterError("");
                            setNewChapter({
                              name: ch.name,
                              province: ch.province,
                              municipality: ch.municipality,
                              barangay: ch.barangay || "",
                              description: ch.description || "",
                              coordinatorName: ch.coordinatorName || "",
                              contactEmail: ch.contactEmail || "",
                              contactPhone: ch.contactPhone || "",
                              status: ch.status || "active",
                            });
                            setChapterModalOpen(true);
                          },
                        },
                        {
                          label: "Delete Chapter",
                          tone: "danger",
                          onClick: () =>
                            setDeleteTarget({
                              label: `chapter "${ch.name}"`,
                              endpoint: `/api/admin/chapters?id=${ch.id}`,
                            }),
                        },
                      ]}
                    />
                  ))
                )}
              </div>

              <div className="hidden overflow-x-auto rounded-2xl border border-[#172E23]/12 bg-white md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#18382B]/15 bg-[#F7F6F0] text-xs uppercase text-[#738269]">
                    <tr>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Location</th>
                      <th className="px-4 py-3">Coordinator</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#18382B]/10">
                    {filteredChapters.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#828D6C]">
                          No chapters found. Click &ldquo;Add Chapter&rdquo; to create one.
                        </td>
                      </tr>
                    ) : (
                      filteredChapters.map((ch) => (
                        <tr key={ch.id} className="hover:bg-[#F5F4EE]/45">
                          <td className="px-4 py-3 font-medium text-[#18382B]">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={`/admin/chapters/${ch.id}`}
                                className="font-semibold text-[#172E23] underline decoration-[#172E23]/30 underline-offset-4 hover:text-[#828D6C]"
                              >
                                {ch.name}
                              </Link>
                              {ch.slug?.startsWith("demo-") && (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                                  Demo Record
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {ch.municipality}, {ch.province}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#202520]/80">
                            {ch.coordinatorName || "—"}
                          </td>
                          <td className="px-4 py-3 text-xs capitalize">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                ch.status === "active"
                                  ? "bg-[#DCEB97] text-[#172E23]"
                                  : "bg-[#F5F4EE] text-[#202520]/70"
                              }`}
                            >
                              {ch.status}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingChapterId(ch.id);
                                  setChapterError("");
                                  setNewChapter({
                                    name: ch.name,
                                    province: ch.province,
                                    municipality: ch.municipality,
                                    barangay: ch.barangay || "",
                                    description: ch.description || "",
                                    coordinatorName: ch.coordinatorName || "",
                                    contactEmail: ch.contactEmail || "",
                                    contactPhone: ch.contactPhone || "",
                                    status: ch.status || "active",
                                  });
                                  setChapterModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/25 px-3 py-1 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    label: `chapter "${ch.name}"`,
                                    endpoint: `/api/admin/chapters?id=${ch.id}`,
                                  })
                                }
                                aria-label={`Delete ${ch.name}`}
                                className="rounded-full p-2 text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}

        {tab === "org_chart" && (
          <div className="space-y-3 lg:space-y-6">
            <div className="hidden lg:block">
              <h1 className="text-2xl font-semibold text-[#172E23]">
                Organizational Chart Management
              </h1>
              <p className="mt-1 text-xs text-[#202520]/65">
                Manage provisional and published organizational structures for the
                federation and individual chapters.
              </p>
            </div>
            <AdminOrgChartManager />
          </div>
        )}

        {tab === "farms" && (() => {
          const q = farmQuery.trim().toLowerCase();
          const filteredFarms = q
            ? farms.filter(
                (f) =>
                  f.name.toLowerCase().includes(q) ||
                  f.ownerDisplayName.toLowerCase().includes(q) ||
                  f.municipality.toLowerCase().includes(q) ||
                  f.province.toLowerCase().includes(q)
              )
            : farms;

          return (
            <div className="space-y-4 md:space-y-6">
              <MobileSingleRowToolbar
                searchValue={farmQuery}
                onSearchChange={setFarmQuery}
                searchPlaceholder="Search farms..."
                searchAriaLabel="Search farms"
                onCreateClick={() => {
                  setEditingFarmId(null);
                  setFarmError("");
                  setNewFarm(EMPTY_FARM);
                  setFarmModalOpen(true);
                }}
                createLabel="Add Farm"
              />

              <div className="hidden flex-col justify-between gap-3 md:flex sm:flex-row sm:items-center">
                <div>
                  <h1 className="hidden text-2xl font-semibold text-[#172E23] lg:block">
                    Farms &amp; Offerings ({filteredFarms.length})
                  </h1>
                  <p className="mt-1 text-xs text-[#202520]/65">
                    Manage youth-led farms and agricultural offerings listed in the public directory.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#828D6C]" />
                    <input
                      type="search"
                      value={farmQuery}
                      onChange={(e) => setFarmQuery(e.target.value)}
                      placeholder="Search farms..."
                      className={UI.searchInput}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFarmId(null);
                      setFarmError("");
                      setNewFarm(EMPTY_FARM);
                      setFarmModalOpen(true);
                    }}
                    className={UI.btnPrimary}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Farm
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[#172E23]/10 overflow-hidden rounded-2xl border border-[#172E23]/12 bg-white md:hidden">
                {filteredFarms.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-[#828D6C]">
                    No farms found. Tap + to add one.
                  </p>
                ) : (
                  filteredFarms.map((f) => {
                    const cats = Array.isArray(f.productCategories)
                      ? f.productCategories.join(", ")
                      : typeof f.productCategories === "string"
                        ? (() => {
                            try {
                              const parsed = JSON.parse(f.productCategories);
                              return Array.isArray(parsed) ? parsed.join(", ") : f.productCategories;
                            } catch {
                              return f.productCategories;
                            }
                          })()
                        : "";

                    return (
                      <MobileRecordRow
                        key={f.id}
                        title={f.name}
                        badge={
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              f.isPublished
                                ? "bg-[#DCEB97] text-[#172E23]"
                                : "bg-[#F5F4EE] text-[#202520]/70"
                            }`}
                          >
                            {f.isPublished ? "Published" : "Draft"}
                          </span>
                        }
                        meta={`${f.ownerDisplayName} · ${f.municipality}`}
                        actions={[
                          {
                            label: "Edit Farm",
                            tone: "primary",
                            onClick: () => {
                              setEditingFarmId(f.id);
                              setFarmError("");
                              setFarmImgFile(null);
                              setFarmImgCaption("");
                              setFarmGalleryImages(
                                ((f as unknown as { images?: typeof farmGalleryImages }).images) || []
                              );
                              setNewFarm({
                                name: f.name,
                                primaryMemberId: (f as unknown as { primaryMemberId?: number | null }).primaryMemberId
                                  ? String((f as unknown as { primaryMemberId?: number | null }).primaryMemberId)
                                  : "",
                                primaryRelationshipType:
                                  (f as unknown as { primaryRelationshipType?: string | null }).primaryRelationshipType ||
                                  "steward",
                                chapterId: (f as unknown as { chapterId?: number | null }).chapterId
                                  ? String((f as unknown as { chapterId?: number | null }).chapterId)
                                  : "",
                                ownerDisplayName: f.ownerDisplayName,
                                description: f.description || "",
                                province: f.province,
                                municipality: f.municipality,
                                publicLocationLabel:
                                  f.publicLocationLabel || `${f.municipality}, ${f.province}`,
                                approximateLat:
                                  f.approximateLat !== null && f.approximateLat !== undefined
                                    ? String(f.approximateLat)
                                    : "",
                                approximateLng:
                                  f.approximateLng !== null && f.approximateLng !== undefined
                                    ? String(f.approximateLng)
                                    : "",
                                selectedLocationLabel:
                                  f.publicLocationLabel || `${f.municipality}, ${f.province}`,
                                categoriesText: cats,
                                publicContact: f.publicContact || "",
                                locationConsent: f.locationConsent,
                                isPublished: f.isPublished,
                              });
                              setFarmModalOpen(true);
                            },
                          },
                          {
                            label: f.isPublished ? "Unpublish" : "Publish",
                            onClick: async () => {
                              await fetch("/api/admin/farms", {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ id: f.id, isPublished: !f.isPublished }),
                              });
                              loadTabData();
                            },
                          },
                          {
                            label: "Delete Farm",
                            tone: "danger",
                            onClick: () =>
                              setDeleteTarget({
                                label: `farm "${f.name}"`,
                                endpoint: `/api/admin/farms?id=${f.id}`,
                              }),
                          },
                        ]}
                      />
                    );
                  })
                )}
              </div>

              <div className="hidden overflow-x-auto rounded-2xl border border-[#172E23]/12 bg-white md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#18382B]/15 bg-[#F7F6F0] text-xs uppercase text-[#738269]">
                    <tr>
                      <th className="px-4 py-3">Farm</th>
                      <th className="px-4 py-3">Steward</th>
                      <th className="px-4 py-3">Location</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#18382B]/10">
                    {filteredFarms.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#828D6C]">
                          No farms found. Click &ldquo;Add Farm&rdquo; to add one.
                        </td>
                      </tr>
                    ) : (
                      filteredFarms.map((f) => {
                        const cats = Array.isArray(f.productCategories)
                          ? f.productCategories.join(", ")
                          : typeof f.productCategories === "string"
                            ? (() => {
                                try {
                                  const parsed = JSON.parse(f.productCategories);
                                  return Array.isArray(parsed) ? parsed.join(", ") : f.productCategories;
                                } catch {
                                  return f.productCategories;
                                }
                              })()
                            : "";

                        return (
                          <tr key={f.id} className="hover:bg-[#F5F4EE]/45">
                            <td className="px-4 py-3 font-medium text-[#18382B]">{f.name}</td>
                            <td className="px-4 py-3 text-xs">{f.ownerDisplayName}</td>
                            <td className="px-4 py-3 text-xs">
                              {f.municipality}, {f.province}
                            </td>
                            <td className="px-4 py-3 text-xs">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                  f.isPublished
                                    ? "bg-[#DCEB97] text-[#172E23]"
                                    : "bg-[#F5F4EE] text-[#202520]/70"
                                }`}
                              >
                                {f.isPublished ? "Published" : "Draft"}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingFarmId(f.id);
                                    setFarmError("");
                                    setFarmImgFile(null);
                                    setFarmImgCaption("");
                                    setFarmGalleryImages(
                                      ((f as unknown as { images?: typeof farmGalleryImages }).images) || []
                                    );
                                    setNewFarm({
                                      name: f.name,
                                      primaryMemberId: (f as unknown as { primaryMemberId?: number | null }).primaryMemberId
                                        ? String((f as unknown as { primaryMemberId?: number | null }).primaryMemberId)
                                        : "",
                                      primaryRelationshipType:
                                        (f as unknown as { primaryRelationshipType?: string | null }).primaryRelationshipType ||
                                        "steward",
                                      chapterId: (f as unknown as { chapterId?: number | null }).chapterId
                                        ? String((f as unknown as { chapterId?: number | null }).chapterId)
                                        : "",
                                      ownerDisplayName: f.ownerDisplayName,
                                      description: f.description || "",
                                      province: f.province,
                                      municipality: f.municipality,
                                      publicLocationLabel:
                                        f.publicLocationLabel || `${f.municipality}, ${f.province}`,
                                      approximateLat:
                                        f.approximateLat !== null && f.approximateLat !== undefined
                                          ? String(f.approximateLat)
                                          : "",
                                      approximateLng:
                                        f.approximateLng !== null && f.approximateLng !== undefined
                                          ? String(f.approximateLng)
                                          : "",
                                      selectedLocationLabel:
                                        f.publicLocationLabel || `${f.municipality}, ${f.province}`,
                                      categoriesText: cats,
                                      publicContact: f.publicContact || "",
                                      locationConsent: f.locationConsent,
                                      isPublished: f.isPublished,
                                    });
                                    setFarmModalOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/25 px-3 py-1 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                                >
                                  <Pencil className="h-3 w-3" aria-hidden="true" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await fetch("/api/admin/farms", {
                                      method: "PATCH",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ id: f.id, isPublished: !f.isPublished }),
                                    });
                                    loadTabData();
                                  }}
                                  className="rounded-full border border-[#172E23]/25 px-3 py-1 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                                >
                                  {f.isPublished ? "Unpublish" : "Publish"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteTarget({
                                      label: `farm "${f.name}"`,
                                      endpoint: `/api/admin/farms?id=${f.id}`,
                                    })
                                  }
                                  aria-label={`Delete ${f.name}`}
                                  className="rounded-full p-2 text-red-700 hover:bg-red-50"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}

        {tab === "resources" && (() => {
          const q = resourceQuery.trim().toLowerCase();
          const filteredLinks = q
            ? links.filter(
                (l) =>
                  l.title.toLowerCase().includes(q) ||
                  l.url.toLowerCase().includes(q) ||
                  l.category.toLowerCase().includes(q)
              )
            : links;

          return (
            <div className="space-y-4 md:space-y-6">
              <MobileSingleRowToolbar
                searchValue={resourceQuery}
                onSearchChange={setResourceQuery}
                searchPlaceholder="Search resources..."
                searchAriaLabel="Search resources"
                onCreateClick={() => {
                  setEditingLinkId(null);
                  setLinkError("");
                  setNewLink(EMPTY_LINK);
                  setLinkModalOpen(true);
                }}
                createLabel="Add Resource"
              />

              <div className="hidden flex-col justify-between gap-3 md:flex sm:flex-row sm:items-center">
                <div>
                  <h1 className="hidden text-2xl font-semibold text-[#172E23] lg:block">
                    External Resources ({filteredLinks.length})
                  </h1>
                  <p className="mt-1 text-xs text-[#202520]/65">
                    Curate partner agencies, agricultural training portals, and public resources.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#828D6C]" />
                    <input
                      type="search"
                      value={resourceQuery}
                      onChange={(e) => setResourceQuery(e.target.value)}
                      placeholder="Search resources..."
                      className={UI.searchInput}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingLinkId(null);
                      setLinkError("");
                      setNewLink(EMPTY_LINK);
                      setLinkModalOpen(true);
                    }}
                    className={UI.btnPrimary}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Resource
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[#172E23]/10 overflow-hidden rounded-2xl border border-[#172E23]/12 bg-white md:hidden">
                {filteredLinks.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-[#828D6C]">
                    No external resources found. Tap + to create one.
                  </p>
                ) : (
                  filteredLinks.map((l) => (
                    <MobileRecordRow
                      key={l.id}
                      title={l.title}
                      badge={
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            l.isActive
                              ? "bg-[#DCEB97] text-[#172E23]"
                              : "bg-[#F5F4EE] text-[#202520]/70"
                          }`}
                        >
                          {l.isActive ? "Published" : "Unpublished"}
                        </span>
                      }
                      meta={`${l.category} · #${l.sortOrder ?? 0}`}
                      actions={[
                        {
                          label: "Edit Resource",
                          tone: "primary",
                          onClick: () => {
                            setEditingLinkId(l.id);
                            setLinkError("");
                            setNewLink({
                              title: l.title,
                              url: l.url,
                              description: l.description || "",
                              category: l.category || (RESOURCE_CATEGORIES[0] as string),
                              sortOrder: String(l.sortOrder ?? 0),
                              isActive: l.isActive,
                            });
                            setLinkModalOpen(true);
                          },
                        },
                        {
                          label: l.isActive ? "Unpublish" : "Publish",
                          onClick: async () => {
                            await fetch("/api/admin/settings", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                id: l.id,
                                isActive: !l.isActive,
                              }),
                            });
                            loadTabData();
                          },
                        },
                        {
                          label: "Delete Resource",
                          tone: "danger",
                          onClick: () =>
                            setDeleteTarget({
                              label: `resource "${l.title}"`,
                              endpoint: `/api/admin/settings?id=${l.id}`,
                            }),
                        },
                      ]}
                    />
                  ))
                )}
              </div>

              <div className="hidden overflow-x-auto rounded-2xl border border-[#172E23]/12 bg-white md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#172E23]/12 bg-[#F5F4EE] text-xs uppercase text-[#828D6C]">
                    <tr>
                      <th className="px-4 py-3">Order</th>
                      <th className="px-4 py-3">Resource</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#172E23]/10">
                    {filteredLinks.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-[#828D6C]">
                          No external resources found. Click &ldquo;Add Resource&rdquo; to create one.
                        </td>
                      </tr>
                    ) : (
                      filteredLinks.map((l) => (
                        <tr key={l.id} className="hover:bg-[#F5F4EE]/45">
                          <td className="px-4 py-3 font-mono text-xs text-[#828D6C]">
                            {l.sortOrder}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-[#172E23]">{l.title}</p>
                            <a
                              href={l.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block max-w-xs truncate text-xs text-[#828D6C] hover:underline"
                            >
                              {l.url}
                            </a>
                          </td>
                          <td className="px-4 py-3 text-xs">{l.category}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                l.isActive
                                  ? "bg-[#DCEB97] text-[#172E23]"
                                  : "bg-[#F5F4EE] text-[#202520]/70"
                              }`}
                            >
                              {l.isActive ? "Published" : "Unpublished"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLinkId(l.id);
                                  setLinkError("");
                                  setNewLink({
                                    title: l.title,
                                    url: l.url,
                                    description: l.description || "",
                                    category: l.category || (RESOURCE_CATEGORIES[0] as string),
                                    sortOrder: String(l.sortOrder ?? 0),
                                    isActive: l.isActive,
                                  });
                                  setLinkModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/25 px-3 py-1 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await fetch("/api/admin/settings", {
                                    method: "PATCH",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                      id: l.id,
                                      isActive: !l.isActive,
                                    }),
                                  });
                                  loadTabData();
                                }}
                                className="rounded-full border border-[#172E23]/25 px-3 py-1 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                              >
                                {l.isActive ? "Unpublish" : "Publish"}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    label: `resource "${l.title}"`,
                                    endpoint: `/api/admin/settings?id=${l.id}`,
                                  })
                                }
                                aria-label={`Delete ${l.title}`}
                                className="rounded-full p-2 text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}

        {tab === "settings" && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSettingsFeedback(null);

              const orgName = (settingsDraft.org_name ?? "").trim();
              if (!orgName) {
                setSettingsFeedback({
                  type: "error",
                  text: "Organization Name is required.",
                });
                return;
              }

              const email = (settingsDraft.contact_email ?? "").trim();
              if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                setSettingsFeedback({
                  type: "error",
                  text: "Please enter a valid Contact Email address.",
                });
                return;
              }

              setSettingsSaving(true);
              try {
                const res = await fetch("/api/admin/settings", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    type: "settings_batch",
                    settings: settingsDraft,
                  }),
                });
                const data = await res.json();
                if (!res.ok) {
                  setSettingsFeedback({
                    type: "error",
                    text: data.error || "Failed to save website settings.",
                  });
                  return;
                }
                const saved = { ...settingsDraft, ...(data.settings || {}) };
                setSettingsDraft(saved);
                setSavedSettingsSnapshot(saved);
                setSettingsFeedback({
                  type: "success",
                  text: "Website settings saved and published to the public site.",
                });
              } catch {
                setSettingsFeedback({
                  type: "error",
                  text: "Network error while saving website settings.",
                });
              } finally {
                setSettingsSaving(false);
              }
            }}
            className="space-y-6"
          >
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="hidden text-2xl font-semibold text-[#172E23] lg:block">Website Settings</h1>
                  {isSettingsDirty && (
                    <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                      Unsaved changes
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-[#202520]/65">
                  Configure public branding, homepage hero copy, and secretariat contact details.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {isSettingsDirty && (
                  <button
                    type="button"
                    disabled={settingsSaving}
                    onClick={() => {
                      setSettingsDraft(savedSettingsSnapshot);
                      setSettingsFeedback(null);
                    }}
                    className={UI.btnSecondary}
                  >
                    Discard Changes
                  </button>
                )}
                <button
                  type="submit"
                  disabled={!isSettingsDirty || settingsSaving}
                  className={`${UI.btnPrimary} disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  {settingsSaving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>

            {settingsFeedback && (
              <div
                role={settingsFeedback.type === "error" ? "alert" : "status"}
                className={`rounded-2xl border px-4 py-3 text-sm ${
                  settingsFeedback.type === "error"
                    ? "border-red-700/30 bg-red-50 text-red-800"
                    : "border-[#163B2B]/25 bg-[#DCEB97]/40 text-[#172E23]"
                }`}
              >
                {settingsFeedback.text}
              </div>
            )}

            <div className="grid grid-cols-1 gap-6">
              {/* Organization Information */}
              <section className="rounded-2xl border border-[#172E23]/12 bg-white p-6">
                <h2 className="text-base font-semibold text-[#172E23]">
                  Organization Information
                </h2>
                <p className="mt-0.5 text-xs text-[#202520]/65">
                  Displayed in the site header, footer, and metadata across all public pages.
                </p>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="setting-org-name"
                      className="block text-xs font-medium text-[#172E23]"
                    >
                      Organization Name <span className="text-red-700">*</span>
                    </label>
                    <input
                      id="setting-org-name"
                      type="text"
                      required
                      value={settingsDraft.org_name ?? ""}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, org_name: e.target.value })
                      }
                      className={`mt-1.5 ${UI.input}`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="setting-org-tagline"
                      className="block text-xs font-medium text-[#172E23]"
                    >
                      Organization Tagline
                    </label>
                    <input
                      id="setting-org-tagline"
                      type="text"
                      value={settingsDraft.org_tagline ?? ""}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, org_tagline: e.target.value })
                      }
                      className={`mt-1.5 ${UI.input}`}
                    />
                  </div>
                </div>
              </section>

              {/* Homepage Content */}
              <section className="rounded-2xl border border-[#172E23]/12 bg-white p-6">
                <h2 className="text-base font-semibold text-[#172E23]">Homepage Content</h2>
                <p className="mt-0.5 text-xs text-[#202520]/65">
                  Controls the primary hero headline and introduction on the public homepage.
                </p>
                <div className="mt-4 space-y-4">
                  <div>
                    <label
                      htmlFor="setting-hero-headline"
                      className="block text-xs font-medium text-[#172E23]"
                    >
                      Homepage Hero Headline
                    </label>
                    <input
                      id="setting-hero-headline"
                      type="text"
                      value={settingsDraft.hero_headline ?? ""}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, hero_headline: e.target.value })
                      }
                      className={`mt-1.5 ${UI.input}`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="setting-hero-subheadline"
                      className="block text-xs font-medium text-[#172E23]"
                    >
                      Homepage Hero Subheadline
                    </label>
                    <textarea
                      id="setting-hero-subheadline"
                      rows={3}
                      value={settingsDraft.hero_subheadline ?? ""}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, hero_subheadline: e.target.value })
                      }
                      className={`mt-1.5 ${UI.textarea}`}
                    />
                  </div>
                </div>
              </section>

              {/* Contact Information */}
              <section className="rounded-2xl border border-[#172E23]/12 bg-white p-6">
                <h2 className="text-base font-semibold text-[#172E23]">Contact Information</h2>
                <p className="mt-0.5 text-xs text-[#202520]/65">
                  Displayed on the Contact page and in the public website footer.
                </p>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="setting-contact-email"
                      className="block text-xs font-medium text-[#172E23]"
                    >
                      Contact Email
                    </label>
                    <input
                      id="setting-contact-email"
                      type="email"
                      value={settingsDraft.contact_email ?? ""}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, contact_email: e.target.value })
                      }
                      className={`mt-1.5 ${UI.input}`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="setting-contact-phone"
                      className="block text-xs font-medium text-[#172E23]"
                    >
                      Contact Phone
                    </label>
                    <input
                      id="setting-contact-phone"
                      type="text"
                      value={settingsDraft.contact_phone ?? ""}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, contact_phone: e.target.value })
                      }
                      className={`mt-1.5 ${UI.input}`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="setting-office-address"
                      className="block text-xs font-medium text-[#172E23]"
                    >
                      Office Address
                    </label>
                    <input
                      id="setting-office-address"
                      type="text"
                      value={settingsDraft.office_address ?? ""}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, office_address: e.target.value })
                      }
                      className={`mt-1.5 ${UI.input}`}
                    />
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border border-[#172E23]/12 bg-white p-6">
                <h2 className="text-sm font-semibold text-[#172E23]">
                  Federation Leadership (About Page)
                </h2>
                <p className="mt-0.5 text-xs text-[#202520]/65">
                  Editable leadership attribution and message displayed on the About page.
                </p>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="setting-leadership-name"
                      className="block text-xs font-medium text-[#172E23]"
                    >
                      Leader Name
                    </label>
                    <input
                      id="setting-leadership-name"
                      type="text"
                      value={settingsDraft.leadership_name ?? ""}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, leadership_name: e.target.value })
                      }
                      className={`mt-1.5 ${UI.input}`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="setting-leadership-role"
                      className="block text-xs font-medium text-[#172E23]"
                    >
                      Role / Attribution Label
                    </label>
                    <input
                      id="setting-leadership-role"
                      type="text"
                      value={settingsDraft.leadership_role ?? ""}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, leadership_role: e.target.value })
                      }
                      className={`mt-1.5 ${UI.input}`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="setting-leadership-message"
                      className="block text-xs font-medium text-[#172E23]"
                    >
                      Leadership Message
                    </label>
                    <textarea
                      id="setting-leadership-message"
                      rows={3}
                      value={settingsDraft.leadership_message ?? ""}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          leadership_message: e.target.value,
                        })
                      }
                      className={`mt-1.5 ${UI.input}`}
                    />
                  </div>
                </div>
              </section>
            </div>
          </form>
        )}

        {/* Event Create / Edit Modal */}
        <AdminModal
          open={eventModalOpen}
          onClose={() => !eventSaving && setEventModalOpen(false)}
          title={editingEventId ? "Edit Event" : "Create Event"}
          subtitle="Published events appear on the public Events page and homepage."
          footer={
            <>
              <button
                type="button"
                disabled={eventSaving}
                onClick={() => setEventModalOpen(false)}
                className={UI.btnSecondary}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="admin-event-form"
                disabled={eventSaving}
                className={UI.btnPrimary}
              >
                {eventSaving
                  ? "Saving..."
                  : editingEventId
                    ? "Save Changes"
                    : "Create Event"}
              </button>
            </>
          }
        >
          <form
            id="admin-event-form"
            onSubmit={async (e) => {
              e.preventDefault();
              setEventError("");
              setEventSaving(true);
              try {
                const payload = editingEventId
                  ? { id: editingEventId, ...newEvent }
                  : newEvent;
                const res = await fetch("/api/admin/events", {
                  method: editingEventId ? "PATCH" : "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(payload),
                });
                const data = await res.json();
                if (!res.ok) {
                  setEventError(data.error || "Failed to save event.");
                  return;
                }
                if (!editingEventId && data.item?.id && pendingEventPhotos.length > 0) {
                  const uploadRes = await uploadPendingContentPhotos(
                    "events",
                    data.item.id,
                    pendingEventPhotos,
                  );
                  if (uploadRes.failedCount > 0) {
                    toast.warning(
                      `Event created. ${uploadRes.uploadedCount} photo(s) uploaded, ${uploadRes.failedCount} failed.`,
                    );
                  }
                }
                setStatusMsg(editingEventId ? "Event updated." : "Event created.");
                setEventModalOpen(false);
                setEditingEventId(null);
                setNewEvent(EMPTY_EVENT);
                setPendingEventPhotos([]);
                loadTabData();
              } catch {
                setEventError("Network error while saving event.");
              } finally {
                setEventSaving(false);
              }
            }}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          >
            {eventError && (
              <div
                role="alert"
                className="rounded-xl border border-red-700/30 bg-red-50 p-3 text-sm text-red-800 sm:col-span-2"
              >
                {eventError}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Event Title <span className="text-red-700">*</span>
              </label>
              <input
                required
                placeholder="Event Title"
                value={newEvent.title}
                onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Date &amp; Time <span className="text-red-700">*</span>
              </label>
              <input
                required
                type="datetime-local"
                value={newEvent.eventDate}
                onChange={(e) => setNewEvent({ ...newEvent, eventDate: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Location / Venue <span className="text-red-700">*</span>
              </label>
              <input
                required
                placeholder="Location / Venue"
                value={newEvent.location}
                onChange={(e) => setNewEvent({ ...newEvent, location: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Province <span className="text-red-700">*</span>
              </label>
              <input
                required
                placeholder="Province"
                value={newEvent.province}
                onChange={(e) => setNewEvent({ ...newEvent, province: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#172E23]">
                Short Summary <span className="text-red-700">*</span>
              </label>
              <input
                required
                placeholder="Short Summary"
                value={newEvent.summary}
                onChange={(e) => setNewEvent({ ...newEvent, summary: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#172E23]">
                Full Event Description <span className="text-red-700">*</span>
              </label>
              <textarea
                required
                rows={4}
                placeholder="Full Event Description"
                value={newEvent.description}
                onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })}
                className={`mt-1 ${UI.textarea}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">Category</label>
              <CustomSelect
                aria-label="Event category"
                value={newEvent.category}
                onValueChange={(val) => setNewEvent({ ...newEvent, category: val })}
                options={[
                  { value: "training", label: "Training" },
                  { value: "assembly", label: "Assembly" },
                  { value: "field_day", label: "Field Day" },
                  { value: "community", label: "Community" },
                ]}
                className="mt-1 w-full"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-sm text-[#172E23]">
                <input
                  type="checkbox"
                  checked={newEvent.isPublished}
                  onChange={(e) =>
                    setNewEvent({ ...newEvent, isPublished: e.target.checked })
                  }
                />
                Published on public website
              </label>
            </div>
            <ContentPhotosManager
              kind="events"
              recordId={editingEventId}
              pendingPhotos={pendingEventPhotos}
              onPendingPhotosChange={setPendingEventPhotos}
              onImagesChanged={() => void loadTabData()}
            />
          </form>
        </AdminModal>

        {/* Article Create / Edit Modal */}
        <AdminModal
          open={articleModalOpen}
          onClose={() => !articleSaving && setArticleModalOpen(false)}
          title={editingArticleId ? "Edit Article" : "Create Article"}
          subtitle="Articles appear in the public News & Stories section."
          footer={
            <>
              <button
                type="button"
                disabled={articleSaving}
                onClick={() => setArticleModalOpen(false)}
                className={UI.btnSecondary}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="admin-article-form"
                disabled={articleSaving}
                className={UI.btnPrimary}
              >
                {articleSaving
                  ? "Saving..."
                  : editingArticleId
                    ? "Save Changes"
                    : "Create Article"}
              </button>
            </>
          }
        >
          <form
            id="admin-article-form"
            onSubmit={async (e) => {
              e.preventDefault();
              setArticleError("");
              setArticleSaving(true);
              try {
                const payload = editingArticleId
                  ? { id: editingArticleId, ...newArticle }
                  : newArticle;
                const res = await fetch("/api/admin/articles", {
                  method: editingArticleId ? "PATCH" : "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(payload),
                });
                const data = await res.json();
                if (!res.ok) {
                  setArticleError(data.error || "Failed to save article.");
                  return;
                }
                if (!editingArticleId && data.item?.id && pendingArticlePhotos.length > 0) {
                  const uploadRes = await uploadPendingContentPhotos(
                    "articles",
                    data.item.id,
                    pendingArticlePhotos,
                  );
                  if (uploadRes.failedCount > 0) {
                    toast.warning(
                      `Article created. ${uploadRes.uploadedCount} photo(s) uploaded, ${uploadRes.failedCount} failed.`,
                    );
                  }
                }
                setStatusMsg(editingArticleId ? "Article updated." : "Article saved.");
                setArticleModalOpen(false);
                setEditingArticleId(null);
                setNewArticle(EMPTY_ARTICLE);
                setPendingArticlePhotos([]);
                loadTabData();
              } catch {
                setArticleError("Network error while saving article.");
              } finally {
                setArticleSaving(false);
              }
            }}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          >
            {articleError && (
              <div
                role="alert"
                className="rounded-xl border border-red-700/30 bg-red-50 p-3 text-sm text-red-800 sm:col-span-2"
              >
                {articleError}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Article Title <span className="text-red-700">*</span>
              </label>
              <input
                required
                placeholder="Article Title"
                value={newArticle.title}
                onChange={(e) => setNewArticle({ ...newArticle, title: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Author Name <span className="text-red-700">*</span>
              </label>
              <input
                required
                placeholder="Author Name"
                value={newArticle.authorName}
                onChange={(e) => setNewArticle({ ...newArticle, authorName: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#172E23]">
                Excerpt (1-2 sentences) <span className="text-red-700">*</span>
              </label>
              <input
                required
                placeholder="Excerpt"
                value={newArticle.excerpt}
                onChange={(e) => setNewArticle({ ...newArticle, excerpt: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#172E23]">
                Article Content <span className="text-red-700">*</span>
              </label>
              <textarea
                required
                rows={5}
                placeholder="Article Content"
                value={newArticle.content}
                onChange={(e) => setNewArticle({ ...newArticle, content: e.target.value })}
                className={`mt-1 ${UI.textarea}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">Category</label>
              <CustomSelect
                aria-label="Article category"
                value={newArticle.category}
                onValueChange={(val) => setNewArticle({ ...newArticle, category: val })}
                options={[
                  { value: "story", label: "Story" },
                  { value: "announcement", label: "Announcement" },
                  { value: "field_note", label: "Field Note" },
                  { value: "initiative", label: "Initiative" },
                ]}
                className="mt-1 w-full"
              />
            </div>
            <div className="flex flex-wrap items-end gap-4 pb-2">
              <label className="flex items-center gap-2 text-sm text-[#172E23]">
                <input
                  type="checkbox"
                  checked={newArticle.isFeatured}
                  onChange={(e) =>
                    setNewArticle({ ...newArticle, isFeatured: e.target.checked })
                  }
                />
                Featured
              </label>
              <label className="flex items-center gap-2 text-sm text-[#172E23]">
                <input
                  type="checkbox"
                  checked={newArticle.isPublished}
                  onChange={(e) =>
                    setNewArticle({ ...newArticle, isPublished: e.target.checked })
                  }
                />
                Published
              </label>
            </div>
            <ContentPhotosManager
              kind="articles"
              recordId={editingArticleId}
              pendingPhotos={pendingArticlePhotos}
              onPendingPhotosChange={setPendingArticlePhotos}
              onImagesChanged={() => void loadTabData()}
            />
          </form>
        </AdminModal>

        {/* Chapter Create / Edit Modal */}
        <AdminModal
          open={chapterModalOpen}
          onClose={() => !chapterSaving && setChapterModalOpen(false)}
          title={editingChapterId ? "Edit Chapter" : "Add Chapter"}
          subtitle="Manage chapter location, coordinator, and public contact information."
          footer={
            <>
              <button
                type="button"
                disabled={chapterSaving}
                onClick={() => setChapterModalOpen(false)}
                className={UI.btnSecondary}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="admin-chapter-form"
                disabled={chapterSaving}
                className={UI.btnPrimary}
              >
                {chapterSaving
                  ? "Saving..."
                  : editingChapterId
                    ? "Save Changes"
                    : "Add Chapter"}
              </button>
            </>
          }
        >
          <form
            id="admin-chapter-form"
            onSubmit={async (e) => {
              e.preventDefault();
              setChapterError("");
              setChapterSaving(true);
              try {
                const payload = editingChapterId
                  ? { id: editingChapterId, ...newChapter }
                  : newChapter;
                const res = await fetch("/api/admin/chapters", {
                  method: editingChapterId ? "PATCH" : "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(payload),
                });
                const data = await res.json();
                if (!res.ok) {
                  setChapterError(data.error || "Failed to save chapter.");
                  return;
                }
                setStatusMsg(editingChapterId ? "Chapter updated." : "Chapter created.");
                setChapterModalOpen(false);
                setEditingChapterId(null);
                setNewChapter(EMPTY_CHAPTER);
                loadTabData();
              } catch {
                setChapterError("Network error while saving chapter.");
              } finally {
                setChapterSaving(false);
              }
            }}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          >
            {chapterError && (
              <div
                role="alert"
                className="rounded-xl border border-red-700/30 bg-red-50 p-3 text-sm text-red-800 sm:col-span-2"
              >
                {chapterError}
              </div>
            )}
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#172E23]">
                Chapter Name <span className="text-red-700">*</span>
              </label>
              <input
                required
                placeholder="Chapter Name"
                value={newChapter.name}
                onChange={(e) => setNewChapter({ ...newChapter, name: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Province <span className="text-red-700">*</span>
              </label>
              <input
                required
                placeholder="Province"
                value={newChapter.province}
                onChange={(e) => setNewChapter({ ...newChapter, province: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Municipality <span className="text-red-700">*</span>
              </label>
              <input
                required
                placeholder="Municipality"
                value={newChapter.municipality}
                onChange={(e) =>
                  setNewChapter({ ...newChapter, municipality: e.target.value })
                }
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Barangay (optional)
              </label>
              <input
                placeholder="Barangay"
                value={newChapter.barangay}
                onChange={(e) => setNewChapter({ ...newChapter, barangay: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">Status</label>
              <CustomSelect
                aria-label="Chapter status"
                value={newChapter.status}
                onValueChange={(val) => setNewChapter({ ...newChapter, status: val })}
                options={[
                  { value: "active", label: "Active" },
                  { value: "inactive", label: "Inactive" },
                ]}
                className="mt-1 w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Coordinator Name
              </label>
              <input
                placeholder="Coordinator Name"
                value={newChapter.coordinatorName}
                onChange={(e) =>
                  setNewChapter({ ...newChapter, coordinatorName: e.target.value })
                }
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Public Contact Email
              </label>
              <input
                type="email"
                placeholder="Public Contact Email"
                value={newChapter.contactEmail}
                onChange={(e) =>
                  setNewChapter({ ...newChapter, contactEmail: e.target.value })
                }
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#172E23]">
                Public Contact Phone
              </label>
              <input
                placeholder="Public Contact Phone"
                value={newChapter.contactPhone}
                onChange={(e) =>
                  setNewChapter({ ...newChapter, contactPhone: e.target.value })
                }
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#172E23]">
                Chapter Description <span className="text-red-700">*</span>
              </label>
              <textarea
                required
                rows={3}
                placeholder="Chapter Description"
                value={newChapter.description}
                onChange={(e) =>
                  setNewChapter({ ...newChapter, description: e.target.value })
                }
                className={`mt-1 ${UI.textarea}`}
              />
            </div>
          </form>
        </AdminModal>

        {/* Farm Create / Edit Modal */}
        <AdminModal
          open={farmModalOpen}
          onClose={() => !farmSaving && setFarmModalOpen(false)}
          title={editingFarmId ? "Edit Farm" : "Add Farm"}
          subtitle="Youth-led farms and offerings published to the public Farm Directory."
          maxWidthClassName="max-w-[min(1160px,calc(100vw-1.5rem))]"
          footer={
            <>
              <button
                type="button"
                disabled={farmSaving}
                onClick={() => setFarmModalOpen(false)}
                className={UI.btnSecondary}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="admin-farm-form"
                disabled={farmSaving}
                className={UI.btnPrimary}
              >
                {farmSaving
                  ? "Saving..."
                  : editingFarmId
                    ? "Save Changes"
                    : "Add Farm"}
              </button>
            </>
          }
        >
          <form
            id="admin-farm-form"
            onSubmit={async (e) => {
              e.preventDefault();
              setFarmError("");
              const latNum = newFarm.approximateLat ? Number(newFarm.approximateLat) : null;
              const lngNum = newFarm.approximateLng ? Number(newFarm.approximateLng) : null;
              if (
                (latNum !== null && (!Number.isFinite(latNum) || latNum < -90 || latNum > 90)) ||
                (lngNum !== null && (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180))
              ) {
                setFarmError("Selected map coordinates are out of valid range.");
                return;
              }
              setFarmSaving(true);
              try {
                const payload = {
                  ...(editingFarmId ? { id: editingFarmId } : {}),
                  name: newFarm.name,
                  chapterId: newFarm.chapterId ? Number(newFarm.chapterId) : null,
                  primaryMemberId: newFarm.primaryMemberId
                    ? Number(newFarm.primaryMemberId)
                    : null,
                  primaryRelationshipType: newFarm.primaryMemberId
                    ? (newFarm.primaryRelationshipType as
                        | "owner"
                        | "steward"
                        | "member_affiliated")
                    : null,
                  ownerDisplayName: newFarm.ownerDisplayName,
                  description: newFarm.description,
                  province: newFarm.province,
                  municipality: newFarm.municipality,
                  publicLocationLabel: newFarm.publicLocationLabel,
                  approximateLat: latNum,
                  approximateLng: lngNum,
                  productCategories: newFarm.categoriesText
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                  offerings: [],
                  publicContact: newFarm.publicContact || null,
                  locationConsent: newFarm.locationConsent,
                  isPublished: newFarm.isPublished,
                };
                const res = await fetch("/api/admin/farms", {
                  method: editingFarmId ? "PATCH" : "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(payload),
                });
                const data = await res.json();
                if (!res.ok) {
                  setFarmError(data.error || "Failed to save farm.");
                  return;
                }
                setStatusMsg(
                  editingFarmId ? "Farm updated." : "Farm added to directory."
                );
                setFarmModalOpen(false);
                setEditingFarmId(null);
                setNewFarm(EMPTY_FARM);
                loadTabData();
              } catch {
                setFarmError("Network error while saving farm.");
              } finally {
                setFarmSaving(false);
              }
            }}
            className="grid grid-cols-1 gap-6 lg:grid-cols-2"
          >
            {farmError && (
              <div
                role="alert"
                className="rounded-xl border border-red-700/30 bg-red-50 p-3 text-sm text-red-800 lg:col-span-2"
              >
                {farmError}
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 content-start">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#828D6C] sm:col-span-2">
                Farm Details
              </p>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Farm Name <span className="text-red-700">*</span>
              </label>
              <input
                required
                placeholder="Farm Name"
                value={newFarm.name}
                onChange={(e) => setNewFarm({ ...newFarm, name: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Steward / Owner Display Name <span className="text-red-700">*</span>
              </label>
              <input
                required
                placeholder="Steward / Owner Display Name"
                value={newFarm.ownerDisplayName}
                onChange={(e) =>
                  setNewFarm({ ...newFarm, ownerDisplayName: e.target.value })
                }
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Linked 4-H Member (Optional)
              </label>
              <CustomSelect
                aria-label="Linked 4-H Member"
                searchable
                placeholder="Independent / No linked member"
                value={newFarm.primaryMemberId}
                onValueChange={(val) => {
                  const matched = farmMemberCandidates.find((c) => String(c.id) === val);
                  setNewFarm((prev) => ({
                    ...prev,
                    primaryMemberId: val,
                    ownerDisplayName:
                      !prev.ownerDisplayName && matched ? matched.fullName : prev.ownerDisplayName,
                    chapterId:
                      !prev.chapterId && matched?.chapterId
                        ? String(matched.chapterId)
                        : prev.chapterId,
                  }));
                }}
                options={[
                  { value: "", label: "Independent / No linked member" },
                  ...farmMemberCandidates.map((c) => ({
                    value: String(c.id),
                    label: `${c.fullName}${c.membershipNumber ? ` · ${c.membershipNumber}` : ""}${c.chapterName ? ` (${c.chapterName})` : ""}`,
                  })),
                ]}
                className="mt-1 w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Member Relationship
              </label>
              <CustomSelect
                aria-label="Member Relationship"
                disabled={!newFarm.primaryMemberId}
                value={newFarm.primaryRelationshipType}
                onValueChange={(val) =>
                  setNewFarm({ ...newFarm, primaryRelationshipType: val })
                }
                options={[
                  { value: "owner", label: "Owner" },
                  { value: "steward", label: "Steward / Manager" },
                  { value: "member_affiliated", label: "Member-Affiliated" },
                ]}
                className="mt-1 w-full"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#172E23]">
                Related Chapter (Optional)
              </label>
              <CustomSelect
                aria-label="Related Chapter"
                searchable
                value={newFarm.chapterId}
                onValueChange={(val) => setNewFarm({ ...newFarm, chapterId: val })}
                options={[
                  { value: "", label: "No specific chapter" },
                  ...chapters
                    .filter((c) => c.status === "active")
                    .map((c) => ({ value: String(c.id), label: c.name })),
                ]}
                className="mt-1 w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Province <span className="text-red-700">*</span>
              </label>
              <input
                required
                placeholder="Province"
                value={newFarm.province}
                onChange={(e) => setNewFarm({ ...newFarm, province: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Municipality <span className="text-red-700">*</span>
              </label>
              <input
                required
                placeholder="Municipality"
                value={newFarm.municipality}
                onChange={(e) => setNewFarm({ ...newFarm, municipality: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Public Location Label <span className="text-red-700">*</span>
              </label>
              <input
                required
                placeholder="e.g. Bay, Laguna"
                value={newFarm.publicLocationLabel}
                onChange={(e) =>
                  setNewFarm({ ...newFarm, publicLocationLabel: e.target.value })
                }
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Categories (comma-separated)
              </label>
              <input
                placeholder="Vegetables, Livestock, Coffee"
                value={newFarm.categoriesText}
                onChange={(e) => setNewFarm({ ...newFarm, categoriesText: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#172E23]">
                Authorized Public Contact
              </label>
              <input
                placeholder="Phone or email shown publicly"
                value={newFarm.publicContact}
                onChange={(e) => setNewFarm({ ...newFarm, publicContact: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#172E23]">
                Farm Description &amp; Activities <span className="text-red-700">*</span>
              </label>
              <textarea
                required
                rows={3}
                placeholder="Farm Description & Activities"
                value={newFarm.description}
                onChange={(e) => setNewFarm({ ...newFarm, description: e.target.value })}
                className={`mt-1 ${UI.textarea}`}
              />
            </div>
            <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
              <label className="flex items-center gap-2 text-sm text-[#172E23]">
                <input
                  type="checkbox"
                  checked={newFarm.locationConsent}
                  onChange={(e) =>
                    setNewFarm({ ...newFarm, locationConsent: e.target.checked })
                  }
                />
                Location consent granted
              </label>
              <label className="flex items-center gap-2 text-sm text-[#172E23]">
                <input
                  type="checkbox"
                  checked={newFarm.isPublished}
                  onChange={(e) => setNewFarm({ ...newFarm, isPublished: e.target.checked })}
                />
                Publish on directory
              </label>
            </div>
            </div>

            <div className="flex flex-col gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#828D6C]">
                Interactive Location Picker
              </p>
              <DynamicFarmLocationPicker
                allowSatellite={admin?.role === "super_admin"}
                value={{
                  lat: newFarm.approximateLat ? Number(newFarm.approximateLat) : null,
                  lng: newFarm.approximateLng ? Number(newFarm.approximateLng) : null,
                  label: newFarm.selectedLocationLabel || null,
                }}
                onChange={(next) =>
                  setNewFarm((prev) => ({
                    ...prev,
                    approximateLat: next.lat !== null ? String(next.lat) : "",
                    approximateLng: next.lng !== null ? String(next.lng) : "",
                    selectedLocationLabel: next.label || "",
                  }))
                }
              />
              <p className="text-[11px] leading-relaxed text-[#828D6C]">
                Search a place, click the map, or drag the pin. Exact coordinates remain internal unless Location Consent and Publication are both enabled.
              </p>

              {admin?.role === "super_admin" && (
                <div className="rounded-2xl border border-[#172E23]/15 bg-[#F5F4EE]/80 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#172E23]">
                        Farm Boundary Tracing (Testing Prototype)
                      </p>
                      <p className="text-[11px] text-[#738269]">
                        Super Admin only &middot; Saved as a browser local draft only.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setBoundaryDraft(loadFarmBoundaryLocalDraft(editingFarmId));
                        setBoundaryEditorOpen(true);
                      }}
                      className="inline-flex h-9 items-center justify-center rounded-full bg-[#172E23] px-4 text-xs font-semibold text-[#DCEB97] transition hover:bg-[#172E23]/90"
                    >
                      Trace Farm Area
                    </button>
                  </div>
                  {boundaryDraft && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-950">
                      <span className="font-semibold">
                        Local Draft &mdash; Not Saved to Database:
                      </span>
                      <span>
                        {formatAreaHectares(boundaryDraft.metrics.areaHectares)} (
                        {formatAreaSqMeters(boundaryDraft.metrics.areaSqMeters)},{" "}
                        {boundaryDraft.metrics.pointCount} pts)
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </form>

          {editingFarmId && (
            <div className="mt-6 border-t border-[#172E23]/12 pt-5">
              <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#828D6C]">
                Farm Photo Gallery ({farmGalleryImages.length})
              </h4>
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <div className="flex-1 min-w-[180px]">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setFarmImgFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-xs text-[#202520] file:mr-2 file:rounded-full file:border-0 file:bg-[#172E23] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Optional caption"
                  value={farmImgCaption}
                  onChange={(e) => setFarmImgCaption(e.target.value)}
                  className="h-9 rounded-full border border-[#172E23]/20 bg-[#F5F4EE]/60 px-3 text-xs text-[#202520]"
                />
                <button
                  type="button"
                  disabled={!farmImgFile || farmImgBusy}
                  onClick={async () => {
                    if (!farmImgFile || !editingFarmId) return;
                    setFarmImgBusy(true);
                    try {
                      const fd = new FormData();
                      fd.append("file", farmImgFile);
                      if (farmImgCaption.trim()) fd.append("caption", farmImgCaption.trim());
                      const res = await fetch(`/api/admin/farms/${editingFarmId}/images`, {
                        method: "POST",
                        body: fd,
                      });
                      const json = await res.json();
                      if (res.ok) {
                        setFarmGalleryImages(json.images || []);
                        setFarmImgFile(null);
                        setFarmImgCaption("");
                        loadTabData();
                      } else {
                        setFarmError(json.error || "Failed to upload farm image.");
                      }
                    } finally {
                      setFarmImgBusy(false);
                    }
                  }}
                  className="inline-flex h-9 items-center rounded-full bg-[#172E23] px-4 text-xs font-semibold text-white hover:bg-[#202520] disabled:opacity-50"
                >
                  {farmImgBusy ? "Uploading..." : "Upload Photo"}
                </button>
              </div>

              {farmGalleryImages.length > 0 && (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {farmGalleryImages.map((img) => (
                    <div
                      key={img.id}
                      className="overflow-hidden rounded-xl border border-[#172E23]/12 bg-[#F5F4EE]/50"
                    >
                      {img.url && (
                        // eslint-disable-next-line @next/next/no-img-element -- Authorized admin media
                        <img
                          src={img.url}
                          alt={img.caption || "Farm photo"}
                          className="h-24 w-full object-cover"
                        />
                      )}
                      <div className="p-2 text-[11px]">
                        <p className="truncate text-[#172E23]">
                          {img.caption || (img.isCover ? "Cover photo" : "Gallery photo")}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between gap-1">
                          {img.isCover ? (
                            <span className="rounded-full bg-[#DCEB97] px-2 py-0.5 text-[10px] font-semibold text-[#172E23]">
                              Cover
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await fetch(
                                  `/api/admin/farms/${editingFarmId}/images`,
                                  {
                                    method: "PATCH",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ imageId: img.id, setCover: true }),
                                  }
                                );
                                if (res.ok) {
                                  const json = await res.json();
                                  setFarmGalleryImages(json.images || []);
                                  loadTabData();
                                }
                              }}
                              className="rounded-full border border-[#172E23]/20 bg-white px-2 py-0.5 text-[10px] font-medium text-[#172E23]"
                            >
                              Set Cover
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await fetch(
                                `/api/admin/farms/${editingFarmId}/images?imageId=${img.id}`,
                                { method: "DELETE" }
                              );
                              if (res.ok) {
                                const json = await res.json();
                                setFarmGalleryImages(json.images || []);
                                loadTabData();
                              }
                            }}
                            className="rounded-full border border-red-200 bg-white px-2 py-0.5 text-[10px] font-medium text-red-700"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </AdminModal>

        {/* Resource Create / Edit Modal */}
        <AdminModal
          open={linkModalOpen}
          onClose={() => !linkSaving && setLinkModalOpen(false)}
          title={editingLinkId ? "Edit External Resource" : "Add External Resource"}
          subtitle="Published links are shown on the public Resources directory."
          footer={
            <>
              <button
                type="button"
                disabled={linkSaving}
                onClick={() => setLinkModalOpen(false)}
                className={UI.btnSecondary}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="admin-resource-form"
                disabled={linkSaving}
                className={UI.btnPrimary}
              >
                {linkSaving
                  ? "Saving..."
                  : editingLinkId
                    ? "Save Changes"
                    : "Add Resource"}
              </button>
            </>
          }
        >
          <form
            id="admin-resource-form"
            onSubmit={async (e) => {
              e.preventDefault();
              setLinkError("");
              const normalizedUrl = normalizeAndValidateResourceUrl(newLink.url);
              if (!normalizedUrl) {
                setLinkError("Please enter a valid HTTPS URL (e.g. https://da.gov.ph).");
                return;
              }
              setLinkSaving(true);
              try {
                const payload = {
                  type: "link",
                  id: editingLinkId ?? undefined,
                  title: newLink.title,
                  url: normalizedUrl,
                  description: newLink.description,
                  category: newLink.category,
                  sortOrder: Number(newLink.sortOrder || 0),
                  isActive: newLink.isActive,
                };
                const res = await fetch("/api/admin/settings", {
                  method: editingLinkId ? "PATCH" : "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(payload),
                });
                const data = await res.json();
                if (!res.ok) {
                  setLinkError(data.error || "Unable to save resource.");
                  return;
                }
                setStatusMsg(editingLinkId ? "Resource updated." : "Resource added.");
                setLinkModalOpen(false);
                setEditingLinkId(null);
                setNewLink(EMPTY_LINK);
                loadTabData();
              } catch {
                setLinkError("Network error while saving resource.");
              } finally {
                setLinkSaving(false);
              }
            }}
            className="grid grid-cols-1 gap-4 sm:grid-cols-12"
          >
            {linkError && (
              <div
                role="alert"
                className="rounded-xl border border-red-700/30 bg-red-50 p-3 text-sm text-red-800 sm:col-span-12"
              >
                {linkError}
              </div>
            )}
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-[#172E23]">
                Resource Name <span className="text-red-700">*</span>
              </label>
              <input
                required
                placeholder="e.g., Department of Agriculture"
                value={newLink.title}
                onChange={(e) => setNewLink({ ...newLink, title: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div className="sm:col-span-7">
              <label className="block text-xs font-medium text-[#172E23]">
                Website URL (HTTPS) <span className="text-red-700">*</span>
              </label>
              <input
                required
                type="url"
                placeholder="https://..."
                value={newLink.url}
                onChange={(e) => setNewLink({ ...newLink, url: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-[#172E23]">Category</label>
              <CustomSelect
                aria-label="Resource category"
                value={newLink.category}
                onValueChange={(val) => setNewLink({ ...newLink, category: val })}
                options={RESOURCE_CATEGORIES.map((c) => ({ value: c, label: c }))}
                className="mt-1 w-full"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-[#172E23]">
                Display Order
              </label>
              <input
                type="number"
                min={0}
                max={9999}
                value={newLink.sortOrder}
                onChange={(e) => setNewLink({ ...newLink, sortOrder: e.target.value })}
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div className="flex items-end pb-2 sm:col-span-4">
              <label className="flex items-center gap-2 text-sm text-[#172E23]">
                <input
                  type="checkbox"
                  checked={newLink.isActive}
                  onChange={(e) => setNewLink({ ...newLink, isActive: e.target.checked })}
                />
                Published on public website
              </label>
            </div>
            <div className="sm:col-span-12">
              <label className="block text-xs font-medium text-[#172E23]">
                Short Description (optional)
              </label>
              <textarea
                rows={2}
                placeholder="Brief description of what visitors can find on this resource..."
                value={newLink.description}
                onChange={(e) => setNewLink({ ...newLink, description: e.target.value })}
                className={`mt-1 ${UI.textarea}`}
              />
            </div>
          </form>
        </AdminModal>

        {/* Shared Delete Confirmation Modal */}
        <AdminModal
          open={Boolean(deleteTarget)}
          onClose={() => !deleteLoading && setDeleteTarget(null)}
          title="Confirm Deletion"
          maxWidthClassName="max-w-md"
          footer={
            <>
              <button
                type="button"
                disabled={deleteLoading}
                onClick={() => setDeleteTarget(null)}
                className={UI.btnSecondary}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteLoading}
                onClick={async () => {
                  if (!deleteTarget) return;
                  setDeleteLoading(true);
                  try {
                    const res = await fetch(deleteTarget.endpoint, { method: "DELETE" });
                    if (res.ok) {
                      setStatusMsg(`Deleted ${deleteTarget.label}.`);
                      setDeleteTarget(null);
                      loadTabData();
                    } else {
                      const d = await res.json();
                      setStatusMsg(d.error || "Failed to delete item.");
                      setDeleteTarget(null);
                    }
                  } finally {
                    setDeleteLoading(false);
                  }
                }}
                className="inline-flex h-11 items-center justify-center rounded-full bg-red-700 px-6 text-sm font-semibold text-white transition-colors hover:bg-red-800 disabled:opacity-60"
              >
                {deleteLoading ? "Deleting..." : "Delete"}
              </button>
            </>
          }
        >
          <p className="text-sm text-[#202520]/85">
            Are you sure you want to delete <span className="font-semibold text-[#172E23]">{deleteTarget?.label}</span>? This action cannot be undone.
          </p>
        </AdminModal>

        {admin?.role === "super_admin" && boundaryEditorOpen && (
          <DynamicFarmBoundaryEditorModal
            open={boundaryEditorOpen}
            onClose={() => setBoundaryEditorOpen(false)}
            farmId={editingFarmId}
            farmName={newFarm.name}
            farmLat={newFarm.approximateLat ? Number(newFarm.approximateLat) : null}
            farmLng={newFarm.approximateLng ? Number(newFarm.approximateLng) : null}
            onDraftChange={(draft) => setBoundaryDraft(draft)}
          />
        )}
    </>
  );
}

