"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Building2,
  Camera,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Download,
  ExternalLink,
  History,
  Link2,
  Network,
  Pencil,
  Plus,
  Printer,
  ShieldAlert,
  Sprout,
  Trash2,
  Upload,
  User,
} from "lucide-react";
import { AdminModal } from "@/components/AdminModal";
import { DeleteMembersConfirmModal } from "@/components/admin/DeleteMembersConfirmModal";
import { IdCardPreview } from "@/components/id-card/IdCardRenderer";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { MemberAvatar } from "@/components/ui/MemberAvatar";
import { MobileRowActionMenu } from "@/components/admin/MobileManagementPrimitives";
import { PsgcAddressSelector } from "@/components/ui/PsgcAddressSelector";
import { toast } from "@/components/ui/toast";
import { downloadIdCardSidePng } from "@/lib/id-card-canvas";
import {
  buildMembershipIdsPdfBytes,
  triggerPdfDownload,
} from "@/lib/id-card-pdf";
import {
  createDefaultIdTemplateConfig,
  type IdCardMemberData,
  type IdTemplateRecord,
} from "@/lib/id-template";
import {
  canApproveMembers,
  canDeleteMembers,
  canDownloadPrintableIds,
} from "@/lib/roles";
import { formatConsentSourceLabel } from "@/lib/membership-consent";
import { getPublicDirectoryEligibilityStatus } from "@/lib/public-directory-eligibility";
import { INTEREST_AREAS, SEX_ASSIGNED_AT_BIRTH_OPTIONS } from "@/lib/validation";
import { formatFailureCategoryLabel } from "@/lib/email";
import { UI } from "@/lib/ui";

type ProfileTab = "overview" | "chapter" | "officers" | "farms" | "history";

interface MemberProfilePayload {
  member: {
    id: number;
    membershipNumber: string | null;
    fullName: string;
    firstName?: string | null;
    middleName?: string | null;
    lastName?: string | null;
    email: string;
    contactNumber: string;
    province: string;
    municipality: string;
    barangay: string;
    chapterId: number | null;
    chapterAffiliationText: string | null;
    birthDate: string;
    sexAssignedAtBirth?: string | null;
    interestArea: string;
    programsReceived?: string[] | null;
    rsbsaRegistered?: boolean | null;
    ncfrsRegistered?: boolean | null;
    guardianName?: string | null;
    guardianContact?: string | null;
    emergencyContactName?: string | null;
    emergencyContactNumber?: string | null;
    emergencyContactAddress?: string | null;
    registrationStatus: string;
    verificationStatus: string;
    approvalStatus: string;
    approvedAt: string | null;
    isRevoked: boolean;
    revokedAt: string | null;
    revocationReason: string | null;
    isArchived: boolean;
    archivedAt: string | null;
    archiveReason: string | null;
    orientationStatus: string;
    profileImageKey: string | null;
    profilePhotoUrl: string | null;
    pendingPhotoUrl?: string | null;
    photoReviewStatus?: string;
    photoReviewNotes?: string | null;
    photoPublicConsent: boolean;
    publicDirectorySlug?: string | null;
    publicDirectoryConsent?: boolean;
    publicDirectoryConsentAt?: string | null;
    publicDirectoryWithdrawnAt?: string | null;
    publicDirectorySuppressed?: boolean;
    publicDirectoryUpdatedAt?: string | null;
    publicDirectoryConsentSource?: string | null;
    publicDirectoryConsentBasis?: string | null;
    termsVersion?: string | null;
    privacyConsentAt?: string | null;
    createdAt: string;
    age: number | null;
    isMinor: boolean;
    chapter: {
      id: number;
      name: string;
      slug: string;
      municipality: string;
      province: string;
    } | null;
  };
  chapterHistory: Array<{
    id: number;
    chapterId: number;
    chapterName: string;
    joinedAt: string;
    leftAt: string | null;
    assignmentReason: string;
    leftReason: string | null;
  }>;
  officerAssignments: Array<{
    id: number;
    positionId: number;
    positionTitle: string;
    chartId: number;
    chartTitle: string;
    scopeType: string;
    chapterId: number | null;
    startDate: string;
    endDate: string | null;
    termLabel: string | null;
    publicConsent: boolean;
    status: string;
    notes: string | null;
  }>;
  farms: Array<{
    linkId: number;
    relationshipType: string;
    isPrimary: boolean;
    notes: string | null;
    farmId: number;
    slug: string;
    name: string;
    publicLocationLabel: string;
    municipality: string;
    province: string;
    offerings: Array<{ name: string; category: string }>;
    imageUrl: string | null;
    isPublished: boolean;
  }>;
  membershipRecords: Array<{
    id: number;
    recordType: string;
    notes: string;
    createdAt: string;
  }>;
  allFarms: Array<{
    id: number;
    name: string;
    municipality: string;
    province: string;
    isPublished: boolean;
  }>;
  consentHistory?: Array<{
    id: number;
    actorType: string;
    actorId: string;
    action: string;
    details: Record<string, unknown> | null;
    createdAt: string;
  }>;
  approvalNotification?: {
    status: "pending" | "sending" | "accepted" | "failed";
    providerMessageId: string | null;
    attemptCount: number;
    failureCategory: string | null;
    lastAttemptedAt: string;
    lastAcceptedAt: string | null;
    cooldownRemainingSeconds: number;
  } | null;
}

const RELATIONSHIP_LABELS: Record<string, string> = {
  owner: "Owner",
  steward: "Steward / Manager",
  member_affiliated: "Member-Affiliated",
};

const VALID_PROFILE_TABS = new Set<ProfileTab>([
  "overview",
  "chapter",
  "officers",
  "farms",
  "history",
]);

