import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getMemberIdSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { generateUniqueOpaqueDirectorySlug } from "@/lib/public-member-directory";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { calculateAgeFromBirthDate } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const session = await getMemberIdSession();
    if (!session) {
      return NextResponse.json(
        { error: "Email OTP verification is required." },
        { status: 401 }
      );
    }

    const ip = getClientIp(request);
    const rate = await checkRateLimit(
      `member_dir_consent:${session.memberId}:${ip}`,
      10,
      1000 * 60 * 15
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const body = (await request.json()) as { consent?: boolean };
    if (typeof body.consent !== "boolean") {
      return NextResponse.json({ error: "Consent boolean is required." }, { status: 400 });
    }

    const db = await getDb();
    const [member] = await db
      .select()
      .from(schema.members)
      .where(eq(schema.members.id, session.memberId))
      .limit(1);

    if (!member) {
      return NextResponse.json({ error: "Member record not found." }, { status: 404 });
    }
    if (member.isRevoked || member.isArchived || member.approvalStatus !== "approved") {
      return NextResponse.json(
        { error: "Only active approved members can manage directory listing." },
        { status: 403 }
      );
    }

    const age = calculateAgeFromBirthDate(member.birthDate);
    if (body.consent && (age === null || age < 18)) {
      return NextResponse.json(
        {
          error:
            "Members under 18 years old remain unlisted in the public Member Directory for privacy protection.",
        },
        { status: 403 }
      );
    }

    const now = new Date();
    const slug = body.consent
      ? member.publicDirectorySlug || (await generateUniqueOpaqueDirectorySlug(db))
      : member.publicDirectorySlug;

    await db
      .update(schema.members)
      .set({
        publicDirectorySlug: slug,
        publicDirectoryConsent: body.consent,
        publicDirectoryConsentAt: body.consent
          ? now
          : member.publicDirectoryConsentAt,
        publicDirectoryWithdrawnAt: body.consent ? null : now,
        publicDirectoryUpdatedAt: now,
        publicDirectoryConsentSource: "digital_id",
        publicDirectoryConsentBasis: body.consent
          ? "Member OTP self-service opt-in"
          : "Member OTP self-service withdrawal",
        publicDirectoryRecordedByAdminId: null,
        updatedAt: now,
      })
      .where(eq(schema.members.id, member.id));

    await recordAuditLog({
      actorType: "member",
      actorId: member.membershipNumber ?? `member:${member.id}`,
      action: body.consent
        ? "member.directory_consent_enabled"
        : "member.directory_consent_withdrawn",
      entityType: "member",
      entityId: member.id,
      ipAddress: ip,
    });

    return NextResponse.json({
      publicDirectoryConsent: body.consent,
      publicDirectorySlug: body.consent && !member.publicDirectorySuppressed ? slug : null,
      publicDirectoryWithdrawnAt: body.consent ? null : now.toISOString(),
      publicDirectoryUpdatedAt: now.toISOString(),
    });
  } catch (err) {
    console.error("Digital ID directory consent POST error:", err);
    return NextResponse.json(
      { error: "Failed to update directory visibility." },
      { status: 500 }
    );
  }
}
