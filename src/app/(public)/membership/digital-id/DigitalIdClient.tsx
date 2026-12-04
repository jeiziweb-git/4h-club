"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Download, Lock, Printer, ShieldCheck, User } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { IdCardPreview } from "@/components/id-card/IdCardRenderer";
import { PublicIdPrintDialog } from "@/components/id-card/PublicIdPrintDialog";
import { StatusBadge } from "@/components/ui/badge";
import { MemberIdPhotoUploader } from "@/components/ui/MemberIdPhotoUploader";
import { toast } from "@/components/ui/toast";
import { downloadIdCardSidePng } from "@/lib/id-card-canvas";
import {
  resolvePhotoSlotAspectRatio,
  type IdCardMemberData,
  type IdTemplateRecord,
} from "@/lib/id-template";
import { UI } from "@/lib/ui";
import { formatConsentSourceLabel } from "@/lib/membership-consent";

interface DigitalIdCardData extends IdCardMemberData {
  province: string;
  municipality: string;
  interestArea: string;
  registrationStatus: string;
  verificationStatus: string;
  approvalStatus: string;
  createdAt: string;
  pendingPhotoUrl?: string | null;
  photoReviewStatus?: string;
  photoReviewNotes?: string | null;
  photoSubmittedAt?: string | null;
  isAdult?: boolean;
  publicDirectoryConsent?: boolean;
  publicDirectorySlug?: string | null;
  publicDirectorySuppressed?: boolean;
  publicDirectoryConsentAt?: string | null;
  publicDirectoryConsentSource?: string | null;
  publicDirectoryWithdrawnAt?: string | null;
  publicDirectoryUpdatedAt?: string | null;
  termsVersion?: string | null;
  activeTemplate?: IdTemplateRecord | null;
}

interface PublicVerifyResult {
  valid: boolean;
  membershipNumber?: string;
  approvalStatus?: string;
  verificationStatus?: string;
}

