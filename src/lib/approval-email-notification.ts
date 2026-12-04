import { and, eq, lt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { recordAuditLog } from "@/lib/audit";
import {
  classifyEmailFailureCategory,
  sendMembershipApprovalEmail,
} from "@/lib/email";

export const APPROVAL_NOTIFICATION_TYPE = "membership_approval";
export const MAX_APPROVAL_EMAIL_ATTEMPTS = 3;

export type ApprovalEmailDeliveryStatus =
  | "sent"
  | "failed"
  | "sending"
  | "already_sent"
  | "not_applicable";

export interface ApprovalEmailDispatchResult {
  status: ApprovalEmailDeliveryStatus;
  messageId: string | null;
  failureCategory: string | null;
  attemptCount: number;
}

export interface ApprovalNotificationSummary {
  status: "sending" | "sent" | "failed";
  providerMessageId: string | null;
  attemptCount: number;
  maxAttempts: number;
  failureCategory: string | null;
  lastAttemptedAt: string;
  sentAt: string | null;
}

function isUndefinedTableError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "42P01"
  );
}

function extractFirstName(
  firstName: string | null | undefined,
  fullName: string
): string {
  const cleanFirst = firstName?.trim();
  if (cleanFirst) return cleanFirst;
  const firstToken = fullName.trim().split(/\s+/)[0];
  return firstToken || "Member";
}

async function resolveMemberChapterName(
  chapterId: number | null | undefined,
  chapterAffiliationText: string | null | undefined
): Promise<string | null> {
  if (chapterId) {
    const db = await getDb();
    const rows = await db
      .select({ name: schema.chapters.name })
      .from(schema.chapters)
      .where(eq(schema.chapters.id, chapterId))
      .limit(1);
    if (rows[0]?.name) {
      return rows[0].name;
    }
  }
  const fallback = chapterAffiliationText?.trim();
  return fallback || null;
}

export async function resetApprovalNotificationForRestore(
  memberId: number
): Promise<void> {
  try {
    const db = await getDb();
    await db
      .delete(schema.memberEmailNotifications)
      .where(
        and(
          eq(schema.memberEmailNotifications.memberId, memberId),
          eq(
            schema.memberEmailNotifications.notificationType,
            APPROVAL_NOTIFICATION_TYPE
          )
        )
      );
  } catch (err) {
    if (isUndefinedTableError(err)) {
      return;
    }
    console.error("Failed to reset approval notification on restore:", err);
  }
}

export async function getApprovalNotificationSummary(
  memberId: number
): Promise<ApprovalNotificationSummary | null> {
  try {
    const db = await getDb();
    const rows = await db
      .select()
      .from(schema.memberEmailNotifications)
      .where(
        and(
          eq(schema.memberEmailNotifications.memberId, memberId),
          eq(
            schema.memberEmailNotifications.notificationType,
            APPROVAL_NOTIFICATION_TYPE
          )
        )
      )
      .limit(1);

    const row = rows[0];
    if (!row) return null;

    return {
      status: row.status as "sending" | "sent" | "failed",
      providerMessageId: row.providerMessageId ?? null,
      attemptCount: row.attemptCount,
      maxAttempts: MAX_APPROVAL_EMAIL_ATTEMPTS,
      failureCategory: row.failureCategory ?? null,
      lastAttemptedAt: row.lastAttemptedAt.toISOString(),
      sentAt: row.sentAt ? row.sentAt.toISOString() : null,
    };
  } catch (err) {
    if (isUndefinedTableError(err)) {
      return null;
    }
    console.error("Failed to load approval notification summary:", err);
    return null;
  }
}

/**
 * Sends the initial Membership Approval email after the database approval
 * transaction has committed. Uses a unique DB tracking row to prevent
 * duplicate sends from concurrent requests and never throws/rolls back approval.
 */
