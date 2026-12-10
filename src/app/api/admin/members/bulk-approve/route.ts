import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdminSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";
import { sendInitialMembershipApprovalEmail } from "@/lib/approval-email-notification";
import {
  BulkApproveValidationError,
  normalizeBulkApproveMemberIds,
} from "@/lib/member-approval-bulk";
import {
  approveMemberInTransaction,
  InvalidApprovalStateError,
  UnresolvedDuplicateFlagError,
} from "@/lib/member-registration";
import { DailyMembershipLimitError } from "@/lib/membership-number";

export type BulkApproveItemOutcome = "approved" | "skipped" | "failed";
export type BulkApproveEmailOutcome =
  | "accepted"
  | "failed"
  | "already_processed"
  | "not_applicable";

export interface BulkApproveMemberResult {
  memberId: number;
  fullName: string | null;
  membershipNumber: string | null;
  outcome: BulkApproveItemOutcome;
  reason: string;
  emailStatus: BulkApproveEmailOutcome;
  emailMessage: string | null;
}

export async function POST(request: NextRequest) {
  let session;
  try {
    session = await requireAdminSession(["super_admin", "admin"]);
  } catch (err) {
    const message = err instanceof Error ? err.message : "UNAUTHORIZED";
    return NextResponse.json(
      {
        error:
          message === "FORBIDDEN"
            ? "You do not have permission to approve members."
            : "Unauthorized",
      },
      { status: message === "FORBIDDEN" ? 403 : 401 },
    );
  }

  let body: { memberIds?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  let memberIds: number[];
  try {
    memberIds = normalizeBulkApproveMemberIds(body?.memberIds);
  } catch (err) {
    if (err instanceof BulkApproveValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Invalid member selection." },
      { status: 400 },
    );
  }

  const db = await getDb();
  const existingRows = await db
    .select({
      id: schema.members.id,
      fullName: schema.members.fullName,
      membershipNumber: schema.members.membershipNumber,
      approvalStatus: schema.members.approvalStatus,
      isRevoked: schema.members.isRevoked,
      isArchived: schema.members.isArchived,
    })
    .from(schema.members)
    .where(inArray(schema.members.id, memberIds));

  const memberById = new Map(existingRows.map((row) => [row.id, row]));
  const ip = getClientIp(request);

  const results: BulkApproveMemberResult[] = [];
  const processedMemberIds: number[] = [];

  let approvedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;
  let emailAcceptedCount = 0;
  let emailFailedCount = 0;

  for (const memberId of memberIds) {
    const existing = memberById.get(memberId);
    if (!existing) {
      skippedCount += 1;
      results.push({
        memberId,
        fullName: null,
        membershipNumber: null,
        outcome: "skipped",
        reason: "Member record not found.",
        emailStatus: "not_applicable",
        emailMessage: null,
      });
      continue;
    }

    if (existing.isRevoked) {
      skippedCount += 1;
      processedMemberIds.push(memberId);
      results.push({
        memberId,
        fullName: existing.fullName,
        membershipNumber: existing.membershipNumber,
        outcome: "skipped",
        reason: "Revoked members must be restored before approval.",
        emailStatus: "not_applicable",
        emailMessage: null,
      });
      continue;
    }

    if (existing.isArchived) {
      skippedCount += 1;
      processedMemberIds.push(memberId);
      results.push({
        memberId,
        fullName: existing.fullName,
        membershipNumber: existing.membershipNumber,
        outcome: "skipped",
        reason: "Archived members must be restored before approval.",
        emailStatus: "not_applicable",
        emailMessage: null,
      });
      continue;
    }

    if (existing.approvalStatus === "approved") {
      skippedCount += 1;
      processedMemberIds.push(memberId);
      results.push({
        memberId,
        fullName: existing.fullName,
        membershipNumber: existing.membershipNumber,
        outcome: "skipped",
        reason: "Member is already approved.",
        emailStatus: "not_applicable",
        emailMessage: null,
      });
      continue;
    }

    if (existing.approvalStatus !== "pending") {
      skippedCount += 1;
      processedMemberIds.push(memberId);
      results.push({
        memberId,
        fullName: existing.fullName,
        membershipNumber: existing.membershipNumber,
        outcome: "skipped",
        reason: `Only pending applications can be approved (current status: ${existing.approvalStatus}).`,
        emailStatus: "not_applicable",
        emailMessage: null,
      });
      continue;
    }

    try {
      const approvalResult = await db.transaction((tx) =>
        approveMemberInTransaction(tx, memberId, session.adminId, session.name),
      );

      if (!approvalResult) {
        skippedCount += 1;
        results.push({
          memberId,
          fullName: existing.fullName,
          membershipNumber: existing.membershipNumber,
          outcome: "skipped",
          reason: "Member record not found.",
          emailStatus: "not_applicable",
          emailMessage: null,
        });
        continue;
      }

      const { member: approvedMember } = approvalResult;
      approvedCount += 1;
      processedMemberIds.push(memberId);

      await recordAuditLog({
        actorType: "admin",
        actorId: session.adminId,
        action: "member.bulk_approved",
        entityType: "member",
        entityId: approvedMember.id,
        details: {
          fullName: approvedMember.fullName,
          membershipNumber: approvedMember.membershipNumber,
        },
        ipAddress: ip,
      });

      let emailStatus: BulkApproveEmailOutcome = "not_applicable";
      let emailMessage: string | null = null;

      try {
        const notification = await sendInitialMembershipApprovalEmail(
          approvedMember.id,
        );
        if (notification.status === "accepted") {
          emailStatus = "accepted";
          emailAcceptedCount += 1;
          emailMessage = "Approval email submitted to Brevo.";
        } else if (notification.status === "failed") {
          emailStatus = "failed";
          emailFailedCount += 1;
          emailMessage =
            "Approval email failed to send. You can retry from Member Profile.";
        } else if (notification.status === "already_processed") {
          emailStatus = "already_processed";
          emailMessage =
            "Approval email notification already recorded for this member.";
        }
      } catch (emailErr) {
        console.error(
          "Bulk approval email error for member",
          approvedMember.id,
          emailErr,
        );
        emailStatus = "failed";
        emailFailedCount += 1;
        emailMessage =
          "Approval email failed to send. You can retry from Member Profile.";
      }

      results.push({
        memberId: approvedMember.id,
        fullName: approvedMember.fullName,
        membershipNumber: approvedMember.membershipNumber,
        outcome: "approved",
        reason: approvedMember.membershipNumber
          ? `Approved with ID ${approvedMember.membershipNumber}.`
          : "Approved.",
        emailStatus,
        emailMessage,
      });
    } catch (err) {
      if (err instanceof UnresolvedDuplicateFlagError) {
        skippedCount += 1;
        results.push({
          memberId,
          fullName: existing.fullName,
          membershipNumber: existing.membershipNumber,
          outcome: "skipped",
          reason: "Flagged for duplicate review. Resolve duplicate first.",
          emailStatus: "not_applicable",
          emailMessage: null,
        });
        continue;
      }

      if (err instanceof InvalidApprovalStateError) {
        skippedCount += 1;
        results.push({
          memberId,
          fullName: existing.fullName,
          membershipNumber: existing.membershipNumber,
          outcome: "skipped",
          reason: err.message,
          emailStatus: "not_applicable",
          emailMessage: null,
        });
        continue;
      }

      if (err instanceof DailyMembershipLimitError) {
        failedCount += 1;
        results.push({
          memberId,
          fullName: existing.fullName,
          membershipNumber: existing.membershipNumber,
          outcome: "failed",
          reason: err.message,
          emailStatus: "not_applicable",
          emailMessage: null,
        });
        continue;
      }

      console.error("Bulk approve member error for member", memberId, err);
      failedCount += 1;
      results.push({
        memberId,
        fullName: existing.fullName,
        membershipNumber: existing.membershipNumber,
        outcome: "failed",
        reason: "Failed to approve member due to a server error.",
        emailStatus: "not_applicable",
        emailMessage: null,
      });
    }
  }

  if (approvedCount > 0) {
    revalidatePath("/admin");
    revalidatePath("/admin/members");
    revalidatePath("/members");
    revalidatePath("/membership/digital-id");
  }

  return NextResponse.json({
    results,
    processedMemberIds,
    summary: {
      totalRequested: memberIds.length,
      approvedCount,
      skippedCount,
      failedCount,
      emailAcceptedCount,
      emailFailedCount,
    },
  });
}
