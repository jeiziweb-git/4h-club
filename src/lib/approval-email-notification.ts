import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { recordAuditLog } from "@/lib/audit";
import {
  classifyEmailFailureCategory,
  sendMembershipApprovalEmail,
} from "@/lib/email";

export const APPROVAL_NOTIFICATION_TYPE = "membership_approval";
export const RESEND_COOLDOWN_SECONDS = 60;

export type ApprovalEmailDeliveryStatus =
  | "pending"
  | "sending"
  | "accepted"
  | "failed"
  | "already_processed"
  | "not_applicable";

export interface ApprovalEmailDispatchResult {
  status: ApprovalEmailDeliveryStatus;
  messageId: string | null;
  failureCategory: string | null;
  attemptCount: number;
}

export interface ApprovalNotificationSummary {
  status: "pending" | "sending" | "accepted" | "failed";
  providerMessageId: string | null;
  attemptCount: number;
  failureCategory: string | null;
  lastAttemptedAt: string;
  lastAcceptedAt: string | null;
  cooldownRemainingSeconds: number;
}

function normalizeStatus(
  raw: string
): "pending" | "sending" | "accepted" | "failed" {
  if (raw === "sent" || raw === "accepted") return "accepted";
  if (raw === "failed") return "failed";
  if (raw === "sending") return "sending";
  return "pending";
}