export function DigitalIdClient() {
  const searchParams = useSearchParams();
  const initialNumber = searchParams.get("number") || "";
  const verifyParam = searchParams.get("verify") || "";

  const [membershipNumber, setMembershipNumber] = useState(initialNumber);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"request" | "verify" | "card">("request");
  const [devOtpPreview, setDevOtpPreview] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [card, setCard] = useState<DigitalIdCardData | null>(null);
  const [publicVerify, setPublicVerify] = useState<PublicVerifyResult | null>(null);
  const [cardSide, setCardSide] = useState<"front" | "back">("front");
  const [downloadingSide, setDownloadingSide] = useState<"front" | "back" | null>(null);
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [directoryUpdating, setDirectoryUpdating] = useState(false);

  async function refreshSession() {
    try {
      const res = await fetch("/api/membership/digital-id");
      if (res.ok) {
        const data = (await res.json()) as DigitalIdCardData;
        setCard(data);
        setStep("card");
      }
    } catch {
      // Not authenticated yet
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/membership/digital-id")
      .then((res) => (res.ok ? (res.json() as Promise<DigitalIdCardData>) : null))
      .then((data) => {
        if (active && data) {
          setCard(data);
          setStep("card");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!verifyParam) return;
    fetch(`/api/membership/digital-id?verify=${encodeURIComponent(verifyParam)}`)
      .then((r) => r.json())
      .then((d: PublicVerifyResult) => setPublicVerify(d))
      .catch(() => setPublicVerify({ valid: false }));
  }, [verifyParam]);

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");
    setDevOtpPreview(null);
    try {
      const res = await fetch("/api/membership/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ membershipNumber, email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to send verification code.");
        return;
      }
      setMessage(data.message);
      if (data.devOtpPreview) {
        setDevOtpPreview(data.devOtpPreview);
      }
      setStep("verify");
    } catch {
      setError("Network error while requesting verification code.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/membership/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ membershipNumber, otp }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid verification code.");
        return;
      }
      await refreshSession();
    } catch {
      setError("Network error during verification.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLockSession() {
    await fetch("/api/membership/digital-id", { method: "DELETE" });
    setCard(null);
    setOtp("");
    setStep("request");
  }

  async function handleDownloadTemplatePng(side: "front" | "back") {
    if (!card?.activeTemplate) return;
    setDownloadingSide(side);
    try {
      await downloadIdCardSidePng(
        card.activeTemplate.config[side],
        card,
        `4H-ID-${card.membershipNumber}-${side.toUpperCase()}.png`
      );
    } finally {
      setDownloadingSide(null);
    }
  }

  async function handleDownloadPng() {
    if (!card) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 620;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Background
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Top forest header bar
    ctx.fillStyle = "#18382B";
    ctx.fillRect(0, 0, canvas.width, 130);

    // Ochre accent rule
    ctx.fillStyle = "#BD9455";
    ctx.fillRect(0, 130, canvas.width, 6);

    // Outer border
    ctx.strokeStyle = "#18382B";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

    // Header text
    ctx.fillStyle = "#F7F6F0";
    ctx.font = "600 24px sans-serif";
    ctx.fillText("4-H CLUB CALAPAN CITY FEDERATION", 48, 62);
    ctx.fillStyle = "#E9E9E1";
    ctx.font = "400 18px sans-serif";
    ctx.fillText("OFFICIAL DIGITAL MEMBERSHIP CREDENTIAL", 48, 96);

    // Member Info
    ctx.fillStyle = "#738269";
    ctx.font = "600 16px sans-serif";
    ctx.fillText("MEMBER NAME", 48, 195);
    ctx.fillStyle = "#18382B";
    ctx.font = "600 34px sans-serif";
    ctx.fillText(card.fullName, 48, 236);

    ctx.fillStyle = "#738269";
    ctx.font = "600 16px sans-serif";
    ctx.fillText("MEMBERSHIP NUMBER", 48, 295);
    ctx.fillStyle = "#18382B";
    ctx.font = "600 28px monospace";
    ctx.fillText(card.membershipNumber, 48, 332);

    ctx.fillStyle = "#738269";
    ctx.font = "600 16px sans-serif";
    ctx.fillText("CHAPTER AFFILIATION", 48, 390);
    ctx.fillStyle = "#202923";
    ctx.font = "500 22px sans-serif";
    ctx.fillText(card.chapterName, 48, 424);

    ctx.fillStyle = "#738269";
    ctx.font = "600 16px sans-serif";
    ctx.fillText("LOCATION", 48, 482);
    ctx.fillStyle = "#202923";
    ctx.font = "500 20px sans-serif";
    ctx.fillText(`${card.municipality}, ${card.province}`, 48, 514);

    ctx.fillStyle = "#738269";
    ctx.font = "600 16px sans-serif";
    ctx.fillText(
      `APPROVAL STATUS: ${card.approvalStatus.toUpperCase()}  |  VERIFIED: ${card.verificationStatus
        .replace("_", " ")
        .toUpperCase()}`,
      48,
      572
    );

    // Draw QR image
    const qrImg = new Image();
    qrImg.onload = () => {
      ctx.drawImage(qrImg, 750, 220, 190, 190);
      ctx.fillStyle = "#738269";
      ctx.font = "500 14px sans-serif";
      ctx.fillText("SCAN TO VERIFY STATUS", 755, 434);
      const link = document.createElement("a");
      link.download = `4H-ID-${card.membershipNumber}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    };
    qrImg.src = card.qrDataUrl;
  }

  return (
    <div className="space-y-8">
      {publicVerify && (
        <div className="no-print rounded-sm border border-[#18382B]/25 bg-white p-5">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-[#18382B]" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-[#18382B]">
                {publicVerify.valid
                  ? `Credential Verification: ${publicVerify.membershipNumber}`
                  : "Credential Verification: Record Not Found"}
              </p>
              {publicVerify.valid && (
                <p className="text-xs text-[#738269]">
                  Approval Status: {publicVerify.approvalStatus?.toUpperCase()} &middot; Email
                  Verification: {publicVerify.verificationStatus?.replace("_", " ").toUpperCase()}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {step !== "card" && (
        <div className="mx-auto max-w-xl rounded-2xl border border-[#172E23]/15 bg-white p-6 sm:p-8">
          {error && (
            <div
              role="alert"
              className="mb-5 rounded-sm border border-red-700/30 bg-red-50 p-3.5 text-sm text-red-800"
            >
              {error}
            </div>
          )}
          {message && (
            <div
              role="status"
              className="mb-5 rounded-sm border border-[#18382B]/25 bg-[#F7F6F0] p-3.5 text-sm text-[#18382B]"
            >
              {message}
              {devOtpPreview && (
                <p className="mt-2 font-mono text-xs font-semibold text-[#18382B]">
                  Local Dev OTP Preview: {devOtpPreview}
                </p>
              )}
            </div>
          )}

          {step === "request" ? (
            <form onSubmit={handleRequestOtp} className="space-y-5">
              <div>
                <label
                  htmlFor="lookup-number"
                  className="block text-sm font-medium text-[#18382B]"
                >
                  Membership Number
                </label>
                <input
                  id="lookup-number"
                  type="text"
                  required
                  value={membershipNumber}
                  onChange={(e) => setMembershipNumber(e.target.value.toUpperCase())}
                  placeholder="4H-20260000001"
                  className={`mt-1.5 font-mono ${UI.input}`}
                />
              </div>

              <div>
                <label
                  htmlFor="lookup-email"
                  className="block text-sm font-medium text-[#18382B]"
                >
                  Registered Email Address
                </label>
                <input
                  id="lookup-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={`mt-1.5 ${UI.input}`}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className={`w-full ${UI.btnPrimary}`}
              >
                {loading ? "Sending Verification Code..." : "Send Verification Code"}
              </button>
              <p className="text-center text-xs text-[#738269]">
                Protected by email OTP verification. Review our{" "}
                <Link href="/privacy" className="font-semibold text-[#172E23] underline">
                  Privacy Policy
                </Link>{" "}
                and{" "}
                <Link href="/terms" className="font-semibold text-[#172E23] underline">
                  Terms of Use
                </Link>
                .
              </p>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-5">
              <div>
                <label htmlFor="otp-input" className="block text-sm font-medium text-[#18382B]">
                  6-Digit Verification Code
                </label>
                <input
                  id="otp-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="000000"
                  className={`mt-1.5 font-mono text-lg tracking-widest ${UI.input}`}
                />
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={loading}
                  className={`flex-1 ${UI.btnPrimary}`}
                >
                  {loading ? "Verifying..." : "Verify & View Digital ID"}
                </button>
                <button
                  type="button"
                  onClick={() => setStep("request")}
                  className={UI.btnSecondary}
                >
                  Back
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {step === "card" && card && (
        <div className="mx-auto max-w-5xl space-y-6">
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-3">
              {card.activeTemplate ? (
                <>
                  <button
                    type="button"
                    disabled={downloadingSide !== null}
                    onClick={() => handleDownloadTemplatePng("front")}
                    className={UI.btnPrimary}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {downloadingSide === "front" ? "Rendering Front..." : "Download Front PNG"}
                  </button>
                  <button
                    type="button"
                    disabled={downloadingSide !== null}
                    onClick={() => handleDownloadTemplatePng("back")}
                    className={UI.btnSecondary}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {downloadingSide === "back" ? "Rendering Back..." : "Download Back PNG"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className={UI.btnPrimary}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Download PNG
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (card.activeTemplate) {
                    setPrintPreviewOpen(true);
                  } else {
                    window.print();
                  }
                }}
                className={UI.btnSecondary}
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                Print / Save PDF
              </button>
            </div>
            <button
              type="button"
              onClick={handleLockSession}
              className="inline-flex items-center gap-1.5 text-sm text-[#738269] hover:text-[#18382B]"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              Close Credential
            </button>
          </div>

          {card.activeTemplate ? (
            <div className="space-y-4">
              {/* Mobile-only Front / Back segmented toggler */}
              <div className="no-print inline-flex rounded-full border border-[#172E23]/15 bg-white p-1 md:hidden">
                <button
                  type="button"
                  onClick={() => setCardSide("front")}
                  className={
                    cardSide === "front"
                      ? "rounded-full bg-[#172E23] px-4 py-1.5 text-xs font-semibold text-white"
                      : "rounded-full px-4 py-1.5 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                  }
                >
                  Front of ID
                </button>
                <button
                  type="button"
                  onClick={() => setCardSide("back")}
                  className={
                    cardSide === "back"
                      ? "rounded-full bg-[#172E23] px-4 py-1.5 text-xs font-semibold text-white"
                      : "rounded-full px-4 py-1.5 text-xs font-medium text-[#172E23] hover:bg-[#F5F4EE]"
                  }
                >
                  Back of ID
                </button>
              </div>

              {/* Desktop: Side-by-side Front & Back; Mobile: Single active side */}
              <div className="print-card grid grid-cols-1 gap-6 md:grid-cols-2">
                <div className={cardSide === "front" ? "block min-w-0" : "hidden min-w-0 md:block"}>
                  <p className="mb-2 hidden text-xs font-semibold uppercase tracking-wider text-[#828D6C] md:block">
                    Front of ID
                  </p>
                  <IdCardPreview
                    side={card.activeTemplate.config.front}
                    member={card}
                  />
                </div>
                <div className={cardSide === "back" ? "block min-w-0" : "hidden min-w-0 md:block"}>
                  <p className="mb-2 hidden text-xs font-semibold uppercase tracking-wider text-[#828D6C] md:block">
                    Back of ID
                  </p>
                  <IdCardPreview
                    side={card.activeTemplate.config.back}
                    member={card}
                  />
                </div>
              </div>
            </div>
          ) : (
            /* Institutional Membership ID Card (Default Fallback) */
            <div className="print-card overflow-hidden rounded-2xl border border-[#172E23] bg-white">
            <div className="flex items-center justify-between border-b-4 border-[#BD9455] bg-[#18382B] px-6 py-5 text-[#F7F6F0]">
              <div className="flex items-center gap-3.5">
                <BrandMark className="h-10 w-10 rounded-full border border-[#F7F6F0]/25" />
                <div>
                  <p className="text-base font-semibold tracking-wide">
                    4-H CLUB CALAPAN CITY FEDERATION
                  </p>
                  <p className="text-[11px] uppercase tracking-[0.16em] text-[#E9E9E1]/80">
                    Digital Membership Credential
                  </p>
                </div>
              </div>
              <span className="rounded-sm border border-[#F7F6F0]/30 px-2.5 py-1 text-xs font-medium uppercase tracking-wider">
                {card.approvalStatus}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-6 p-6 sm:grid-cols-12 sm:p-8">
              <div className="flex flex-col items-center justify-start sm:col-span-3">
                <div className="flex h-28 w-24 items-center justify-center rounded-sm border border-[#18382B]/20 bg-[#F7F6F0] text-[#738269]">
                  <User className="h-10 w-10" aria-hidden="true" />
                </div>
                <span className="mt-2 text-[11px] uppercase tracking-wider text-[#738269]">
                  Member Record
                </span>
              </div>

              <div className="space-y-4 sm:col-span-6">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#738269]">
                    Member Name
                  </p>
                  <p className="mt-0.5 text-xl font-semibold text-[#18382B]">{card.fullName}</p>
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#738269]">
                    Membership Number
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-semibold tracking-wider text-[#18382B]">
                    {card.membershipNumber}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#738269]">
                      Chapter Affiliation
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-[#202923]">
                      {card.chapterName}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#738269]">
                      Location
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-[#202923]">
                      {card.municipality}, {card.province}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center border-t border-[#18382B]/15 pt-4 sm:col-span-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
                <img
                  src={card.qrDataUrl}
                  alt={`QR verification code for ${card.membershipNumber}`}
                  className="h-32 w-32 border border-[#18382B]/15 p-1"
                />
                <span className="mt-2 text-center text-[10px] uppercase tracking-wider text-[#738269]">
                  Scan to verify status
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#18382B]/15 bg-[#F7F6F0] px-6 py-3 text-xs text-[#738269]">
              <span>
                Email Verification:{" "}
                <strong className="text-[#18382B]">
                  {card.verificationStatus.replace("_", " ").toUpperCase()}
                </strong>
              </span>
              <span>
                Issued:{" "}
                {new Date(card.createdAt).toLocaleDateString("en-US", {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })}
              </span>
            </div>
          </div>
          )}

          {/* Accountless ID Photo Upload & Review Status */}
          <section className="no-print rounded-2xl border border-[#172E23]/15 bg-white p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#172E23]">
                  Membership ID Photo
                </h2>
                <p className="text-xs text-[#738269]">
                  {card.profilePhotoUrl
                    ? "Your approved ID photo is active on your Digital Membership ID."
                    : "Uploading a personal photo is optional. Your Digital Membership ID remains viewable and downloadable using the default placeholder until you upload a photo and an administrator approves it."}
                </p>
              </div>
              {card.photoReviewStatus && card.photoReviewStatus !== "none" && (
                <StatusBadge
                  status={card.photoReviewStatus}
                  label={
                    card.photoReviewStatus === "pending"
                      ? "Pending Admin Review"
                      : card.photoReviewStatus === "approved"
                        ? "Photo Approved"
                        : "Photo Rejected"
                  }
                />
              )}
            </div>

            {card.photoReviewStatus === "rejected" && card.photoReviewNotes && (
              <div className="mb-4 rounded-xl border border-red-700/25 bg-red-50 p-3 text-xs text-red-800">
                <strong>Previous submission rejected:</strong> {card.photoReviewNotes}
              </div>
            )}

            {card.pendingPhotoUrl && card.photoReviewStatus === "pending" && (
              <div className="mb-4 flex items-center gap-3 rounded-xl border border-amber-700/25 bg-amber-50 p-3 text-xs text-amber-950">
                <img
                  src={card.pendingPhotoUrl}
                  alt="Pending ID photo submission"
                  className="h-14 w-11 rounded-lg border border-amber-700/25 object-cover"
                />
                <div>
                  <p className="font-semibold">Pending Admin Review</p>
                  <p className="text-amber-900/80">
                    Your previous approved photo (or default placeholder) remains active on
                    your official ID until this submission is approved.
                  </p>
                </div>
              </div>
            )}

            <MemberIdPhotoUploader
              mode="immediate"
              photoAspectRatio={resolvePhotoSlotAspectRatio(
                card.activeTemplate?.config ?? null
              )}
              currentPhotoUrl={card.profilePhotoUrl}
              placeholderUrl="/images/profile-placeholder.jpg"
              uploadButtonLabel="Upload ID Photo"
              uploading={photoUploading}
              label="Upload or Replace ID Photo (Optional)"
              helperText="Optional. JPEG, PNG, or WebP (max 5 MB). Newly uploaded photos enter Pending Admin Review before appearing on official IDs."
              onUpload={async (file) => {
                setPhotoUploading(true);
                try {
                  const formData = new FormData();
                  formData.append("file", file);
                  const res = await fetch("/api/membership/digital-id/photo", {
                    method: "POST",
                    body: formData,
                  });
                  const data = await res.json();
                  if (!res.ok) {
                    const msg = data.error || "Failed to upload ID photo.";
                    toast.error(msg);
                    throw new Error(msg);
                  }
                  toast.success("ID photo submitted for admin review.");
                  await refreshSession();
                } finally {
                  setPhotoUploading(false);
                }
              }}
            />
          </section>

          {/* Public Member Directory Consent Control */}
          <section className="no-print rounded-2xl border border-[#172E23]/15 bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#172E23]">
                  Public Directory Visibility
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#738269]">
                  {card.isAdult === false
                    ? "Members under 18 years old remain completely unlisted in the public Member Directory for privacy protection."
                    : card.publicDirectorySuppressed
                      ? "Your public directory listing is currently suppressed by an administrator."
                      : card.publicDirectoryConsent && !card.publicDirectoryWithdrawnAt
                        ? "Your profile is currently listed in the public 4-H Member Directory. You may withdraw consent at any time."
                        : "Your profile is currently private (unlisted). You may opt in to allow visitors to view your verified membership and chapter affiliation."}
                </p>
              </div>
              <StatusBadge
                status={
                  card.isAdult === false
                    ? "inactive"
                    : card.publicDirectorySuppressed
                      ? "inactive"
                      : card.publicDirectoryConsent
                        ? "active"
                        : "draft"
                }
                label={
                  card.isAdult === false
                    ? "Unlisted (Minor)"
                    : card.publicDirectorySuppressed
                      ? "Suppressed"
                      : card.publicDirectoryConsent
                        ? "Listed Publicly"
                        : "Private (Unlisted)"
                }
              />
            </div>

            <div className="mt-4 rounded-xl border border-[#172E23]/10 bg-[#F5F4EE] p-3.5 text-xs text-[#202520]/85">
              <p className="font-semibold text-[#172E23]">
                What is shown when Public Directory Visibility is enabled:
              </p>
              <p className="mt-1">
                Full name, verified chapter, published officer position (if applicable), and
                separately authorized farm affiliations.
              </p>
              <p className="mt-1 text-[#738269]">
                Never shown: contact details, birthdate, residential address, emergency
                contacts, private ID photos, or Membership ID numbers.
              </p>
              <p className="mt-1.5 text-[#738269]">
                Your registered-email OTP session verifies your identity to display your
                credential, and any uploaded ID photo is stored privately for admin review
                and ID issuance only. Read our{" "}
                <Link href="/privacy" className="font-semibold text-[#172E23] underline">
                  Privacy Policy
                </Link>{" "}
                and{" "}
                <Link href="/terms" className="font-semibold text-[#172E23] underline">
                  Terms of Use
                </Link>
                .
              </p>
              {(card.publicDirectoryConsentAt || card.publicDirectoryWithdrawnAt) && (
                <p className="mt-1.5 text-[#738269]">
                  {card.publicDirectoryWithdrawnAt
                    ? `Consent withdrawn on ${new Date(card.publicDirectoryWithdrawnAt).toLocaleDateString()}`
                    : card.publicDirectoryConsentAt
                      ? `Consent recorded on ${new Date(card.publicDirectoryConsentAt).toLocaleDateString()} (${formatConsentSourceLabel(card.publicDirectoryConsentSource)})`
                      : null}
                </p>
              )}
            </div>

            {card.isAdult !== false && !card.publicDirectorySuppressed && (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={directoryUpdating}
                  onClick={async () => {
                    const nextConsent = !card.publicDirectoryConsent;
                    setDirectoryUpdating(true);
                    try {
                      const res = await fetch("/api/membership/digital-id/directory-consent", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ consent: nextConsent }),
                      });
                      const data = await res.json();
                      if (!res.ok) {
                        toast.error(data.error || "Unable to update directory visibility.");
                        return;
                      }
                      toast.success(
                        nextConsent
                          ? "You are now listed in the public 4-H Member Directory."
                          : "Your public directory listing has been withdrawn."
                      );
                      await refreshSession();
                    } catch {
                      toast.error("Network error while updating directory visibility.");
                    } finally {
                      setDirectoryUpdating(false);
                    }
                  }}
                  className={card.publicDirectoryConsent ? UI.btnSecondary : UI.btnPrimary}
                >
                  {directoryUpdating
                    ? "Updating..."
                    : card.publicDirectoryConsent
                      ? "Withdraw Public Listing"
                      : "Enable Public Directory Listing"}
                </button>

                {card.publicDirectoryConsent && card.publicDirectorySlug && (
                  <Link
                    href={`/members/${encodeURIComponent(card.publicDirectorySlug)}`}
                    className="text-xs font-semibold text-[#172E23] underline"
                  >
                    View Public Profile
                  </Link>
                )}
              </div>
            )}
          </section>

          {card.activeTemplate && (
            <PublicIdPrintDialog
              open={printPreviewOpen}
              onClose={() => setPrintPreviewOpen(false)}
              initialCard={card}
              onSessionExpired={() => {
                setCard(null);
                setOtp("");
                setStep("request");
                setError("Your Digital ID session has expired. Please verify again.");
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