export async function sendInitialMembershipApprovalEmail(
  memberId: number
): Promise<ApprovalEmailDispatchResult> {
  try {
    const db = await getDb();
    const memberRows = await db
      .select({
        id: schema.members.id,
        email: schema.members.email,
        firstName: schema.members.firstName,
        fullName: schema.members.fullName,
        membershipNumber: schema.members.membershipNumber,
        approvalStatus: schema.members.approvalStatus,
        isRevoked: schema.members.isRevoked,
        isArchived: schema.members.isArchived,
        chapterId: schema.members.chapterId,
        chapterAffiliationText: schema.members.chapterAffiliationText,
      })
      .from(schema.members)
      .where(eq(schema.members.id, memberId))
      .limit(1);

    const member = memberRows[0];
    if (
      !member ||
      member.approvalStatus !== "approved" ||
      member.isRevoked ||
      member.isArchived ||
      !member.membershipNumber ||
      !member.email
    ) {
      return {
        status: "not_applicable",
        messageId: null,
        failureCategory: null,
        attemptCount: 0,
      };
    }

    const now = new Date();
    let trackingId: number | null = null;
    let trackingTableAvailable = true;

    try {
      const inserted = await db
        .insert(schema.memberEmailNotifications)
        .values({
          memberId: member.id,
          notificationType: APPROVAL_NOTIFICATION_TYPE,
          status: "sending",
          attemptCount: 1,
          lastAttemptedAt: now,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing({
          target: [
            schema.memberEmailNotifications.memberId,
            schema.memberEmailNotifications.notificationType,
          ],
        })
        .returning({ id: schema.memberEmailNotifications.id });

      if (inserted.length === 0) {
        return {
          status: "already_sent",
          messageId: null,
          failureCategory: null,
          attemptCount: 1,
        };
      }
      trackingId = inserted[0].id;
    } catch (err) {
      if (isUndefinedTableError(err)) {
        trackingTableAvailable = false;
      } else {
        throw err;
      }
    }

    const chapterName = await resolveMemberChapterName(
      member.chapterId,
      member.chapterAffiliationText
    );
    const firstName = extractFirstName(member.firstName, member.fullName);

    try {
      const { messageId } = await sendMembershipApprovalEmail({
        toEmail: member.email,
        firstName,
        recipientName: member.fullName,
        membershipNumber: member.membershipNumber,
        chapterName,
      });

      const sentAt = new Date();
      if (trackingTableAvailable && trackingId !== null) {
        await db
          .update(schema.memberEmailNotifications)
          .set({
            status: "sent",
            providerMessageId: messageId,
            failureCategory: null,
            sentAt,
            updatedAt: sentAt,
          })
          .where(eq(schema.memberEmailNotifications.id, trackingId));
      }

      return {
        status: "sent",
        messageId,
        failureCategory: null,
        attemptCount: 1,
      };
    } catch (sendErr) {
      const failureCategory = classifyEmailFailureCategory(sendErr);
      if (trackingTableAvailable && trackingId !== null) {
        await db
          .update(schema.memberEmailNotifications)
          .set({
            status: "failed",
            failureCategory,
            updatedAt: new Date(),
          })
          .where(eq(schema.memberEmailNotifications.id, trackingId));
      }

      return {
        status: "failed",
        messageId: null,
        failureCategory,
        attemptCount: 1,
      };
    }
  } catch (err) {
    console.error("Approval email dispatch error:", err);
    return {
      status: "failed",
      messageId: null,
      failureCategory: "delivery_failed",
      attemptCount: 1,
    };
  }
}

export class ApprovalRetryError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "ApprovalRetryError";
    this.statusCode = statusCode;
  }
}

/**
 * Allows a Super Admin to retry a failed approval email notification,
 * enforcing a strict attempt limit and preventing resending once sent.
 */
