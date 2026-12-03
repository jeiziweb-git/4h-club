import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { getDb, schema } from "@/db";
import { requireAdminSession } from "@/lib/auth";
import { getActiveIdTemplate } from "@/lib/id-template-server";
import { mediaUrlForKey } from "@/lib/media-storage";
import {
  formatIdCardDate,
  formatMemberAddress,
  resolveMemberIdNameParts,
} from "@/lib/member-id-fields";

export async function GET(
  _request: Request,
  context: { params: Promise<{ memberId: string }> }
) {
  try {
    await requireAdminSession(["super_admin", "admin", "staff"]);
    const { memberId: rawId } = await context.params;
    const memberId = Number(rawId);
    if (!Number.isInteger(memberId) || memberId <= 0) {
      return NextResponse.json({ error: "Invalid member ID." }, { status: 400 });
    }

    const db = await getDb();
    const [member] = await db
      .select()
      .from(schema.members)
      .where(eq(schema.members.id, memberId))
      .limit(1);

    if (!member) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    if (member.isRevoked || member.isArchived) {
      return NextResponse.json(
        { error: "This membership credential is no longer active." },
        { status: 403 }
      );
    }

    if (member.approvalStatus !== "approved" || !member.membershipNumber) {
      return NextResponse.json(
        { error: "Member is not yet approved for an official Membership ID." },
        { status: 403 }
      );
    }

    let chapterName = member.chapterAffiliationText || "Independent / Provincial Pool";
    if (member.chapterId) {
      const [ch] = await db
        .select({ name: schema.chapters.name })
        .from(schema.chapters)
        .where(eq(schema.chapters.id, member.chapterId))
        .limit(1);
      if (ch) {
        chapterName = ch.name;
      }
    }

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const verifyUrl = `${baseUrl}/membership/digital-id?verify=${encodeURIComponent(
      member.membershipNumber
    )}`;
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
      width: 180,
      margin: 1,
      color: { dark: "#18382B", light: "#FFFFFF" },
    });

    const activeTemplate = await getActiveIdTemplate();
    const nameParts = resolveMemberIdNameParts(member);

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
      emergencyContactName: member.emergencyContactName ?? null,
      emergencyContactNumber: member.emergencyContactNumber ?? null,
      emergencyContactAddress: member.emergencyContactAddress ?? null,
      qrDataUrl,
      activeTemplate,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    console.error("Admin member digital ID GET error:", err);
    return NextResponse.json(
      { error: "Failed to load member Digital ID." },
      { status: 500 }
    );
  }
}
