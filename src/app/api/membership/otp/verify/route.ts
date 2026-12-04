import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { hashToken, setMemberIdSessionCookie } from "@/lib/auth";
import { otpVerifySchema } from "@/lib/validation";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { recordAuditLog } from "@/lib/audit";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = await checkRateLimit(`otp_verify:${ip}`, 15, 1000 * 60 * 15);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many verification attempts. Please wait 15 minutes." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = otpVerifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid verification code." },
        { status: 400 }
      );
    }

    const db = await getDb();
    const member = await db.query.members.findFirst({
      where: (m) => eq(m.membershipNumber, parsed.data.membershipNumber),
    });

    if (
      !member ||
      !member.membershipNumber ||
      !member.otpCodeHash ||
      !member.otpExpiresAt ||
      member.otpExpiresAt <= new Date()
    ) {
      return NextResponse.json(
        { error: "Verification code is invalid or expired. Request a new code." },
        { status: 400 }
      );
    }

    if (member.isRevoked || member.isArchived) {
      return NextResponse.json(
        { error: "This membership credential is no longer active." },
        { status: 403 }
      );
    }

    if (member.approvalStatus !== "approved") {
      return NextResponse.json(
        {
          error:
            "Your membership application is not yet approved for a Digital Membership ID.",
        },
        { status: 403 }
      );
    }

    if (hashToken(parsed.data.otp) !== member.otpCodeHash) {
      const attemptLimit = await checkRateLimit(
        `otp_verify_fail:${member.membershipNumber}`,
        5,
        1000 * 60 * 15
      );
      if (!attemptLimit.allowed) {
        await db
          .update(schema.members)
          .set({
            otpCodeHash: null,
            otpExpiresAt: null,
            updatedAt: new Date(),
          })
          .where(eq(schema.members.id, member.id));
        return NextResponse.json(
          {
            error:
              "Too many incorrect verification attempts. Please request a new verification code.",
          },
          { status: 429 }
        );
      }
      return NextResponse.json(
        { error: "Incorrect verification code." },
        { status: 400 }
      );
    }

    await db
      .update(schema.members)
      .set({
        verificationStatus: "email_verified",
        otpCodeHash: null,
        otpExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(eq(schema.members.id, member.id));

    await db.insert(schema.membershipRecords).values({
      memberId: member.id,
      recordType: "verification",
      notes: "Email OTP verified for Digital Membership ID access.",
    });

    await setMemberIdSessionCookie({
      memberId: member.id,
      membershipNumber: member.membershipNumber,
    });

    await recordAuditLog({
      actorType: "member",
      actorId: member.membershipNumber,
      action: "membership.otp_verified",
      entityType: "member",
      entityId: member.id,
      ipAddress: ip,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("OTP verify error:", err);
    return NextResponse.json({ error: "Verification failed." }, { status: 500 });
  }
}