export async function retryMembershipApprovalEmail(params: {
  memberId: number;
  actorAdminId: number;
  ipAddress?: string | null;
}): Promise<ApprovalEmailDispatchResult> {
  const db = await getDb();
  const memberRows = await db
    .select({
      id: schema.members.id,
      email: schema.members.email,
      firstName: schema.members.firstName,
      fullName: schema.members.fullName,
      membershipNumber: schema.members.membershipNumber,
      approvalStatus: schema.members.approvalStatus,
      isRevoked: schema.members.isRevoked,
      isArchived: schema.members.isArchived,
      chapterId: schema.members.chapterId,
      chapterAffiliationText: schema.members.chapterAffiliationText,
    })
    .from(schema.members)
    .where(eq(schema.members.id, params.memberId))
    .limit(1);

  const member = memberRows[0];
  if (!member) {
    throw new ApprovalRetryError("Member record not found.", 404);
  }
  if (
    member.approvalStatus !== "approved" ||
    member.isRevoked ||
    member.isArchived ||
    !member.membershipNumber
  ) {
    throw new ApprovalRetryError(
      "Approval notification retry is only available for active approved members.",
      400
    );
  }

  let existingRow: typeof schema.memberEmailNotifications.$inferSelect | undefined;
  try {
    const existing = await db
      .select()
      .from(schema.memberEmailNotifications)
      .where(
        and(
          eq(schema.memberEmailNotifications.memberId, member.id),
          eq(
            schema.memberEmailNotifications.notificationType,
            APPROVAL_NOTIFICATION_TYPE
          )
        )
      )
      .limit(1);
    existingRow = existing[0];
  } catch (err) {
    if (isUndefinedTableError(err)) {
      throw new ApprovalRetryError(
        "Email notification tracking table is not initialized yet. Run manual migration 14_member_email_notifications.sql.",
        503
      );
    }
    throw err;
  }

  if (existingRow?.status === "sent") {
    throw new ApprovalRetryError(
      "Approval notification email has already been sent.",
      409
    );
  }
  if (existingRow?.status === "sending") {
    throw new ApprovalRetryError(
      "Approval notification email is currently being sent.",
      409
    );
  }
  if (existingRow && existingRow.attemptCount >= MAX_APPROVAL_EMAIL_ATTEMPTS) {
    throw new ApprovalRetryError(
      `Maximum retry attempts (${MAX_APPROVAL_EMAIL_ATTEMPTS}) reached for approval notification.`,
      429
    );
  }

  const now = new Date();
  let trackingId: number;
  let nextAttemptCount: number;

  if (existingRow) {
    const claimed = await db
      .update(schema.memberEmailNotifications)
      .set({
        status: "sending",
        attemptCount: existingRow.attemptCount + 1,
        failureCategory: null,
        lastAttemptedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.memberEmailNotifications.id, existingRow.id),
          eq(schema.memberEmailNotifications.status, "failed"),
          lt(
            schema.memberEmailNotifications.attemptCount,
            MAX_APPROVAL_EMAIL_ATTEMPTS
          )
        )
      )
      .returning({
        id: schema.memberEmailNotifications.id,
        attemptCount: schema.memberEmailNotifications.attemptCount,
      });

    if (claimed.length === 0) {
      throw new ApprovalRetryError(
        "Approval notification is already being processed or cannot be retried.",
        409
      );
    }
    trackingId = claimed[0].id;
    nextAttemptCount = claimed[0].attemptCount;
  } else {
    const inserted = await db
      .insert(schema.memberEmailNotifications)
      .values({
        memberId: member.id,
        notificationType: APPROVAL_NOTIFICATION_TYPE,
        status: "sending",
        attemptCount: 1,
        lastAttemptedAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing({
        target: [
          schema.memberEmailNotifications.memberId,
          schema.memberEmailNotifications.notificationType,
        ],
      })
      .returning({
        id: schema.memberEmailNotifications.id,
        attemptCount: schema.memberEmailNotifications.attemptCount,
      });

    if (inserted.length === 0) {
      throw new ApprovalRetryError(
        "Approval notification is already being processed.",
        409
      );
    }
    trackingId = inserted[0].id;
    nextAttemptCount = inserted[0].attemptCount;
  }

  const chapterName = await resolveMemberChapterName(
    member.chapterId,
    member.chapterAffiliationText
  );
  const firstName = extractFirstName(member.firstName, member.fullName);

  try {
    const { messageId } = await sendMembershipApprovalEmail({
      toEmail: member.email,
      firstName,
      recipientName: member.fullName,
      membershipNumber: member.membershipNumber,
      chapterName,
    });

    const sentAt = new Date();
    await db
      .update(schema.memberEmailNotifications)
      .set({
        status: "sent",
        providerMessageId: messageId,
        failureCategory: null,
        sentAt,
        updatedAt: sentAt,
      })
      .where(eq(schema.memberEmailNotifications.id, trackingId));

    await recordAuditLog({
      actorType: "admin",
      actorId: params.actorAdminId,
      action: "member.approval_email_retried",
      entityType: "member",
      entityId: member.id,
      details: {
        status: "sent",
        attemptCount: nextAttemptCount,
        providerMessageId: messageId,
      },
      ipAddress: params.ipAddress ?? null,
    });

    return {
      status: "sent",
      messageId,
      failureCategory: null,
      attemptCount: nextAttemptCount,
    };
  } catch (sendErr) {
    const failureCategory = classifyEmailFailureCategory(sendErr);
    await db
      .update(schema.memberEmailNotifications)
      .set({
        status: "failed",
        failureCategory,
        updatedAt: new Date(),
      })
      .where(eq(schema.memberEmailNotifications.id, trackingId));

    await recordAuditLog({
      actorType: "admin",
      actorId: params.actorAdminId,
      action: "member.approval_email_retried",
      entityType: "member",
      entityId: member.id,
      details: {
        status: "failed",
        attemptCount: nextAttemptCount,
        failureCategory,
      },
      ipAddress: params.ipAddress ?? null,
    });

    return {
      status: "failed",
      messageId: null,
      failureCategory,
      attemptCount: nextAttemptCount,
    };
  }
}