export function MemberProfileClient({
  memberId,
  adminRole,
}: {
  memberId: number;
  adminName?: string;
  adminRole?: string;
}) {
  const canEditDetails = adminRole === "super_admin" || adminRole === "admin";
  const canApprove = canApproveMembers(adminRole ?? "");
  const isSuperAdmin = adminRole === "super_admin";
  const canDeleteMember = canDeleteMembers(adminRole ?? "");
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [retryEmailBusy, setRetryEmailBusy] = useState(false);
  const [resendConfirmOpen, setResendConfirmOpen] = useState(false);
  const [statusActionBusy, setStatusActionBusy] = useState(false);
  const [revokeModalOpen, setRevokeModalOpen] = useState(false);
  const [revokeReason, setRevokeReason] = useState("");
  const [revokeError, setRevokeError] = useState("");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab") as ProfileTab | null;
  const tab: ProfileTab = rawTab && VALID_PROFILE_TABS.has(rawTab) ? rawTab : "overview";

  const setTab = useCallback(
    (nextTab: ProfileTab) => {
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

  const [data, setData] = useState<MemberProfilePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  // Photo Upload Modal
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [photoReviewBusy, setPhotoReviewBusy] = useState(false);

  // Record Documented Directory Consent Modal (Super Admin only)
  const [recordConsentOpen, setRecordConsentOpen] = useState(false);
  const [consentBasis, setConsentBasis] = useState("");
  const [confirmPostWithdrawal, setConfirmPostWithdrawal] = useState(false);
  const [recordConsentBusy, setRecordConsentBusy] = useState(false);
  const [recordConsentError, setRecordConsentError] = useState("");
  const [directoryToggleBusy, setDirectoryToggleBusy] = useState(false);

  // Digital ID Modal
  const [idModalOpen, setIdModalOpen] = useState(false);
  const [idLoading, setIdLoading] = useState(false);
  const [idError, setIdError] = useState("");
  const [idPayload, setIdPayload] = useState<{
    member: IdCardMemberData;
    activeTemplate: IdTemplateRecord | null;
  } | null>(null);
  const [idExportingSide, setIdExportingSide] = useState<
    "front" | "back" | "pdf_sheet" | "pdf_cropped" | null
  >(null);

  // Edit Member Details Modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState("");
  const [editForm, setEditForm] = useState({
    firstName: "",
    middleName: "",
    lastName: "",
    fullName: "",
    email: "",
    contactNumber: "",
    province: "",
    municipality: "",
    barangay: "",
    provinceCode: "",
    cityCode: "",
    barangayCode: "",
    addressDetails: "",
    manualAddressFallback: false,
    birthDate: "",
    sexAssignedAtBirth: "",
    interestArea: "",
    guardianName: "",
    guardianContact: "",
    emergencyContactName: "",
    emergencyContactNumber: "",
    emergencyContactAddress: "",
  });

  // Link Existing Farm Modal
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkFarmId, setLinkFarmId] = useState("");
  const [linkRelType, setLinkRelType] = useState("steward");
  const [linkNotes, setLinkNotes] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);

  // Add Farm for Member Modal
  const [addFarmOpen, setAddFarmOpen] = useState(false);
  const [newFarm, setNewFarm] = useState({
    name: "",
    ownerDisplayName: "",
    relationshipType: "steward",
    province: "Oriental Mindoro",
    municipality: "Calapan City",
    publicLocationLabel: "",
    description: "",
    productCategories: "",
    publicContact: "",
    isPublished: false,
  });
  const [addFarmBusy, setAddFarmBusy] = useState(false);

  const loadProfile = useCallback(async () => {
    setError("");
    const res = await fetch(`/api/admin/members/${memberId}`);
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Failed to load member profile.");
      setLoading(false);
      return;
    }
    setData(json);
    setLoading(false);
  }, [memberId]);

  useEffect(() => {
    let active = true;
    fetch(`/api/admin/members/${memberId}`)
      .then(async (res) => {
        const json = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(json.error || "Failed to load member profile.");
          setLoading(false);
          return;
        }
        setData(json);
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setError("Network error loading member profile.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [memberId]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  async function handlePhotoUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) return;
    setPhotoBusy(true);
    setPhotoError("");
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      const res = await fetch(`/api/admin/members/${memberId}/photo`, {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        setPhotoError(json.error || "Failed to upload photo.");
        return;
      }
      setPhotoModalOpen(false);
      setSelectedFile(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setFeedback("Member profile photo updated.");
      await loadProfile();
    } finally {
      setPhotoBusy(false);
    }
  }

  async function handlePhotoRemove() {
    setPhotoBusy(true);
    setPhotoError("");
    try {
      const res = await fetch(`/api/admin/members/${memberId}/photo`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setPhotoError(json.error || "Failed to remove photo.");
        return;
      }
      setPhotoModalOpen(false);
      setFeedback("Member profile photo removed.");
      await loadProfile();
    } finally {
      setPhotoBusy(false);
    }
  }

  async function handleTogglePhotoConsent(nextConsent: boolean) {
    setError("");
    setFeedback("");
    const res = await fetch(`/api/admin/members/${memberId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_photo_consent",
        photoPublicConsent: nextConsent,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Failed to update photo consent.");
      return;
    }
    setFeedback(
      nextConsent
        ? "Public photo publication authorized for eligible published officer roles."
        : "Member profile photo set to private (admin-only)."
    );
    await loadProfile();
  }

  async function handleLinkExistingFarm(e: React.FormEvent) {
    e.preventDefault();
    if (!linkFarmId) return;
    setLinkBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/members/${memberId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "link_farm",
          farmId: Number(linkFarmId),
          relationshipType: linkRelType,
          notes: linkNotes,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to link farm.");
        return;
      }
      setLinkModalOpen(false);
      setLinkFarmId("");
      setLinkNotes("");
      setFeedback("Farm linked to member profile.");
      await loadProfile();
    } finally {
      setLinkBusy(false);
    }
  }

  async function handleUnlinkFarm(farmId: number) {
    setError("");
    const res = await fetch(`/api/admin/members/${memberId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "unlink_farm", farmId }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Failed to unlink farm.");
      return;
    }
    setFeedback("Farm association removed from member.");
    await loadProfile();
  }

  async function handleCreateFarmForMember(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    setAddFarmBusy(true);
    setError("");
    try {
      const categories = newFarm.productCategories
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);
      const res = await fetch("/api/admin/farms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newFarm.name,
          chapterId: data.member.chapterId ?? null,
          primaryMemberId: data.member.id,
          primaryRelationshipType: newFarm.relationshipType,
          ownerDisplayName: newFarm.ownerDisplayName || data.member.fullName,
          province: newFarm.province,
          municipality: newFarm.municipality,
          publicLocationLabel:
            newFarm.publicLocationLabel || `${newFarm.municipality}, ${newFarm.province}`,
          description: newFarm.description,
          productCategories: categories,
          offerings: [],
          publicContact: newFarm.publicContact || null,
          locationConsent: false,
          isPublished: newFarm.isPublished,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to create farm.");
        return;
      }
      setAddFarmOpen(false);
      setNewFarm({
        name: "",
        ownerDisplayName: "",
        relationshipType: "steward",
        province: "Oriental Mindoro",
        municipality: "Calapan City",
        publicLocationLabel: "",
        description: "",
        productCategories: "",
        publicContact: "",
        isPublished: false,
      });
      setFeedback("Farm created and linked to member.");
      await loadProfile();
    } finally {
      setAddFarmBusy(false);
    }
  }

  const tabNavRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const activeEl = tabNavRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    activeEl?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [tab]);

  const m = data?.member;

  const openDigitalIdModal = async () => {
    setIdModalOpen(true);
    setIdLoading(true);
    setIdError("");
    try {
      const res = await fetch(`/api/admin/members/${memberId}/digital-id`);
      const json = await res.json();
      if (!res.ok) {
        setIdError(json.error || "Unable to load Digital ID.");
        setIdPayload(null);
        return;
      }
      setIdPayload({
        member: {
          membershipNumber: json.membershipNumber,
          fullName: json.fullName,
          lastName: json.lastName,
          firstName: json.firstName,
          middleName: json.middleName,
          birthDate: json.birthDate,
          address: json.address,
          sexAssignedAtBirth: json.sexAssignedAtBirth,
          contactNumber: json.contactNumber,
          chapterName: json.chapterName,
          dateIssued: json.dateIssued,
          province: json.province,
          municipality: json.municipality,
          approvalStatus: json.approvalStatus,
          verificationStatus: json.verificationStatus,
          profilePhotoUrl: json.profilePhotoUrl,
          emergencyContactName: json.emergencyContactName,
          emergencyContactNumber: json.emergencyContactNumber,
          emergencyContactAddress: json.emergencyContactAddress,
          qrDataUrl: json.qrDataUrl,
        },
        activeTemplate: json.activeTemplate ?? null,
      });
    } catch {
      setIdError("Network error while loading Digital ID.");
    } finally {
      setIdLoading(false);
    }
  };

  return (
    <div className="space-y-3 text-[#202520] lg:space-y-6">
      <div className="flex items-center justify-between gap-2">
        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 items-center gap-1.5 text-xs text-[#828D6C]"
        >
          <Link
            href="/admin/members"
            className="shrink-0 font-medium text-[#172E23] hover:underline"
          >
            Members &amp; IDs
          </Link>
          <span aria-hidden="true" className="shrink-0">/</span>
          <span className="truncate">{m ? m.fullName : `Member #${memberId}`}</span>
        </nav>

        <Link
          href="/admin/members"
          className="hidden items-center gap-1.5 rounded-full border border-[#172E23]/20 bg-white px-4 py-1.5 text-xs font-medium text-[#172E23] transition-colors hover:bg-[#F5F4EE] lg:inline-flex"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Members
        </Link>
      </div>

      <div>
        {feedback && (
          <div
            role="status"
            className="mb-5 rounded-xl border border-[#172E23]/20 bg-white px-4 py-3 text-sm text-[#172E23]"
          >
            {feedback}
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

        {loading || !m ? (
          <div className="rounded-2xl border border-[#172E23]/12 bg-white p-12 text-center text-sm text-[#828D6C]">
            {loading ? "Loading member profile..." : error || "Member not found."}
          </div>
        ) : (
          <div className="space-y-4 lg:space-y-6">
            {/* Profile Hero Card */}
            <section className="rounded-2xl border border-[#172E23]/12 bg-white p-4 lg:p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center lg:gap-6">
                <div className="flex items-center gap-3.5 lg:gap-5">
                  <div className="shrink-0 lg:hidden">
                    <MemberAvatar
                      src={m.profilePhotoUrl}
                      name={m.fullName}
                      size="md"
                    />
                  </div>
                  <div className="hidden shrink-0 lg:block">
                    <MemberAvatar
                      src={m.profilePhotoUrl}
                      name={m.fullName}
                      size="xl"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 lg:gap-2">
                      <h1 className="text-lg font-semibold leading-snug text-[#172E23] lg:text-2xl">
                        {m.fullName}
                      </h1>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize lg:px-2.5 lg:text-xs ${
                          m.isRevoked
                            ? "bg-red-100 text-red-800"
                            : m.isArchived
                              ? "bg-[#202520]/10 text-[#202520]/75"
                              : m.approvalStatus === "approved"
                                ? "bg-[#DCEB97] text-[#172E23]"
                                : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {m.isRevoked
                          ? "Pending (Revoked)"
                          : m.isArchived
                            ? "Archived"
                            : m.approvalStatus}
                      </span>
                      {m.isMinor && (
                        <span className="rounded-full bg-[#F5F4EE] px-2 py-0.5 text-[11px] font-medium text-[#828D6C] lg:px-2.5 lg:text-xs">
                          Minor
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate font-mono text-xs text-[#828D6C] lg:mt-1">
                      {m.membershipNumber
                        ? m.membershipNumber
                        : "Pending ID"}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[#202520]/70 lg:mt-1">
                      {m.chapter
                        ? `${m.chapter.name} (${m.chapter.municipality})`
                        : m.chapterAffiliationText || "Independent / Unassigned Chapter"}
                    </p>
                  </div>
                </div>

                {/* Compact Mobile Action Row: [ Photo ] [ Digital ID ] [ ••• ] */}
                <div className="flex items-center gap-2 lg:hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoError("");
                      setSelectedFile(null);
                      setPreviewUrl(null);
                      setPhotoModalOpen(true);
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#172E23]/20 bg-white px-3.5 text-xs font-semibold text-[#172E23] transition-colors hover:bg-[#F5F4EE]"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Photo</span>
                  </button>
                  {m.approvalStatus === "approved" &&
                    m.membershipNumber &&
                    !m.isRevoked &&
                    !m.isArchived && (
                      <button
                        type="button"
                        onClick={openDigitalIdModal}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#172E23] px-3.5 text-xs font-semibold text-[#DCEB97] transition-colors hover:bg-[#172E23]/90"
                      >
                        <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Digital ID</span>
                      </button>
                    )}
                  {(m.chapter ||
                    canEditDetails ||
                    canApprove ||
                    canDeleteMember) && (
                    <MobileRowActionMenu
                      recordTitle={m.fullName}
                      items={[
                        ...(!m.isRevoked &&
                        !m.isArchived &&
                        m.approvalStatus !== "approved" &&
                        canApprove
                          ? [
                              {
                                label: "Approve Application",
                                tone: "primary" as const,
                                onClick: async () => {
                                  setStatusActionBusy(true);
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
                                      item?: { membershipNumber?: string };
                                      emailNotification?: { status?: string };
                                    };
                                    if (!res.ok) {
                                      toast.error(d.error || "Unable to approve member.");
                                      return;
                                    }
                                    const emailStatus = d.emailNotification?.status;
                                    const msg =
                                      emailStatus === "accepted"
                                        ? "Member approved. Approval email submitted to Brevo."
                                        : emailStatus === "failed"
                                          ? "Member approved, but the notification email failed. You can retry from the Member Profile."
                                          : `Member approved (${d.item?.membershipNumber ?? ""}).`;
                                    if (emailStatus === "failed") {
                                      toast.error(msg);
                                    } else {
                                      toast.success(msg);
                                    }
                                    await loadProfile();
                                  } finally {
                                    setStatusActionBusy(false);
                                  }
                                },
                              },
                            ]
                          : []),
                        ...((m.isRevoked || m.isArchived) &&
                        (!m.isRevoked || isSuperAdmin)
                          ? [
                              {
                                label: m.isRevoked
                                  ? "Restore to Pending"
                                  : "Restore Record",
                                tone: "primary" as const,
                                onClick: async () => {
                                  setStatusActionBusy(true);
                                  try {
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
                                      toast.error(d.error || "Unable to restore member.");
                                      return;
                                    }
                                    toast.success(
                                      `Restored ${m.fullName} to Pending review.`
                                    );
                                    await loadProfile();
                                  } finally {
                                    setStatusActionBusy(false);
                                  }
                                },
                              },
                            ]
                          : []),
                        ...(!m.isRevoked &&
                        !m.isArchived &&
                        m.approvalStatus === "approved" &&
                        canApprove
                          ? [
                              {
                                label: "Revoke Membership",
                                tone: "danger" as const,
                                onClick: () => {
                                  setRevokeError("");
                                  setRevokeReason("");
                                  setRevokeModalOpen(true);
                                },
                              },
                            ]
                          : []),
                        ...(m.chapter
                          ? [
                              {
                                label: "Open Chapter Workspace",
                                tone: "primary" as const,
                                onClick: () =>
                                  router.push(`/admin/chapters/${m.chapter!.id}`),
                              },
                            ]
                          : []),
                        ...(canEditDetails
                          ? [
                              {
                                label: "Edit Member Details",
                                onClick: () => {
                                  setEditError("");
                                  setEditForm({
                                    firstName: m.firstName ?? "",
                                    middleName: m.middleName ?? "",
                                    lastName: m.lastName ?? "",
                                    fullName: m.fullName,
                                    email: m.email,
                                    contactNumber: m.contactNumber,
                                    province: m.province,
                                    municipality: m.municipality,
                                    barangay: m.barangay,
                                    provinceCode: "",
                                    cityCode: "",
                                    barangayCode: "",
                                    addressDetails: "",
                                    manualAddressFallback: false,
                                    birthDate: m.birthDate,
                                    sexAssignedAtBirth: m.sexAssignedAtBirth ?? "",
                                    interestArea: m.interestArea,
                                    guardianName: m.guardianName ?? "",
                                    guardianContact: m.guardianContact ?? "",
                                    emergencyContactName: m.emergencyContactName ?? "",
                                    emergencyContactNumber: m.emergencyContactNumber ?? "",
                                    emergencyContactAddress: m.emergencyContactAddress ?? "",
                                  });
                                  setEditModalOpen(true);
                                },
                              },
                            ]
                          : []),
                        ...(canDeleteMember
                          ? [
                              {
                                label: "Delete Member",
                                tone: "danger" as const,
                                onClick: () => {
                                  setDeleteError("");
                                  setDeleteModalOpen(true);
                                },
                              },
                            ]
                          : []),
                      ]}
                    />
                  )}
                </div>

                {/* Desktop Action Buttons */}
                <div className="hidden flex-wrap items-center gap-2.5 lg:flex">
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoError("");
                      setSelectedFile(null);
                      setPreviewUrl(null);
                      setPhotoModalOpen(true);
                    }}
                    className={UI.btnSecondary}
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    {m.profilePhotoUrl ? "Change Photo" : "Upload Photo"}
                  </button>
                  {m.approvalStatus === "approved" &&
                    m.membershipNumber &&
                    !m.isRevoked &&
                    !m.isArchived && (
                      <button
                        type="button"
                        onClick={openDigitalIdModal}
                        className={UI.btnSecondary}
                      >
                        <CreditCard className="h-4 w-4" aria-hidden="true" />
                        Digital ID
                      </button>
                    )}
                  {m.chapter && (
                    <Link
                      href={`/admin/chapters/${m.chapter.id}`}
                      className={UI.btnPrimary}
                    >
                      <Building2 className="h-4 w-4" aria-hidden="true" />
                      Chapter Workspace
                    </Link>
                  )}
                  {!m.isRevoked &&
                    !m.isArchived &&
                    m.approvalStatus !== "approved" &&
                    canApprove && (
                      <button
                        type="button"
                        disabled={statusActionBusy}
                        onClick={async () => {
                          setStatusActionBusy(true);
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
                              item?: { membershipNumber?: string };
                              emailNotification?: { status?: string };
                            };
                            if (!res.ok) {
                              toast.error(d.error || "Unable to approve member.");
                              return;
                            }
                            const emailStatus = d.emailNotification?.status;
                            const msg =
                              emailStatus === "accepted"
                                ? "Member approved. Approval email submitted to Brevo."
                                : emailStatus === "failed"
                                  ? "Member approved, but the notification email failed. You can retry from the Member Profile."
                                  : `Member approved (${d.item?.membershipNumber ?? ""}).`;
                            if (emailStatus === "failed") {
                              toast.error(msg);
                            } else {
                              toast.success(msg);
                            }
                            await loadProfile();
                          } finally {
                            setStatusActionBusy(false);
                          }
                        }}
                        className={UI.btnPrimary}
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        {statusActionBusy ? "Approving..." : "Approve"}
                      </button>
                    )}
                  {(m.isRevoked || m.isArchived) &&
                    (!m.isRevoked || isSuperAdmin) && (
                      <button
                        type="button"
                        disabled={statusActionBusy}
                        onClick={async () => {
                          setStatusActionBusy(true);
                          try {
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
                              toast.error(d.error || "Unable to restore member.");
                              return;
                            }
                            toast.success(`Restored ${m.fullName} to Pending review.`);
                            await loadProfile();
                          } finally {
                            setStatusActionBusy(false);
                          }
                        }}
                        className={UI.btnSecondary}
                      >
                        {statusActionBusy ? "Restoring..." : "Restore"}
                      </button>
                    )}
                  {!m.isRevoked &&
                    !m.isArchived &&
                    m.approvalStatus === "approved" &&
                    canApprove && (
                      <button
                        type="button"
                        disabled={statusActionBusy}
                        onClick={() => {
                          setRevokeError("");
                          setRevokeReason("");
                          setRevokeModalOpen(true);
                        }}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-red-700/35 bg-white px-4 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50"
                      >
                        <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                        Revoke
                      </button>
                    )}
                  {canDeleteMember && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError("");
                        setDeleteModalOpen(true);
                      }}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-red-700/35 bg-red-50 px-4 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      Delete Member
                    </button>
                  )}
                </div>
              </div>

              {/* Pending Member Photo Review */}
              {m.pendingPhotoUrl && (
                <div className="mt-5 flex flex-col justify-between gap-4 rounded-xl border border-amber-700/25 bg-amber-50 p-4 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-3.5">
                    <img
                      src={m.pendingPhotoUrl}
                      alt={`${m.fullName} pending ID photo`}
                      className="h-16 w-12 shrink-0 rounded-lg border border-amber-700/25 bg-white object-cover"
                    />
                    <div>
                      <p className="text-xs font-semibold text-amber-950">
                        Pending ID Photo Submission (Awaiting Review)
                      </p>
                      <p className="mt-0.5 text-xs text-amber-900/80">
                        {m.profilePhotoUrl
                          ? "The current approved photo remains active on official IDs until you approve this replacement."
                          : "Member has no active ID photo yet. Approving will set this as their official ID photo."}
                      </p>
                    </div>
                  </div>
                  {canEditDetails && (
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={photoReviewBusy}
                        onClick={async () => {
                          setPhotoReviewBusy(true);
                          try {
                            const res = await fetch(`/api/admin/members/${memberId}/photo`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ action: "approve_pending" }),
                            });
                            const json = await res.json();
                            if (!res.ok) {
                              toast.error(json.error || "Failed to approve photo.");
                              return;
                            }
                            toast.success("Member ID photo approved.");
                            await loadProfile();
                          } catch {
                            toast.error("Network error while approving photo.");
                          } finally {
                            setPhotoReviewBusy(false);
                          }
                        }}
                        className={UI.btnPrimary}
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Approve Photo
                      </button>
                      <button
                        type="button"
                        disabled={photoReviewBusy}
                        onClick={async () => {
                          setPhotoReviewBusy(true);
                          try {
                            const res = await fetch(`/api/admin/members/${memberId}/photo`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ action: "reject_pending" }),
                            });
                            const json = await res.json();
                            if (!res.ok) {
                              toast.error(json.error || "Failed to reject photo.");
                              return;
                            }
                            toast.info("Pending photo rejected. Previous photo preserved.");
                            await loadProfile();
                          } catch {
                            toast.error("Network error while rejecting photo.");
                          } finally {
                            setPhotoReviewBusy(false);
                          }
                        }}
                        className="inline-flex h-11 items-center justify-center rounded-full border border-red-700/25 bg-white px-5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                      >
                        Reject Photo
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Photo Privacy Control */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#172E23]/10 bg-[#F5F4EE]/70 px-4 py-3 text-xs">
                <div className="flex items-center gap-2 text-[#172E23]">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-[#828D6C]" aria-hidden="true" />
                  <span>
                    {m.isMinor
                      ? "Minor privacy safeguard active: profile photos for members under 18 remain private (admin-only)."
                      : m.photoPublicConsent
                        ? "Photo authorized for public display when assigned to a published organizational chart position."
                        : "Profile photo is private by default (visible to authorized admins only)."}
                  </span>
                </div>
                {!m.isMinor && m.profilePhotoUrl && (
                  <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[#172E23]">
                    <input
                      type="checkbox"
                      checked={m.photoPublicConsent}
                      onChange={(e) => handleTogglePhotoConsent(e.target.checked)}
                    />
                    Authorize Public Photo Display
                  </label>
                )}
              </div>
            </section>

            {/* Tabs — single-row scrollable on mobile, wrapping on desktop */}
            <nav
              ref={tabNavRef}
              aria-label="Member profile sections"
              className="no-scrollbar flex flex-nowrap gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible lg:pb-0"
            >
              {(
                [
                  { id: "overview", label: "Overview", icon: User },
                  { id: "chapter", label: "Chapter", icon: Building2 },
                  {
                    id: "officers",
                    label: `Positions (${data.officerAssignments.length})`,
                    icon: Network,
                  },
                  {
                    id: "farms",
                    label: `Farms (${data.farms.length})`,
                    icon: Sprout,
                  },
                  {
                    id: "history",
                    label: `History (${data.membershipRecords.length})`,
                    icon: History,
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => setTab(item.id)}
                    className={`shrink-0 whitespace-nowrap ${
                      active ? UI.chipActive : UI.chipInactive
                    }`}
                  >
                    <Icon className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    {item.label}
                  </button>
                );
              })}
            </nav>

            {/* Tab Content */}
            {tab === "overview" && (
              <section className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:gap-6">
                <div className="rounded-2xl border border-[#172E23]/12 bg-white p-3.5 lg:p-6">
                  <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#828D6C] lg:text-sm">
                    Membership &amp; Status
                  </h2>
                  <dl className="mt-3 space-y-2 text-xs sm:text-sm lg:mt-4 lg:space-y-3">
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#828D6C]">Membership ID</dt>
                      <dd className="font-mono font-medium text-[#172E23]">
                        {m.membershipNumber || "Pending Approval"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#828D6C]">Approval Status</dt>
                      <dd className="font-medium capitalize text-[#172E23]">
                        {m.approvalStatus}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#828D6C]">Email Verification</dt>
                      <dd className="font-medium capitalize text-[#172E23]">
                        {m.verificationStatus.replace("_", " ")}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#828D6C]">Orientation</dt>
                      <dd className="font-medium capitalize text-[#172E23]">
                        {m.orientationStatus}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#828D6C]">Registered</dt>
                      <dd className="text-[#172E23]">
                        {new Date(m.createdAt).toLocaleDateString()}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#828D6C]">Approved Date</dt>
                      <dd className="text-[#172E23]">
                        {m.approvedAt ? new Date(m.approvedAt).toLocaleDateString() : "—"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#828D6C]">RSBSA Registered</dt>
                      <dd className="font-medium text-[#172E23]">
                        {m.rsbsaRegistered === true
                          ? "Yes"
                          : m.rsbsaRegistered === false
                            ? "No"
                            : "Not Provided"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#828D6C]">NCFRS Registered</dt>
                      <dd className="font-medium text-[#172E23]">
                        {m.ncfrsRegistered === true
                          ? "Yes"
                          : m.ncfrsRegistered === false
                            ? "No"
                            : "Not Provided"}
                      </dd>
                    </div>
                    <div className="border-t border-[#172E23]/10 pt-2">
                      <dt className="text-[#828D6C]">4-H / DA Programs Received</dt>
                      <dd className="mt-1 text-[#172E23]">
                        {Array.isArray(m.programsReceived) &&
                        m.programsReceived.length > 0 ? (
                          <ul className="list-disc space-y-0.5 pl-4">
                            {m.programsReceived.map((prog, idx) => (
                              <li key={idx}>{prog}</li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-[#828D6C]">None provided</span>
                        )}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-2xl border border-[#172E23]/12 bg-white p-3.5 lg:p-6">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#828D6C] lg:text-sm">
                      Personal &amp; Contact (Admin-Only)
                    </h2>
                    {canEditDetails && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditError("");
                          setEditForm({
                            firstName: m.firstName ?? "",
                            middleName: m.middleName ?? "",
                            lastName: m.lastName ?? "",
                            fullName: m.fullName,
                            email: m.email,
                            contactNumber: m.contactNumber,
                            province: m.province,
                            municipality: m.municipality,
                            barangay: m.barangay,
                            provinceCode: "",
                            cityCode: "",
                            barangayCode: "",
                            addressDetails: "",
                            manualAddressFallback: false,
                            birthDate: m.birthDate,
                            sexAssignedAtBirth: m.sexAssignedAtBirth ?? "",
                            interestArea: m.interestArea,
                            guardianName: m.guardianName ?? "",
                            guardianContact: m.guardianContact ?? "",
                            emergencyContactName: m.emergencyContactName ?? "",
                            emergencyContactNumber: m.emergencyContactNumber ?? "",
                            emergencyContactAddress: m.emergencyContactAddress ?? "",
                          });
                          setEditModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/20 bg-[#F5F4EE] px-3 py-1 text-xs font-medium text-[#172E23] hover:bg-[#DCEB97]/40"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        Edit Details
                      </button>
                    )}
                  </div>
                  <dl className="mt-4 space-y-3 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#828D6C]">First Name</dt>
                      <dd className="font-medium text-[#172E23]">
                        {m.firstName || "Not Provided"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#828D6C]">Middle Name</dt>
                      <dd className="font-medium text-[#172E23]">
                        {m.middleName || "Not Provided"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#828D6C]">Last Name</dt>
                      <dd className="font-medium text-[#172E23]">
                        {m.lastName || "Not Provided"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#828D6C]">Sex Assigned at Birth</dt>
                      <dd className="font-medium text-[#172E23]">
                        {m.sexAssignedAtBirth || "Not Provided"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#828D6C]">Email</dt>
                      <dd className="font-medium text-[#172E23]">{m.email}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#828D6C]">Contact Number</dt>
                      <dd className="font-medium text-[#172E23]">{m.contactNumber}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#828D6C]">Date of Birth</dt>
                      <dd className="text-[#172E23]">
                        {m.birthDate} {m.age !== null ? `(${m.age} yrs)` : ""}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#828D6C]">Address</dt>
                      <dd className="text-right text-[#172E23]">
                        Brgy. {m.barangay}, {m.municipality}, {m.province}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#828D6C]">Primary Interest</dt>
                      <dd className="font-medium text-[#172E23]">{m.interestArea}</dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-2xl border border-[#172E23]/12 bg-white p-6 md:col-span-2">
                  <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-[#828D6C]">
                    Emergency Contact (Official ID Back)
                  </h2>
                  <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
                    <div>
                      <dt className="text-[#828D6C]">Emergency Contact Name</dt>
                      <dd className="mt-1 font-medium text-[#172E23]">
                        {m.emergencyContactName || "Not Provided"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#828D6C]">Emergency Contact Number</dt>
                      <dd className="mt-1 font-medium text-[#172E23]">
                        {m.emergencyContactNumber || "Not Provided"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#828D6C]">Emergency Contact Address</dt>
                      <dd className="mt-1 font-medium text-[#172E23]">
                        {m.emergencyContactAddress || "Not Provided"}
                      </dd>
                    </div>
                  </dl>
                </div>

                {m.approvalStatus === "approved" && !m.isRevoked && !m.isArchived && (
                  <div className="rounded-2xl border border-[#172E23]/12 bg-white p-6 md:col-span-2">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-2.5">
                        <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-[#828D6C]">
                          Approval Email
                        </h2>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 font-semibold ${
                              data?.approvalNotification?.status === "accepted"
                                ? "bg-[#DCEB97] text-[#172E23]"
                                : data?.approvalNotification?.status === "failed"
                                  ? "bg-red-100 text-red-800"
                                  : "bg-[#F5F4EE] text-[#172E23]/75"
                            }`}
                          >
                            {data?.approvalNotification?.status === "accepted"
                              ? "Accepted by Provider"
                              : data?.approvalNotification?.status === "failed"
                                ? "Failed"
                                : data?.approvalNotification?.status === "sending"
                                  ? "Sending"
                                  : data?.approvalNotification?.status === "pending"
                                    ? "Pending"
                                    : "Not Sent Yet"}
                          </span>
                          {data?.approvalNotification && (
                            <span className="text-[#828D6C]">
                              Attempts: {data.approvalNotification.attemptCount}
                            </span>
                          )}
                        </div>
                        <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2">
                          <div>
                            <dt className="text-[#828D6C]">Last Attempt</dt>
                            <dd className="font-medium text-[#172E23]">
                              {data?.approvalNotification?.lastAttemptedAt
                                ? new Date(
                                    data.approvalNotification.lastAttemptedAt
                                  ).toLocaleString()
                                : "None recorded"}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#828D6C]">
                              Last Successful Provider Acceptance
                            </dt>
                            <dd className="font-medium text-[#172E23]">
                              {data?.approvalNotification?.lastAcceptedAt
                                ? new Date(
                                    data.approvalNotification.lastAcceptedAt
                                  ).toLocaleString()
                                : "None yet"}
                            </dd>
                          </div>
                        </dl>
                        {data?.approvalNotification?.status === "failed" &&
                          data.approvalNotification.failureCategory && (
                            <p className="text-xs font-medium text-red-700">
                              Failure Reason:{" "}
                              {formatFailureCategoryLabel(
                                data.approvalNotification.failureCategory
                              )}
                            </p>
                          )}
                      </div>

                      {isSuperAdmin && (
                        <button
                          type="button"
                          disabled={
                            retryEmailBusy ||
                            data?.approvalNotification?.status === "sending" ||
                            (data?.approvalNotification?.cooldownRemainingSeconds ?? 0) > 0
                          }
                          onClick={() => setResendConfirmOpen(true)}
                          className={`shrink-0 ${UI.btnSecondary}`}
                        >
                          {retryEmailBusy
                            ? "Sending..."
                            : (data?.approvalNotification?.cooldownRemainingSeconds ?? 0) > 0
                              ? `Resend (${data?.approvalNotification?.cooldownRemainingSeconds}s)`
                              : "Resend Approval Email"}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Public Directory Visibility & Consent */}
                <div className="rounded-2xl border border-[#172E23]/12 bg-white p-3.5 md:col-span-2 lg:p-6">
                  {(() => {
                    const directoryStatus = getPublicDirectoryEligibilityStatus({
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

                    const isBaseEligible =
                      m.approvalStatus === "approved" &&
                      !m.isRevoked &&
                      !m.isArchived &&
                      !m.isMinor;
                    const isListingOn = directoryStatus.publicListing === "Enabled";
                    const canToggleDirectory =
                      isBaseEligible && (isListingOn ? canEditDetails : isSuperAdmin);

                    const handleToggleDirectory = async () => {
                      if (directoryToggleBusy || !canToggleDirectory) return;

                      if (isListingOn) {
                        setDirectoryToggleBusy(true);
                        try {
                          const res = await fetch(`/api/admin/members/${memberId}`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "update_directory_suppression",
                              suppressed: true,
                            }),
                          });
                          const json = await res.json();
                          if (!res.ok) {
                            toast.error(json.error || "Failed to disable public listing.");
                            return;
                          }
                          toast.success(
                            "Public directory listing turned OFF (admin-hidden). Slug and consent history preserved."
                          );
                          await loadProfile();
                        } catch {
                          toast.error("Network error while disabling public listing.");
                        } finally {
                          setDirectoryToggleBusy(false);
                        }
                        return;
                      }

                      // Turning ON
                      if (
                        directoryStatus.hasDocumentedConsent &&
                        m.publicDirectoryWithdrawnAt === null
                      ) {
                        setDirectoryToggleBusy(true);
                        try {
                          const res = await fetch(`/api/admin/members/${memberId}`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "activate_directory_listing",
                              unsuppress: true,
                            }),
                          });
                          const json = await res.json();
                          if (!res.ok) {
                            toast.error(json.error || "Failed to enable public listing.");
                            return;
                          }
                          toast.success("Public directory listing is now ON.");
                          await loadProfile();
                        } catch {
                          toast.error("Network error while enabling public listing.");
                        } finally {
                          setDirectoryToggleBusy(false);
                        }
                        return;
                      }

                      // Missing documented consent or withdrawn -> require permission confirmation
                      setConsentBasis("");
                      setConfirmPostWithdrawal(false);
                      setRecordConsentError("");
                      setRecordConsentOpen(true);
                    };

                    return (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-[#828D6C]">
                              Public 4-H Member Directory
                            </h2>
                            <p className="mt-1 text-xs text-[#202520]/70">
                              Only adult (18+), approved, active members with documented
                              permission are listed publicly.
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-3">
                            <div className="flex items-center gap-2.5 rounded-full border border-[#172E23]/15 bg-[#F5F4EE] px-3 py-1.5">
                              <span className="text-xs font-semibold text-[#172E23]">
                                Public Directory:
                              </span>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={isListingOn}
                                aria-label="Toggle Public Directory listing"
                                disabled={!canToggleDirectory || directoryToggleBusy}
                                onClick={() => void handleToggleDirectory()}
                                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                                  isListingOn ? "bg-[#172E23]" : "bg-[#828D6C]/45"
                                }`}
                              >
                                <span
                                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                    isListingOn ? "translate-x-6" : "translate-x-1"
                                  }`}
                                />
                              </button>
                              <span
                                className={`text-xs font-bold uppercase ${
                                  isListingOn ? "text-[#172E23]" : "text-[#828D6C]"
                                }`}
                              >
                                {directoryToggleBusy
                                  ? "..."
                                  : isListingOn
                                    ? "ON"
                                    : "OFF"}
                              </span>
                            </div>

                            {isSuperAdmin &&
                              isBaseEligible &&
                              !isListingOn &&
                              (!directoryStatus.hasDocumentedConsent ||
                                m.publicDirectoryWithdrawnAt !== null) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConsentBasis("");
                                    setConfirmPostWithdrawal(false);
                                    setRecordConsentError("");
                                    setRecordConsentOpen(true);
                                  }}
                                  className={UI.btnSecondary}
                                >
                                  {m.publicDirectoryConsent &&
                                  m.publicDirectoryWithdrawnAt === null
                                    ? "Verify Legacy Consent"
                                    : "Record Consent"}
                                </button>
                              )}
                          </div>
                        </div>
                        <dl className="mt-3.5 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3 lg:mt-4 lg:grid-cols-4 lg:gap-4 lg:text-sm">
                          <div>
                            <dt className="text-[#828D6C]">Public Directory</dt>
                            <dd className="mt-1 font-medium text-[#172E23]">
                              <span
                                className={
                                  isListingOn
                                    ? "inline-flex items-center rounded-full bg-[#DCEB97]/60 px-2.5 py-0.5 text-[11px] font-semibold text-[#172E23] lg:text-xs"
                                    : "inline-flex items-center rounded-full bg-[#F5F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#202520]/75 lg:text-xs"
                                }
                              >
                                {isListingOn
                                  ? "ON"
                                  : m.publicDirectorySuppressed
                                    ? "OFF (Admin Hidden)"
                                    : "OFF"}
                              </span>
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#828D6C]">Consent Status</dt>
                            <dd className="mt-1 font-medium text-[#172E23]">
                              {m.publicDirectoryWithdrawnAt
                                ? "Withdrawn by Member"
                                : m.publicDirectoryConsent &&
                                    !directoryStatus.hasDocumentedConsent
                                  ? "Granted (Metadata Missing)"
                                  : directoryStatus.consent}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#828D6C]">Directory Eligibility</dt>
                            <dd className="mt-1 font-medium text-[#172E23]">
                              <span
                                className={
                                  directoryStatus.eligibility === "Eligible"
                                    ? "inline-flex items-center rounded-full bg-[#DCEB97]/60 px-2.5 py-0.5 text-[11px] font-semibold text-[#172E23] lg:text-xs"
                                    : "inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 lg:text-xs"
                                }
                              >
                                {directoryStatus.eligibility}
                              </span>
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#828D6C]">Consent Source</dt>
                            <dd className="mt-1 font-medium text-[#172E23]">
                              {formatConsentSourceLabel(m.publicDirectoryConsentSource)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#828D6C]">Terms Version</dt>
                            <dd className="mt-1 text-[#172E23]">
                              {m.termsVersion || "—"}
                              {m.privacyConsentAt
                                ? ` (${new Date(m.privacyConsentAt).toLocaleDateString()})`
                                : ""}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#828D6C]">Consent Date</dt>
                            <dd className="mt-1 text-[#172E23]">
                              {m.publicDirectoryConsentAt
                                ? new Date(m.publicDirectoryConsentAt).toLocaleDateString()
                                : "—"}
                            </dd>
                          </div>
                          <div className="col-span-2 sm:col-span-1 lg:col-span-2">
                            <dt className="text-[#828D6C]">Public Profile Preview</dt>
                            <dd className="mt-1">
                              {directoryStatus.eligibility === "Eligible" &&
                              m.publicDirectorySlug ? (
                                <Link
                                  href={`/members/${encodeURIComponent(m.publicDirectorySlug)}`}
                                  target="_blank"
                                  className="inline-flex items-center gap-1 font-medium text-[#172E23] underline"
                                >
                                  View Public Profile
                                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                </Link>
                              ) : (
                                <span className="text-[#828D6C]">Not publicly accessible</span>
                              )}
                            </dd>
                          </div>
                        </dl>

                        {m.publicDirectoryConsentBasis && (
                          <p className="mt-3 rounded-xl bg-[#F5F4EE] px-3 py-2 text-xs text-[#202520]/80">
                            <span className="font-semibold text-[#172E23]">
                              Documented Basis:
                            </span>{" "}
                            {m.publicDirectoryConsentBasis}
                          </p>
                        )}

                        {directoryStatus.reasons.length > 0 && (
                          <details
                            open
                            className="mt-3 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950"
                          >
                            <summary className="cursor-pointer font-semibold">
                              Ineligibility Details ({directoryStatus.reasons.length})
                            </summary>
                            <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
                              {directoryStatus.reasons.map((reason) => (
                                <li key={reason}>{reason}</li>
                              ))}
                            </ul>
                          </details>
                        )}

                        {data.consentHistory && data.consentHistory.length > 0 && (
                          <details className="mt-4 rounded-xl border border-[#172E23]/12 bg-[#F5F4EE]/60 p-3 text-xs">
                            <summary className="cursor-pointer font-semibold text-[#172E23]">
                              Consent &amp; Visibility History ({data.consentHistory.length})
                            </summary>
                            <ul className="mt-2.5 space-y-1.5 border-t border-[#172E23]/10 pt-2.5 text-[#202520]/85">
                              {data.consentHistory.map((ev) => (
                                <li
                                  key={ev.id}
                                  className="flex flex-wrap items-center justify-between gap-2"
                                >
                                  <span>
                                    <strong className="text-[#172E23]">{ev.action}</strong>
                                    {ev.details &&
                                    typeof ev.details.basis === "string" &&
                                    ev.details.basis
                                      ? ` — ${ev.details.basis}`
                                      : ""}
                                  </span>
                                  <span className="text-[#828D6C]">
                                    {new Date(ev.createdAt).toLocaleString()}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}

                        <p className="mt-3 text-xs text-[#828D6C]">
                          Last visibility update:{" "}
                          {m.publicDirectoryUpdatedAt
                            ? new Date(m.publicDirectoryUpdatedAt).toLocaleDateString()
                            : "—"}
                        </p>
                      </>
                    );
                  })()}
                </div>
              </section>
            )}

            {tab === "chapter" && (
              <section className="rounded-2xl border border-[#172E23]/12 bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-[#172E23]">
                      Chapter Affiliation
                    </h2>
                    <p className="mt-1 text-sm text-[#202520]/75">
                      {m.chapter
                        ? `${m.chapter.name} — ${m.chapter.municipality}, ${m.chapter.province}`
                        : m.chapterAffiliationText || "No assigned chapter"}
                    </p>
                  </div>
                  {m.chapter && (
                    <Link
                      href={`/admin/chapters/${m.chapter.id}`}
                      className={UI.btnSecondary}
                    >
                      Open Chapter Workspace
                    </Link>
                  )}
                </div>

                <h3 className="mt-6 border-t border-[#172E23]/10 pt-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#828D6C]">
                  Chapter Assignment History
                </h3>
                {data.chapterHistory.length === 0 ? (
                  <p className="mt-3 text-sm text-[#828D6C]">
                    No chapter assignment history recorded yet.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-[#172E23]/10">
                    {data.chapterHistory.map((h) => (
                      <div
                        key={h.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                      >
                        <div>
                          <p className="font-medium text-[#172E23]">{h.chapterName}</p>
                          <p className="text-xs text-[#828D6C]">{h.assignmentReason}</p>
                        </div>
                        <div className="text-right text-xs text-[#202520]/70">
                          <p>Joined {new Date(h.joinedAt).toLocaleDateString()}</p>
                          {h.leftAt && (
                            <p>
                              Left {new Date(h.leftAt).toLocaleDateString()} ({h.leftReason})
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {tab === "officers" && (
              <section className="rounded-2xl border border-[#172E23]/12 bg-white p-6">
                <h2 className="text-base font-semibold text-[#172E23]">
                  Organizational Chart Positions
                </h2>
                {data.officerAssignments.length === 0 ? (
                  <p className="mt-3 text-sm text-[#828D6C]">
                    This member has no federation or chapter officer assignments.
                  </p>
                ) : (
                  <div className="mt-4 divide-y divide-[#172E23]/10">
                    {data.officerAssignments.map((a) => (
                      <div
                        key={a.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-[#172E23]">{a.positionTitle}</p>
                          <p className="text-xs text-[#828D6C]">{a.chartTitle}</p>
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                          <span className="text-[#202520]/75">
                            {a.termLabel || a.startDate}
                            {a.endDate ? ` – ${a.endDate}` : ""}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 font-semibold ${
                              a.status === "active"
                                ? "bg-[#DCEB97] text-[#172E23]"
                                : "bg-[#F5F4EE] text-[#828D6C]"
                            }`}
                          >
                            {a.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {tab === "farms" && (
              <section className="rounded-2xl border border-[#172E23]/12 bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-[#172E23]">
                      Associated Farms
                    </h2>
                    <p className="mt-0.5 text-xs text-[#828D6C]">
                      Link existing farms or register a new farm affiliated with this member.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setLinkModalOpen(true)}
                      className={UI.btnSecondary}
                    >
                      <Link2 className="h-4 w-4" aria-hidden="true" />
                      Link Existing Farm
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewFarm((prev) => ({
                          ...prev,
                          ownerDisplayName: m.fullName,
                          province: m.province,
                          municipality: m.municipality,
                          publicLocationLabel: `${m.municipality}, ${m.province}`,
                        }));
                        setAddFarmOpen(true);
                      }}
                      className={UI.btnPrimary}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Add Farm for Member
                    </button>
                  </div>
                </div>

                {data.farms.length === 0 ? (
                  <p className="mt-6 text-sm text-[#828D6C]">
                    No farms associated with this member yet.
                  </p>
                ) : (
                  <div className="mt-5 divide-y divide-[#172E23]/10">
                    {data.farms.map((f) => (
                      <div
                        key={f.farmId}
                        className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-[#172E23]">{f.name}</p>
                            <span className="rounded-full bg-[#F5F4EE] px-2.5 py-0.5 text-xs font-medium text-[#172E23]">
                              {RELATIONSHIP_LABELS[f.relationshipType] || f.relationshipType}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                f.isPublished
                                  ? "bg-[#DCEB97] text-[#172E23]"
                                  : "bg-[#202520]/10 text-[#202520]/70"
                              }`}
                            >
                              {f.isPublished ? "Published" : "Draft"}
                            </span>
                          </div>
                          <p className="text-xs text-[#828D6C]">{f.publicLocationLabel}</p>
                          {f.offerings && f.offerings.length > 0 && (
                            <p className="text-xs text-[#202520]/75">
                              Offerings: {f.offerings.map((o) => o.name).join(", ")}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {f.isPublished && (
                            <Link
                              href={`/farms/${f.slug}`}
                              target="_blank"
                              className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/20 px-3 py-1.5 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                            >
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              View
                            </Link>
                          )}
                          <Link
                            href="/admin/farms"
                            className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/20 px-3 py-1.5 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                          >
                            Manage in Farms
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleUnlinkFarm(f.farmId)}
                            className="inline-flex items-center gap-1 rounded-full border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                          >
                            Unlink
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {tab === "history" && (
              <section className="rounded-2xl border border-[#172E23]/12 bg-white p-6">
                <h2 className="text-base font-semibold text-[#172E23]">
                  Membership Records Timeline
                </h2>
                {data.membershipRecords.length === 0 ? (
                  <p className="mt-3 text-sm text-[#828D6C]">No membership records yet.</p>
                ) : (
                  <div className="mt-4 divide-y divide-[#172E23]/10">
                    {data.membershipRecords.map((r) => (
                      <div
                        key={r.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                      >
                        <div className="flex items-center gap-2.5">
                          <ClipboardList className="h-4 w-4 text-[#828D6C]" aria-hidden="true" />
                          <div>
                            <p className="font-medium capitalize text-[#172E23]">
                              {r.recordType.replace(/_/g, " ")}
                            </p>
                            <p className="text-xs text-[#202520]/75">{r.notes}</p>
                          </div>
                        </div>
                        <span className="text-xs text-[#828D6C]">
                          {new Date(r.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>

      {/* Photo Upload Modal */}
      <AdminModal
        open={photoModalOpen}
        onClose={() => !photoBusy && setPhotoModalOpen(false)}
        title="Member Profile Photo"
        subtitle="Upload a JPEG, PNG, or WebP image (max 5 MB)."
      >
        <form onSubmit={handlePhotoUpload} className="space-y-4">
          {photoError && (
            <div className="rounded-xl border border-red-700/30 bg-red-50 p-3 text-xs text-red-800">
              {photoError}
            </div>
          )}
          <div className="flex items-center gap-4">
            <MemberAvatar
              src={previewUrl || m?.profilePhotoUrl}
              name={m?.fullName}
              size="xl"
            />
            <div className="flex-1">
              <label className="block text-xs font-medium text-[#172E23]">
                Select Image File
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  if (previewUrl) URL.revokeObjectURL(previewUrl);
                  setSelectedFile(file);
                  setPreviewUrl(file ? URL.createObjectURL(file) : null);
                }}
                className="mt-1.5 block w-full text-xs text-[#202520] file:mr-3 file:rounded-full file:border-0 file:bg-[#172E23] file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#202520]"
              />
            </div>
          </div>
          <div className="flex flex-wrap justify-between gap-2 pt-2">
            {m?.profilePhotoUrl ? (
              <button
                type="button"
                disabled={photoBusy}
                onClick={handlePhotoRemove}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-red-200 px-4 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remove Photo
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={photoBusy}
                onClick={() => setPhotoModalOpen(false)}
                className={UI.btnSecondary}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={photoBusy || !selectedFile}
                className={UI.btnPrimary}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                {photoBusy ? "Uploading..." : "Save Photo"}
              </button>
            </div>
          </div>
        </form>
      </AdminModal>

      {/* Link Existing Farm Modal */}
      <AdminModal
        open={linkModalOpen}
        onClose={() => !linkBusy && setLinkModalOpen(false)}
        title="Link Existing Farm"
        subtitle="Associate an existing farm record with this member without duplicating data."
      >
        <form onSubmit={handleLinkExistingFarm} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#172E23]">
              Select Farm *
            </label>
            <CustomSelect
              aria-label="Select Farm"
              searchable
              required
              placeholder="Choose an existing farm..."
              value={linkFarmId}
              onValueChange={setLinkFarmId}
              options={(data?.allFarms || []).map((f) => ({
                value: String(f.id),
                label: `${f.name} (${f.municipality}, ${f.province})`,
              }))}
              className="mt-1.5 w-full"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#172E23]">
              Relationship Type *
            </label>
            <CustomSelect
              aria-label="Relationship Type"
              value={linkRelType}
              onValueChange={setLinkRelType}
              options={[
                { value: "owner", label: "Owner" },
                { value: "steward", label: "Steward / Manager" },
                { value: "member_affiliated", label: "Member-Affiliated" },
              ]}
              className="mt-1.5 w-full"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#172E23]">
              Notes (Optional)
            </label>
            <input
              type="text"
              value={linkNotes}
              onChange={(e) => setLinkNotes(e.target.value)}
              placeholder="Role or stewardship notes"
              className={`mt-1.5 ${UI.input}`}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={linkBusy}
              onClick={() => setLinkModalOpen(false)}
              className={UI.btnSecondary}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={linkBusy || !linkFarmId}
              className={UI.btnPrimary}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {linkBusy ? "Linking..." : "Link Farm"}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Add Farm for Member Modal */}
      <AdminModal
        open={addFarmOpen}
        onClose={() => !addFarmBusy && setAddFarmOpen(false)}
        title="Add Farm for Member"
        subtitle={`Create a new farm linked to ${m?.fullName || "member"}.`}
      >
        <form onSubmit={handleCreateFarmForMember} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#172E23]">
              Farm Name *
            </label>
            <input
              required
              value={newFarm.name}
              onChange={(e) => setNewFarm({ ...newFarm, name: e.target.value })}
              placeholder="e.g., Balite Youth Demo Farm"
              className={`mt-1 ${UI.input}`}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#172E23]">
              Relationship Type
            </label>
            <CustomSelect
              aria-label="Relationship Type"
              value={newFarm.relationshipType}
              onValueChange={(val) => setNewFarm({ ...newFarm, relationshipType: val })}
              options={[
                { value: "owner", label: "Owner" },
                { value: "steward", label: "Steward / Manager" },
                { value: "member_affiliated", label: "Member-Affiliated" },
              ]}
              className="mt-1 w-full"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#172E23]">
              Public Steward Display Name *
            </label>
            <input
              required
              value={newFarm.ownerDisplayName}
              onChange={(e) => setNewFarm({ ...newFarm, ownerDisplayName: e.target.value })}
              className={`mt-1 ${UI.input}`}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#172E23]">Province *</label>
            <input
              required
              value={newFarm.province}
              onChange={(e) => setNewFarm({ ...newFarm, province: e.target.value })}
              className={`mt-1 ${UI.input}`}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#172E23]">Municipality *</label>
            <input
              required
              value={newFarm.municipality}
              onChange={(e) => setNewFarm({ ...newFarm, municipality: e.target.value })}
              className={`mt-1 ${UI.input}`}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#172E23]">
              Public Location Label *
            </label>
            <input
              required
              value={newFarm.publicLocationLabel}
              onChange={(e) =>
                setNewFarm({ ...newFarm, publicLocationLabel: e.target.value })
              }
              placeholder="e.g., Brgy. Balite, Calapan City"
              className={`mt-1 ${UI.input}`}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#172E23]">Description *</label>
            <textarea
              required
              rows={3}
              value={newFarm.description}
              onChange={(e) => setNewFarm({ ...newFarm, description: e.target.value })}
              className={`mt-1 ${UI.textarea}`}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#172E23]">
              Product Categories (comma-separated)
            </label>
            <input
              value={newFarm.productCategories}
              onChange={(e) =>
                setNewFarm({ ...newFarm, productCategories: e.target.value })
              }
              placeholder="Vegetables, Poultry"
              className={`mt-1 ${UI.input}`}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#172E23]">
              Public Contact (optional)
            </label>
            <input
              value={newFarm.publicContact}
              onChange={(e) => setNewFarm({ ...newFarm, publicContact: e.target.value })}
              className={`mt-1 ${UI.input}`}
            />
          </div>
          <div className="sm:col-span-2 flex items-center justify-between pt-2">
            <label className="flex items-center gap-2 text-xs text-[#172E23]">
              <input
                type="checkbox"
                checked={newFarm.isPublished}
                onChange={(e) =>
                  setNewFarm({ ...newFarm, isPublished: e.target.checked })
                }
              />
              Publish on public Farm Directory
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={addFarmBusy}
                onClick={() => setAddFarmOpen(false)}
                className={UI.btnSecondary}
              >
                Cancel
              </button>
              <button type="submit" disabled={addFarmBusy} className={UI.btnPrimary}>
                {addFarmBusy ? "Saving..." : "Create Farm"}
              </button>
            </div>
          </div>
        </form>
      </AdminModal>

      {/* Admin Digital ID Preview & Download Modal */}
      <AdminModal
        open={idModalOpen}
        onClose={() => setIdModalOpen(false)}
        title="Member Digital ID"
        subtitle={
          idPayload?.activeTemplate
            ? `Rendered with active template: ${idPayload.activeTemplate.name}`
            : "Rendered with default 4-H Digital ID layout (no custom template active)"
        }
        maxWidthClassName="max-w-4xl"
        footer={
          idPayload ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={idExportingSide !== null}
                  onClick={async () => {
                    setIdExportingSide("front");
                    try {
                      const tpl =
                        idPayload.activeTemplate?.config ?? createDefaultIdTemplateConfig();
                      await downloadIdCardSidePng(
                        tpl.front,
                        idPayload.member,
                        `4H-ID-${idPayload.member.membershipNumber}-FRONT.png`
                      );
                    } finally {
                      setIdExportingSide(null);
                    }
                  }}
                  className={UI.btnPrimary}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {idExportingSide === "front" ? "Exporting..." : "Download Front PNG"}
                </button>
                <button
                  type="button"
                  disabled={idExportingSide !== null}
                  onClick={async () => {
                    setIdExportingSide("back");
                    try {
                      const tpl =
                        idPayload.activeTemplate?.config ?? createDefaultIdTemplateConfig();
                      await downloadIdCardSidePng(
                        tpl.back,
                        idPayload.member,
                        `4H-ID-${idPayload.member.membershipNumber}-BACK.png`
                      );
                    } finally {
                      setIdExportingSide(null);
                    }
                  }}
                  className={UI.btnSecondary}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {idExportingSide === "back" ? "Exporting..." : "Download Back PNG"}
                </button>
                {canDownloadPrintableIds(adminRole ?? "") && (
                  <>
                    <button
                      type="button"
                      disabled={idExportingSide !== null}
                      onClick={async () => {
                        setIdExportingSide("pdf_sheet");
                        try {
                          const tpl =
                            idPayload.activeTemplate?.config ??
                            createDefaultIdTemplateConfig();
                          const bytes = await buildMembershipIdsPdfBytes(
                            tpl,
                            [idPayload.member],
                            { preset: "sheet_fold", showCutGuides: true }
                          );
                          triggerPdfDownload(
                            bytes,
                            `4H-ID-${idPayload.member.membershipNumber}-Printable-8x11.pdf`
                          );
                          toast.success("Printable ID PDF downloaded.");
                        } catch (err) {
                          toast.error(
                            err instanceof Error ? err.message : "Failed to generate PDF."
                          );
                        } finally {
                          setIdExportingSide(null);
                        }
                      }}
                      className={UI.btnPrimary}
                    >
                      <Printer className="h-4 w-4" aria-hidden="true" />
                      {idExportingSide === "pdf_sheet"
                        ? "Generating PDF..."
                        : "Download Printable ID (8×11)"}
                    </button>
                    <button
                      type="button"
                      disabled={idExportingSide !== null}
                      onClick={async () => {
                        setIdExportingSide("pdf_cropped");
                        try {
                          const tpl =
                            idPayload.activeTemplate?.config ??
                            createDefaultIdTemplateConfig();
                          const bytes = await buildMembershipIdsPdfBytes(
                            tpl,
                            [idPayload.member],
                            { preset: "cropped_single" }
                          );
                          triggerPdfDownload(
                            bytes,
                            `4H-ID-${idPayload.member.membershipNumber}-Cropped.pdf`
                          );
                        } finally {
                          setIdExportingSide(null);
                        }
                      }}
                      className={UI.btnSecondary}
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      {idExportingSide === "pdf_cropped"
                        ? "Generating..."
                        : "Cropped Front/Back PDF"}
                    </button>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIdModalOpen(false)}
                className={UI.btnSecondary}
              >
                Close
              </button>
            </div>
          ) : null
        }
      >
        {idLoading ? (
          <p className="py-8 text-center text-sm text-[#828D6C]">Loading Digital ID...</p>
        ) : idError ? (
          <div className="rounded-xl border border-red-700/25 bg-red-50 p-4 text-sm text-red-800">
            {idError}
          </div>
        ) : idPayload ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#828D6C]">
                Front of ID
              </p>
              <IdCardPreview
                side={
                  (idPayload.activeTemplate?.config ?? createDefaultIdTemplateConfig()).front
                }
                member={idPayload.member}
              />
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#828D6C]">
                Back of ID
              </p>
              <IdCardPreview
                side={
                  (idPayload.activeTemplate?.config ?? createDefaultIdTemplateConfig()).back
                }
                member={idPayload.member}
              />
            </div>
          </div>
        ) : null}
      </AdminModal>

      {/* Edit Member Details Modal */}
      <AdminModal
        open={editModalOpen}
        onClose={() => {
          if (!editSaving) setEditModalOpen(false);
        }}
        title="Edit Member Profile Details"
        subtitle="Update official ID fields, contact information, and emergency contact details."
        maxWidthClassName="max-w-2xl"
      >
        {editError && (
          <div className="mb-4 rounded-xl border border-red-700/25 bg-red-50 p-3 text-sm text-red-800">
            {editError}
          </div>
        )}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setEditSaving(true);
            setEditError("");
            try {
              const res = await fetch(`/api/admin/members/${memberId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "update_details",
                  ...editForm,
                  sexAssignedAtBirth: editForm.sexAssignedAtBirth || null,
                  emergencyContactName: editForm.emergencyContactName || null,
                  emergencyContactNumber: editForm.emergencyContactNumber || null,
                  emergencyContactAddress: editForm.emergencyContactAddress || null,
                }),
              });
              const json = await res.json();
              if (!res.ok) {
                const msg = json.error || "Failed to update member details.";
                setEditError(msg);
                toast.error(msg);
                return;
              }
              setEditModalOpen(false);
              setFeedback("Member profile details updated.");
              toast.success("Member profile details updated.");
              await loadProfile();
            } catch {
              const msg = "Network error while saving member details.";
              setEditError(msg);
              toast.error(msg);
            } finally {
              setEditSaving(false);
            }
          }}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          <div>
            <label htmlFor="edit-first-name" className="block text-xs font-medium text-[#172E23]">
              First Name
            </label>
            <input
              id="edit-first-name"
              type="text"
              value={editForm.firstName}
              onChange={(e) => setEditForm({ ...editForm, firstName: e.target.value })}
              className={`mt-1 ${UI.input}`}
            />
          </div>
          <div>
            <label htmlFor="edit-middle-name" className="block text-xs font-medium text-[#172E23]">
              Middle Name
            </label>
            <input
              id="edit-middle-name"
              type="text"
              value={editForm.middleName}
              onChange={(e) => setEditForm({ ...editForm, middleName: e.target.value })}
              className={`mt-1 ${UI.input}`}
            />
          </div>
          <div>
            <label htmlFor="edit-last-name" className="block text-xs font-medium text-[#172E23]">
              Last Name
            </label>
            <input
              id="edit-last-name"
              type="text"
              value={editForm.lastName}
              onChange={(e) => setEditForm({ ...editForm, lastName: e.target.value })}
              className={`mt-1 ${UI.input}`}
            />
          </div>
          <div>
            <label htmlFor="edit-sex" className="block text-xs font-medium text-[#172E23]">
              Sex Assigned at Birth
            </label>
            <CustomSelect
              id="edit-sex"
              aria-label="Sex Assigned at Birth"
              value={editForm.sexAssignedAtBirth}
              onValueChange={(val) => setEditForm({ ...editForm, sexAssignedAtBirth: val })}
              options={[
                { value: "", label: "Not Provided" },
                ...SEX_ASSIGNED_AT_BIRTH_OPTIONS.map((opt) => ({ value: opt, label: opt })),
              ]}
              className="mt-1 w-full"
            />
          </div>
          <div>
            <label htmlFor="edit-dob" className="block text-xs font-medium text-[#172E23]">
              Date of Birth
            </label>
            <input
              id="edit-dob"
              type="date"
              required
              value={editForm.birthDate}
              onChange={(e) => setEditForm({ ...editForm, birthDate: e.target.value })}
              className={`mt-1 ${UI.input}`}
            />
          </div>
          <div>
            <label htmlFor="edit-phone" className="block text-xs font-medium text-[#172E23]">
              Contact Number
            </label>
            <input
              id="edit-phone"
              type="tel"
              required
              value={editForm.contactNumber}
              onChange={(e) => setEditForm({ ...editForm, contactNumber: e.target.value })}
              className={`mt-1 ${UI.input}`}
            />
          </div>
          <div>
            <label htmlFor="edit-email" className="block text-xs font-medium text-[#172E23]">
              Email Address
            </label>
            <input
              id="edit-email"
              type="email"
              required
              value={editForm.email}
              onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
              className={`mt-1 ${UI.input}`}
            />
          </div>
          <div>
            <label htmlFor="edit-interest" className="block text-xs font-medium text-[#172E23]">
              Primary Interest Area
            </label>
            <CustomSelect
              id="edit-interest"
              aria-label="Primary Interest Area"
              value={editForm.interestArea}
              onValueChange={(val) => setEditForm({ ...editForm, interestArea: val })}
              options={INTEREST_AREAS.map((area) => ({ value: area, label: area }))}
              className="mt-1 w-full"
            />
          </div>
          <div className="sm:col-span-2">
            <PsgcAddressSelector
              idPrefix="edit-member"
              compact
              value={{
                province: editForm.province,
                municipality: editForm.municipality,
                barangay: editForm.barangay,
                provinceCode: editForm.provinceCode,
                cityCode: editForm.cityCode,
                barangayCode: editForm.barangayCode,
                addressDetails: editForm.addressDetails,
                manualAddressFallback: editForm.manualAddressFallback,
              }}
              onChange={(next) =>
                setEditForm((prev) => ({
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
          <div>
            <label htmlFor="edit-em-name" className="block text-xs font-medium text-[#172E23]">
              Emergency Contact Name
            </label>
            <input
              id="edit-em-name"
              type="text"
              value={editForm.emergencyContactName}
              onChange={(e) =>
                setEditForm({ ...editForm, emergencyContactName: e.target.value })
              }
              className={`mt-1 ${UI.input}`}
            />
          </div>
          <div>
            <label htmlFor="edit-em-phone" className="block text-xs font-medium text-[#172E23]">
              Emergency Contact Number
            </label>
            <input
              id="edit-em-phone"
              type="tel"
              value={editForm.emergencyContactNumber}
              onChange={(e) =>
                setEditForm({ ...editForm, emergencyContactNumber: e.target.value })
              }
              className={`mt-1 ${UI.input}`}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="edit-em-addr" className="block text-xs font-medium text-[#172E23]">
              Emergency Contact Address
            </label>
            <input
              id="edit-em-addr"
              type="text"
              value={editForm.emergencyContactAddress}
              onChange={(e) =>
                setEditForm({ ...editForm, emergencyContactAddress: e.target.value })
              }
              className={`mt-1 ${UI.input}`}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
            <button
              type="button"
              disabled={editSaving}
              onClick={() => setEditModalOpen(false)}
              className={UI.btnSecondary}
            >
              Cancel
            </button>
            <button type="submit" disabled={editSaving} className={UI.btnPrimary}>
              {editSaving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </AdminModal>

      <AdminModal
        open={recordConsentOpen}
        onClose={() => !recordConsentBusy && setRecordConsentOpen(false)}
        title="Record Documented Public Directory Consent"
        subtitle="Super Admin may only record consent when an eligible adult member has provided documented authorization."
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (recordConsentBusy) return;
            setRecordConsentBusy(true);
            setRecordConsentError("");
            try {
              const res = await fetch(`/api/admin/members/${memberId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "record_directory_consent",
                  basis: consentBasis,
                  confirmPostWithdrawal,
                  enableListing: true,
                }),
              });
              const json = await res.json();
              if (!res.ok) {
                setRecordConsentError(json.error || "Failed to record consent.");
                return;
              }
              toast.success("Documented public directory consent recorded.");
              setRecordConsentOpen(false);
              await loadProfile();
            } catch {
              setRecordConsentError("Network error while recording consent.");
            } finally {
              setRecordConsentBusy(false);
            }
          }}
          className="space-y-4"
        >
          {recordConsentError && (
            <div className="rounded-xl border border-red-700/30 bg-red-50 p-3 text-xs text-red-800">
              {recordConsentError}
            </div>
          )}

          <div>
            <label
              htmlFor="consent-basis"
              className="block text-xs font-medium text-[#172E23]"
            >
              Documented Authorization Basis *
            </label>
            <textarea
              id="consent-basis"
              required
              minLength={10}
              maxLength={300}
              rows={3}
              value={consentBasis}
              onChange={(e) => setConsentBasis(e.target.value)}
              placeholder="e.g. Signed physical directory opt-in form dated 2026-12-01 filed at Federation Office"
              className={`mt-1.5 ${UI.textarea}`}
            />
          </div>

          {m?.publicDirectoryWithdrawnAt && (
            <label className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              <input
                type="checkbox"
                required
                checked={confirmPostWithdrawal}
                onChange={(e) => setConfirmPostWithdrawal(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#172E23]"
              />
              <span>
                This member previously withdrew consent on{" "}
                {new Date(m.publicDirectoryWithdrawnAt).toLocaleDateString()}. I confirm
                that new documented authorization has been received from the member.
              </span>
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={recordConsentBusy}
              onClick={() => setRecordConsentOpen(false)}
              className={UI.btnSecondary}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={recordConsentBusy}
              className={UI.btnPrimary}
            >
              {recordConsentBusy ? "Recording..." : "Record Consent"}
            </button>
          </div>
        </form>
      </AdminModal>

      {m && (
        <AdminModal
          open={resendConfirmOpen}
          onClose={() => {
            if (!retryEmailBusy) setResendConfirmOpen(false);
          }}
          title="Resend Approval Email?"
          subtitle={`Send a Membership Approval email to ${m.email} using existing Official Membership ID ${m.membershipNumber ?? ""}.`}
          maxWidthClassName="max-w-md"
          footer={
            <>
              <button
                type="button"
                disabled={retryEmailBusy}
                onClick={() => setResendConfirmOpen(false)}
                className={UI.btnSecondary}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={retryEmailBusy}
                onClick={async () => {
                  setRetryEmailBusy(true);
                  try {
                    const res = await fetch(
                      `/api/admin/members/${m.id}/approval-email`,
                      { method: "POST" }
                    );
                    const resData = (await res.json().catch(() => ({}))) as {
                      ok?: boolean;
                      error?: string;
                      message?: string;
                    };
                    if (!res.ok || !resData.ok) {
                      toast.error(
                        resData.error || "Notification email failed."
                      );
                    } else {
                      toast.success(
                        resData.message ||
                          "Approval notification submitted successfully."
                      );
                      setResendConfirmOpen(false);
                    }
                    await loadProfile();
                  } catch {
                    toast.error(
                      "Network error while resending approval notification."
                    );
                  } finally {
                    setRetryEmailBusy(false);
                  }
                }}
                className={UI.btnPrimary}
              >
                {retryEmailBusy ? "Sending..." : "Confirm & Send"}
              </button>
            </>
          }
        >
          <p className="text-xs leading-relaxed text-[#202520]/80">
            This will submit a new Membership Approval notification through
            Brevo without changing the member&apos;s approval status or
            regenerating their Official Membership ID.
          </p>
        </AdminModal>
      )}

      {m && (
        <AdminModal
          open={revokeModalOpen}
          onClose={() => {
            if (!statusActionBusy) setRevokeModalOpen(false);
          }}
          title="Revoke Membership"
          subtitle={`Revoking ${m.fullName} resets approval status to Pending (Revoked), disables Digital ID retrieval, and removes public directory visibility while preserving the issued ID number and history.`}
          maxWidthClassName="max-w-md"
          footer={
            <>
              <button
                type="button"
                disabled={statusActionBusy}
                onClick={() => setRevokeModalOpen(false)}
                className={UI.btnSecondary}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={statusActionBusy}
                onClick={async () => {
                  if (revokeReason.trim().length < 3) {
                    setRevokeError("Please provide a reason (at least 3 characters).");
                    return;
                  }
                  setStatusActionBusy(true);
                  setRevokeError("");
                  try {
                    const res = await fetch("/api/admin/members", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        id: m.id,
                        action: "revoke_and_archive",
                        reason: revokeReason.trim(),
                      }),
                    });
                    const d = await res.json();
                    if (!res.ok) {
                      setRevokeError(d.error || "Failed to revoke membership.");
                      return;
                    }
                    toast.success(`Revoked ${m.fullName} (Pending (Revoked)).`);
                    setRevokeModalOpen(false);
                    await loadProfile();
                  } finally {
                    setStatusActionBusy(false);
                  }
                }}
                className="inline-flex h-10 items-center justify-center rounded-full bg-red-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-red-800 disabled:opacity-50"
              >
                {statusActionBusy ? "Revoking..." : "Confirm Revocation"}
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <label
              htmlFor="profile-revoke-reason"
              className="block text-xs font-semibold text-[#172E23]"
            >
              Revocation Reason
            </label>
            <textarea
              id="profile-revoke-reason"
              rows={3}
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="Enter reason for revocation..."
              className={UI.input}
            />
            {revokeError && (
              <p className="text-xs font-medium text-red-700">{revokeError}</p>
            )}
          </div>
        </AdminModal>
      )}

      {m && (
        <DeleteMembersConfirmModal
          open={deleteModalOpen}
          onClose={() => setDeleteModalOpen(false)}
          targets={[
            {
              id: m.id,
              fullName: m.fullName,
              membershipNumber: m.membershipNumber,
            },
          ]}
          loading={deleteLoading}
          error={deleteError}
          onConfirm={async () => {
            setDeleteLoading(true);
            setDeleteError("");
            try {
              const res = await fetch(`/api/admin/members/${m.id}`, {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ confirmation: "DELETE" }),
              });
              const data = (await res.json().catch(() => ({}))) as {
                error?: string;
                orphanedFiles?: string[];
              };
              if (!res.ok) {
                const msg = data.error || "Failed to delete member.";
                setDeleteError(msg);
                toast.error(msg);
                return;
              }
              if (data.orphanedFiles && data.orphanedFiles.length > 0) {
                toast.success(
                  `Deleted ${m.fullName}. Note: ${data.orphanedFiles.length} storage file(s) flagged for later cleanup.`
                );
              } else {
                toast.success(`Permanently deleted ${m.fullName}.`);
              }
              setDeleteModalOpen(false);
              router.push("/admin?tab=members");
              router.refresh();
            } catch {
              const msg = "Network error while deleting member.";
              setDeleteError(msg);
              toast.error(msg);
            } finally {
              setDeleteLoading(false);
            }
          }}
        />
      )}
    </div>
  );
}