function isSchemaMissingError(err: unknown): boolean {
  if (typeof err !== "object" || err === null || !("code" in err)) return false;
  const code = (err as { code?: string }).code;
  return code === "42P01" || code === "42703";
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

export async function getApprovalNotificationSummary(
  memberId: number
): Promise<ApprovalNotificationSummary | null> {
  try {
    const db = await getDb();
    const [latestRows, acceptedRows] = await Promise.all([
      db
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
        .orderBy(
          desc(schema.memberEmailNotifications.lastAttemptedAt),
          desc(schema.memberEmailNotifications.id)
        )
        .limit(1),
      db
        .select({
          sentAt: schema.memberEmailNotifications.sentAt,
          lastAttemptedAt: schema.memberEmailNotifications.lastAttemptedAt,
        })
        .from(schema.memberEmailNotifications)
        .where(
          and(
            eq(schema.memberEmailNotifications.memberId, memberId),
            eq(
              schema.memberEmailNotifications.notificationType,
              APPROVAL_NOTIFICATION_TYPE
            ),
            inArray(schema.memberEmailNotifications.status, ["accepted", "sent"])
          )
        )
        .orderBy(
          desc(schema.memberEmailNotifications.sentAt),
          desc(schema.memberEmailNotifications.id)
        )
        .limit(1),
    ]);

    const row = latestRows[0];
    if (!row) return null;

    const elapsedSec = Math.floor(
      (Date.now() - row.lastAttemptedAt.getTime()) / 1000
    );
    const cooldownRemainingSeconds = Math.max(
      0,
      RESEND_COOLDOWN_SECONDS - Math.max(0, elapsedSec)
    );

    const lastAccepted =
      acceptedRows[0]?.sentAt ?? acceptedRows[0]?.lastAttemptedAt ?? null;

    return {
      status: normalizeStatus(row.status),
      providerMessageId: row.providerMessageId ?? null,
      attemptCount: row.attemptCount,
      failureCategory: row.failureCategory ?? null,
      lastAttemptedAt: row.lastAttemptedAt.toISOString(),
      lastAcceptedAt: lastAccepted ? lastAccepted.toISOString() : null,
      cooldownRemainingSeconds,
    };
  } catch (err) {
    if (isSchemaMissingError(err)) {
      return null;
    }
    console.error("Failed to load approval notification summary:", err);
    return null;
  }
}

/**
 * Sends a Membership Approval notification for a specific approval event
 * (initial approval or reapproval after Pending/Restore). Deduplicates per
 * approvalRecordId so concurrent requests for one approval cannot double-send,
 * while future reapproval events remain free to send a new notification.
 */
export async function sendApprovalNotificationForEvent(
  memberId: number,
  approvalRecordId?: number | null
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
    const eventKey = approvalRecordId
      ? `approval:${approvalRecordId}`
      : `approval-ts:${now.getTime()}`;

    let trackingId: number | null = null;
    let trackingAvailable = true;

    try {
      const inserted = await db
        .insert(schema.memberEmailNotifications)
        .values({
          memberId: member.id,
          notificationType: APPROVAL_NOTIFICATION_TYPE,
          eventKey,
          approvalRecordId: approvalRecordId ?? null,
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
            schema.memberEmailNotifications.eventKey,
          ],
        })
        .returning({ id: schema.memberEmailNotifications.id });

      if (inserted.length === 0) {
        return {
          status: "already_processed",
          messageId: null,
          failureCategory: null,
          attemptCount: 1,
        };
      }
      trackingId = inserted[0].id;
    } catch (err) {
      if (isSchemaMissingError(err)) {
        trackingAvailable = false;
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

      const acceptedAt = new Date();
      if (trackingAvailable && trackingId !== null) {
        await db
          .update(schema.memberEmailNotifications)
          .set({
            status: "accepted",
            providerMessageId: messageId,
            failureCategory: null,
            sentAt: acceptedAt,
            updatedAt: acceptedAt,
          })
          .where(eq(schema.memberEmailNotifications.id, trackingId));
      }

      return {
        status: "accepted",
        messageId,
        failureCategory: null,
        attemptCount: 1,
      };
    } catch (sendErr) {
      const failureCategory = classifyEmailFailureCategory(sendErr);
      if (trackingAvailable && trackingId !== null) {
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
 * Super Admin-only action to retry a failed approval email or explicitly
 * resend an approval notification for an active approved member without
 * changing approval status or Membership ID. Enforces cooldown and
 * duplicate-request protection.
 */
export async function resendMembershipApprovalEmail(params: {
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
      "Resending approval emails is only available for active approved members.",
      400
    );
  }

  let latestRow:
    | typeof schema.memberEmailNotifications.$inferSelect
    | undefined;
  try {
    const latest = await db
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
      .orderBy(
        desc(schema.memberEmailNotifications.lastAttemptedAt),
        desc(schema.memberEmailNotifications.id)
      )
      .limit(1);
    latestRow = latest[0];
  } catch (err) {
    if (isSchemaMissingError(err)) {
      throw new ApprovalRetryError(
        "Email notification tracking migration (15_approval_notification_events.sql) has not been applied yet.",
        503
      );
    }
    throw err;
  }

  const now = new Date();
  if (latestRow) {
    const elapsedSec = Math.floor(
      (now.getTime() - latestRow.lastAttemptedAt.getTime()) / 1000
    );
    if (latestRow.status === "sending" && elapsedSec < RESEND_COOLDOWN_SECONDS) {
      throw new ApprovalRetryError(
        "An approval email request is already in progress.",
        409
      );
    }
    if (elapsedSec < RESEND_COOLDOWN_SECONDS) {
      const waitSec = RESEND_COOLDOWN_SECONDS - Math.max(0, elapsedSec);
      throw new ApprovalRetryError(
        `Please wait ${waitSec}s before resending the approval email.`,
        429
      );
    }
  }

  let trackingId: number;
  let attemptCount: number;

  if (latestRow && latestRow.status === "failed") {
    const claimed = await db
      .update(schema.memberEmailNotifications)
      .set({
        status: "sending",
        attemptCount: latestRow.attemptCount + 1,
        failureCategory: null,
        lastAttemptedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.memberEmailNotifications.id, latestRow.id),
          eq(schema.memberEmailNotifications.status, "failed")
        )
      )
      .returning({
        id: schema.memberEmailNotifications.id,
        attemptCount: schema.memberEmailNotifications.attemptCount,
      });

    if (claimed.length === 0) {
      throw new ApprovalRetryError(
        "Approval notification is already being processed.",
        409
      );
    }
    trackingId = claimed[0].id;
    attemptCount = claimed[0].attemptCount;
  } else {
    const eventKey = `resend:${now.getTime()}`;
    const inserted = await db
      .insert(schema.memberEmailNotifications)
      .values({
        memberId: member.id,
        notificationType: APPROVAL_NOTIFICATION_TYPE,
        eventKey,
        approvalRecordId: null,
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
          schema.memberEmailNotifications.eventKey,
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
    attemptCount = inserted[0].attemptCount;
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

    const acceptedAt = new Date();
    await db
      .update(schema.memberEmailNotifications)
      .set({
        status: "accepted",
        providerMessageId: messageId,
        failureCategory: null,
        sentAt: acceptedAt,
        updatedAt: acceptedAt,
      })
      .where(eq(schema.memberEmailNotifications.id, trackingId));

    await recordAuditLog({
      actorType: "admin",
      actorId: params.actorAdminId,
      action: "member.approval_email_resent",
      entityType: "member",
      entityId: member.id,
      details: {
        status: "accepted",
        attemptCount,
        providerMessageId: messageId,
      },
      ipAddress: params.ipAddress ?? null,
    });

    return {
      status: "accepted",
      messageId,
      failureCategory: null,
      attemptCount,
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
      action: "member.approval_email_resent",
      entityType: "member",
      entityId: member.id,
      details: {
        status: "failed",
        attemptCount,
        failureCategory,
      },
      ipAddress: params.ipAddress ?? null,
    });

    return {
      status: "failed",
      messageId: null,
      failureCategory,
      attemptCount,
    };
  }
}
