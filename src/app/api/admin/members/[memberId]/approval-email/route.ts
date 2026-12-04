import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import {
  ApprovalRetryError,
  resendMembershipApprovalEmail,
} from "@/lib/approval-email-notification";
import { getClientIp } from "@/lib/rate-limit";

export async function POST(
  request: Request,
  context: { params: Promise<{ memberId: string }> }
) {
  try {
    const admin = await requireAdminSession(["super_admin"]);
    const { memberId: rawId } = await context.params;
    const memberId = Number(rawId);
    if (!Number.isInteger(memberId) || memberId <= 0) {
      return NextResponse.json({ error: "Invalid member ID." }, { status: 400 });
    }

    let confirmUncertainRetry = false;
    try {
      const body = (await request.json()) as {
        confirmUncertainRetry?: unknown;
      };
      confirmUncertainRetry = body?.confirmUncertainRetry === true;
    } catch {
      // Empty body is valid for standard retries
    }

    const emailNotification = await resendMembershipApprovalEmail({
      memberId,
      actorAdminId: admin.adminId,
      ipAddress: getClientIp(request),
      confirmUncertainRetry,
    });

    if (emailNotification.status === "failed") {
      return NextResponse.json(
        {
          ok: false,
          error: "Approval email failed. Please retry.",
          emailNotification,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Approval email submitted successfully.",
      emailNotification,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json(
        { error: "Forbidden: Super Admin access required." },
        { status: 403 }
      );
    }
    if (err instanceof ApprovalRetryError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("Approval email resend error:", err);
    return NextResponse.json(
      { error: "Approval email failed. Please retry." },
      { status: 500 }
    );
  }
}
