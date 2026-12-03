import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { getDb } from "@/db";
import { clearMemberIdSessionCookie, getMemberIdSession } from "@/lib/auth";
import { getActiveIdTemplate } from "@/lib/id-template-server";
import { mediaUrlForKey } from "@/lib/media-storage";
import {
  formatIdCardDate,
  formatMemberAddress,
  resolveMemberIdNameParts,
} from "@/lib/member-id-fields";
import { calculateAgeFromBirthDate } from "@/lib/validation";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const verifyNumber = searchParams.get("verify");

  // Public non-PII QR verification endpoint
  if (verifyNumber) {
    const db = await getDb();
    const member = await db.query.members.findFirst({
      where: (m) => eq(m.membershipNumber, verifyNumber.toUpperCase()),
    });
    if (!member) {
      return NextResponse.json({ valid: false }, { status: 404 });
    }
    if (member.isRevoked) {
      return NextResponse.json({
        valid: false,
        status: "revoked",
        membershipNumber: member.membershipNumber,
        approvalStatus: "revoked",
        verificationStatus: member.verificationStatus,
      });
    }
    if (member.isArchived) {
      return NextResponse.json({
        valid: false,
        status: "archived",
        membershipNumber: member.membershipNumber,
        approvalStatus: "archived",
        verificationStatus: member.verificationStatus,
      });
    }
    return NextResponse.json({
      valid: member.approvalStatus === "approved",
      status: member.approvalStatus,
      membershipNumber: member.membershipNumber,
      approvalStatus: member.approvalStatus,
      verificationStatus: member.verificationStatus,
      issuedAt: member.createdAt,
    });
  }

  // Authenticated Digital ID retrieval
  const session = await getMemberIdSession();
  if (!session) {
    return NextResponse.json({ error: "Verification required." }, { status: 401 });
  }

  const db = await getDb();
  const member = await db.query.members.findFirst({
    where: (m) => eq(m.id, session.memberId),
  });

  if (!member) {
    return NextResponse.json({ error: "Member record not found." }, { status: 404 });
  }

  if (member.isRevoked || member.isArchived) {
    await clearMemberIdSessionCookie();
    return NextResponse.json(
      { error: "This membership credential is no longer active." },
      { status: 403 }
    );
  }

  if (member.approvalStatus !== "approved" || !member.membershipNumber) {
    await clearMemberIdSessionCookie();
    return NextResponse.json(
      {
        error:
          "Your membership application is not yet approved for a Digital Membership ID.",
      },
      { status: 403 }
    );
  }

  let chapterName = member.chapterAffiliationText || "Independent / Provincial Pool";
  if (member.chapterId) {
    const ch = await db.query.chapters.findFirst({
      where: (c) => eq(c.id, member.chapterId!),
    });
    if (ch) {
      chapterName = ch.name;
    }
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const verifyUrl = `${baseUrl}/membership/digital-id?verify=${encodeURIComponent(
    member.membershipNumber ?? ""
  )}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 180,
    margin: 1,
    color: { dark: "#18382B", light: "#FFFFFF" },
  });

  const activeTemplate = await getActiveIdTemplate();
  const nameParts = resolveMemberIdNameParts(member);
  const age = calculateAgeFromBirthDate(member.birthDate);
  const isAdult = age !== null && age >= 18;

  return NextResponse.json({
    membershipNumber: member.membershipNumber,
    fullName: member.fullName,
    lastName: nameParts.lastName,
    firstName: nameParts.firstName,
    middleName: nameParts.middleName,
    birthDate: formatIdCardDate(member.birthDate),
    address: formatMemberAddress({
      barangay: member.barangay,
      municipality: member.municipality,
      province: member.province,
    }),
    sexAssignedAtBirth: member.sexAssignedAtBirth ?? null,
    contactNumber: member.contactNumber,
    province: member.province,
    municipality: member.municipality,
    chapterName,
    dateIssued: formatIdCardDate(member.approvedAt ?? member.createdAt),
    interestArea: member.interestArea,
    registrationStatus: member.registrationStatus,
    verificationStatus: member.verificationStatus,
    approvalStatus: member.approvalStatus,
    createdAt: member.createdAt,
    profilePhotoUrl: mediaUrlForKey(member.profileImageKey),
    pendingPhotoUrl: mediaUrlForKey(member.pendingProfileImageKey),
    photoReviewStatus: member.photoReviewStatus,
    photoReviewNotes: member.photoReviewNotes,
    photoSubmittedAt: member.photoSubmittedAt,
    isAdult,
    publicDirectoryConsent: member.publicDirectoryConsent,
    publicDirectorySlug:
      isAdult &&
      member.publicDirectoryConsent &&
      !member.publicDirectoryWithdrawnAt &&
      !member.publicDirectorySuppressed
        ? member.publicDirectorySlug
        : null,
    publicDirectorySuppressed: member.publicDirectorySuppressed,
    publicDirectoryConsentAt: member.publicDirectoryConsentAt,
    publicDirectoryConsentSource: member.publicDirectoryConsentSource ?? null,
    publicDirectoryWithdrawnAt: member.publicDirectoryWithdrawnAt,
    publicDirectoryUpdatedAt: member.publicDirectoryUpdatedAt,
    termsVersion: member.termsVersion ?? null,
    emergencyContactName: member.emergencyContactName ?? null,
    emergencyContactNumber: member.emergencyContactNumber ?? null,
    emergencyContactAddress: member.emergencyContactAddress ?? null,
    qrDataUrl,
    activeTemplate,
  });
}

export async function DELETE() {
  await clearMemberIdSessionCookie();
  return NextResponse.json({ ok: true });
}
