import crypto from "crypto";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { hashToken } from "@/lib/auth";
import {
  EmailDeliveryError,
  isBrevoConfigured,
  OTP_EXPIRATION_MINUTES,
  OTP_RESEND_COOLDOWN_SECONDS,
  sendDigitalIdOtpEmail,
} from "@/lib/email";
import { otpRequestSchema } from "@/lib/validation";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const GENERIC_ACCEPTED_MESSAGE =
  "If an active, approved membership matches those details, a 6-digit verification code has been submitted for delivery to your registered email address.";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = await checkRateLimit(`otp_req:${ip}`, 10, 1000 * 60 * 15);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many verification requests. Please wait 15 minutes." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = otpRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request." },
        { status: 400 }
      );
    }

    if (!isBrevoConfigured()) {
      return NextResponse.json(
        { error: "Verification email service is not configured." },
        { status: 503 }
      );
    }

    const db = await getDb();
    const member = await db.query.members.findFirst({
      where: (m) =>
        and(
          eq(m.membershipNumber, parsed.data.membershipNumber),
          eq(m.email, parsed.data.email.toLowerCase())
        ),
    });

    // Do not reveal whether a membership number or email exists or its status
    if (
      !member ||
      member.isRevoked ||
      member.isArchived ||
      member.approvalStatus !== "approved" ||
      !member.membershipNumber
    ) {
      return NextResponse.json({
        ok: true,
        message: GENERIC_ACCEPTED_MESSAGE,
      });
    }

    const cooldown = await checkRateLimit(
      `otp_cooldown:${member.id}`,
      1,
      1000 * OTP_RESEND_COOLDOWN_SECONDS
    );
    if (!cooldown.allowed) {
      return NextResponse.json(
        {
          error: `Please wait ${OTP_RESEND_COOLDOWN_SECONDS} seconds before requesting another verification code.`,
        },
        { status: 429 }
      );
    }

    const otp = String(crypto.randomInt(100000, 999999));
    const otpHash = hashToken(otp);
    const expiresAt = new Date(Date.now() + 1000 * 60 * OTP_EXPIRATION_MINUTES);

    await db
      .update(schema.members)
      .set({
        otpCodeHash: otpHash,
        otpExpiresAt: expiresAt,
        updatedAt: new Date(),
      })
      .where(eq(schema.members.id, member.id));

    const firstName =
      member.firstName?.trim() ||
      member.fullName.trim().split(/\s+/)[0] ||
      "Member";

    try {
      await sendDigitalIdOtpEmail({
        toEmail: member.email,
        firstName,
        recipientName: member.fullName,
        membershipNumber: member.membershipNumber,
        otp,
        expiresInMinutes: OTP_EXPIRATION_MINUTES,
      });
    } catch (emailErr) {
      await db
        .update(schema.members)
        .set({
          otpCodeHash: null,
          otpExpiresAt: null,
          updatedAt: new Date(),
        })
        .where(eq(schema.members.id, member.id));

      const status =
        emailErr instanceof EmailDeliveryError ? emailErr.statusCode : 502;
      console.error(
        `[4-H OTP] Brevo delivery failed for member #${member.id}:`,
        emailErr instanceof Error ? emailErr.message : "Unknown error"
      );
      return NextResponse.json(
        {
          error:
            "Unable to send verification email right now. Please try again in a moment.",
        },
        { status }
      );
    }

    return NextResponse.json({
      ok: true,
      message: GENERIC_ACCEPTED_MESSAGE,
    });
  } catch (err) {
    console.error("OTP request error:", err);
    return NextResponse.json({ error: "Unable to issue verification code." }, { status: 500 });
  }
}
