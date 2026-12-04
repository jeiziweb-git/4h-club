import { and, eq, lt, ne, or } from "drizzle-orm";
import { getDb } from "@/db";
import { chapters, memberEmailNotifications, members } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import {
  classifyEmailFailureCategory,
  sendMembershipApprovalEmail,
} from "@/lib/email";

export const APPROVAL_NOTIFICATION_TYPE = "membership_approval";
export const RESEND_COOLDOWN_SECONDS = 60;
export const STALE_SENDING_LOCK_SECONDS = 60;

export type ApprovalEmailDeliveryStatus =
  | "pending"
  | "sending"
  | "accepted"
  | "failed"
  | "unknown"
  | "already_processed"
  | "not_applicable";

export interface ApprovalEmailDispatchResult {
  status: ApprovalEmailDeliveryStatus;
  messageId: string | null;
  failureCategory: string | null;
  attemptCount: number;
}

export interface ApprovalNotificationSummary {
  status: "pending" | "sending" | "accepted" | "failed" | "unknown";
  providerMessageId: string | null;
  attemptCount: number;
  failureCategory: string | null;
  lastAttemptedAt: string;
  lastAcceptedAt: string | null;
  cooldownRemainingSeconds: number;
}

export function resolveNotificationSummaryStatus(
  rawStatus: string,
  lastAttemptedAt: Date,
  now: Date = new Date()
): "pending" | "sending" | "accepted" | "failed" | "unknown" {
  if (rawStatus === "sent" || rawStatus === "accepted") return "accepted";
  if (rawStatus === "failed") return "failed";
  if (rawStatus === "unknown") return "unknown";
  if (rawStatus === "sending") {
    const elapsedSec = Math.floor(
      (now.getTime() - lastAttemptedAt.getTime()) / 1000
    );
    return elapsedSec >= STALE_SENDING_LOCK_SECONDS ? "unknown" : "sending";
  }
  return "pending";
}

export type LockEvaluationOutcome =
  | { action: "allow" }
  | { action: "allow_stale_reclaim" }
  | { action: "reject"; statusCode: 409 | 429; message: string };

/**
 * Evaluates whether a resend attempt may proceed against an existing
 * notification tracking row. Distinguishes active sending locks,
 * stale/abandoned sending locks with unknown outcome, and cooldown windows.
 */
export function evaluateResendLock(
  existingRow: {
    status: string;
    lastAttemptedAt: Date;
    failureCategory?: string | null;
  },
  now: Date = new Date(),
  options: { confirmUncertainRetry?: boolean } = {}
): LockEvaluationOutcome {
  const elapsedSec = Math.floor(
    (now.getTime() - existingRow.lastAttemptedAt.getTime()) / 1000
  );

  if (existingRow.status === "sending") {
    if (elapsedSec < STALE_SENDING_LOCK_SECONDS) {
      return {
        action: "reject",
        statusCode: 409,
        message: "An email request is currently processing.",
      };
    }
    if (!options.confirmUncertainRetry) {
      return {
        action: "reject",
        statusCode: 409,
        message:
          "Previous email status could not be confirmed. Please check before resending.",
      };
    }
    return { action: "allow_stale_reclaim" };
  }

  if (existingRow.status === "unknown" && !options.confirmUncertainRetry) {
    return {
      action: "reject",
      statusCode: 409,
      message:
        "Previous email status could not be confirmed. Please check before resending.",
    };
  }

  if (elapsedSec < RESEND_COOLDOWN_SECONDS) {
    const waitSec = RESEND_COOLDOWN_SECONDS - Math.max(0, elapsedSec);
    return {
      action: "reject",
      statusCode: 429,
      message: `Please wait ${waitSec}s before resending the approval email.`,
    };
  }

  return { action: "allow" };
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
      .select({ name: chapters.name })
      .from(chapters)
      .where(eq(chapters.id, chapterId))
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
    const rows = await db
      .select()
      .from(memberEmailNotifications)
      .where(
        and(
          eq(memberEmailNotifications.memberId, memberId),
          eq(
            memberEmailNotifications.notificationType,
            APPROVAL_NOTIFICATION_TYPE
          )
        )
      )
      .limit(1);

    const row = rows[0];
    if (!row) return null;

    const now = new Date();
    const elapsedSec = Math.floor(
      (now.getTime() - row.lastAttemptedAt.getTime()) / 1000
    );
    const cooldownRemainingSeconds = Math.max(
      0,
      RESEND_COOLDOWN_SECONDS - Math.max(0, elapsedSec)
    );

    const resolvedStatus = resolveNotificationSummaryStatus(
      row.status,
      row.lastAttemptedAt,
      now
    );
    const lastAccepted =
      row.sentAt ??
      (resolvedStatus === "accepted" ? row.lastAttemptedAt : null);

    return {
      status: resolvedStatus,
      providerMessageId: row.providerMessageId ?? null,
      attemptCount: row.attemptCount,
      failureCategory:
        resolvedStatus === "unknown" && !row.failureCategory
          ? "unknown_outcome"
          : (row.failureCategory ?? null),
      lastAttemptedAt: row.lastAttemptedAt.toISOString(),
      lastAcceptedAt: lastAccepted ? lastAccepted.toISOString() : null,
      cooldownRemainingSeconds,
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
 * Automatically attempts the approval email on first membership approval.
 * If an approval notification record already exists for the member, does not
 * automatically resend (Super Admin can resend manually).
 */
export async function sendInitialMembershipApprovalEmail(
  memberId: number,
  sendEmailImpl: typeof sendMembershipApprovalEmail = sendMembershipApprovalEmail
): Promise<ApprovalEmailDispatchResult> {
  try {
    const db = await getDb();
    const memberRows = await db
      .select({
        id: members.id,
        email: members.email,
        firstName: members.firstName,
        fullName: members.fullName,
        membershipNumber: members.membershipNumber,
        approvalStatus: members.approvalStatus,
        isRevoked: members.isRevoked,
        isArchived: members.isArchived,
        chapterId: members.chapterId,
        chapterAffiliationText: members.chapterAffiliationText,
      })
      .from(members)
      .where(eq(members.id, memberId))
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
    let trackingAvailable = true;

    try {
      const inserted = await db
        .insert(memberEmailNotifications)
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
            memberEmailNotifications.memberId,
            memberEmailNotifications.notificationType,
          ],
        })
        .returning({ id: memberEmailNotifications.id });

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
      if (isUndefinedTableError(err)) {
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

    let messageId: string | null = null;
    try {
      const sent = await sendEmailImpl({
        toEmail: member.email,
        firstName,
        recipientName: member.fullName,
        membershipNumber: member.membershipNumber,
        chapterName,
      });
      messageId = sent.messageId;
    } catch (sendErr) {
      const failureCategory = classifyEmailFailureCategory(sendErr);
      if (trackingAvailable && trackingId !== null) {
        try {
          await db
            .update(memberEmailNotifications)
            .set({
              status: "failed",
              failureCategory,
              updatedAt: new Date(),
            })
            .where(eq(memberEmailNotifications.id, trackingId));
        } catch (dbErr) {
          console.error(
            "[EMAIL_TRACKING] Failed to record failed approval notification state:",
            { memberId: member.id, failureCategory, dbErr }
          );
        }
      }

      return {
        status: "failed",
        messageId: null,
        failureCategory,
        attemptCount: 1,
      };
    }

    const acceptedAt = new Date();
    if (trackingAvailable && trackingId !== null) {
      try {
        await db
          .update(memberEmailNotifications)
          .set({
            status: "accepted",
            providerMessageId: messageId,
            failureCategory: null,
            sentAt: acceptedAt,
            updatedAt: acceptedAt,
          })
          .where(eq(memberEmailNotifications.id, trackingId));
      } catch (dbErr) {
        console.error(
          "[EMAIL_TRACKING] Provider accepted initial approval email but tracking update failed:",
          { memberId: member.id, providerMessageId: messageId, dbErr }
        );
        return {
          status: "accepted",
          messageId,
          failureCategory: "tracking_update_failed",
          attemptCount: 1,
        };
      }
    }

    return {
      status: "accepted",
      messageId,
      failureCategory: null,
      attemptCount: 1,
    };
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
 * Super Admin-only manual resend for an approved, active member.
 * Updates the existing member_email_notifications record (or creates one if
 * none existed yet), enforces a cooldown, atomically reclaims stale/abandoned
 * sending locks when explicitly confirmed, and prevents simultaneous sends.
 */
export async function resendMembershipApprovalEmail(
  params: {
    memberId: number;
    actorAdminId: number;
    ipAddress?: string | null;
    confirmUncertainRetry?: boolean;
  },
  sendEmailImpl: typeof sendMembershipApprovalEmail = sendMembershipApprovalEmail
): Promise<ApprovalEmailDispatchResult> {
  const db = await getDb();
  const memberRows = await db
    .select({
      id: members.id,
      email: members.email,
      firstName: members.firstName,
      fullName: members.fullName,
      membershipNumber: members.membershipNumber,
      approvalStatus: members.approvalStatus,
      isRevoked: members.isRevoked,
      isArchived: members.isArchived,
      chapterId: members.chapterId,
      chapterAffiliationText: members.chapterAffiliationText,
    })
    .from(members)
    .where(eq(members.id, params.memberId))
    .limit(1);

  const member = memberRows[0];
  if (!member) {
    throw new ApprovalRetryError("Member record not found.", 404);
  }
  if (
    member.approvalStatus !== "approved" ||
    member.isRevoked ||
    member.isArchived ||
    !member.membershipNumber ||
    !member.email
  ) {
    throw new ApprovalRetryError(
      "Resending approval emails is only available for active approved members.",
      400
    );
  }

  let existingRow:
    | typeof memberEmailNotifications.$inferSelect
    | undefined;
  try {
    const existing = await db
      .select()
      .from(memberEmailNotifications)
      .where(
        and(
          eq(memberEmailNotifications.memberId, member.id),
          eq(
            memberEmailNotifications.notificationType,
            APPROVAL_NOTIFICATION_TYPE
          )
        )
      )
      .limit(1);
    existingRow = existing[0];
  } catch (err) {
    if (isUndefinedTableError(err)) {
      throw new ApprovalRetryError(
        "Email notification tracking table is not initialized.",
        503
      );
    }
    throw err;
  }

  const now = new Date();
  const staleCutoff = new Date(
    now.getTime() - STALE_SENDING_LOCK_SECONDS * 1000
  );

  if (existingRow) {
    const lockDecision = evaluateResendLock(existingRow, now, {
      confirmUncertainRetry: params.confirmUncertainRetry,
    });
    if (lockDecision.action === "reject") {
      // Transition stale sending row out of 'sending' into 'unknown' so UI reflects uncertain state
      if (
        existingRow.status === "sending" &&
        existingRow.lastAttemptedAt < staleCutoff
      ) {
        await db
          .update(memberEmailNotifications)
          .set({
            status: "unknown",
            failureCategory: "unknown_outcome",
            updatedAt: now,
          })
          .where(
            and(
              eq(memberEmailNotifications.id, existingRow.id),
              eq(memberEmailNotifications.status, "sending"),
              lt(memberEmailNotifications.lastAttemptedAt, staleCutoff)
            )
          )
          .catch(() => {});
      }
      throw new ApprovalRetryError(
        lockDecision.message,
        lockDecision.statusCode
      );
    }
  }

  let trackingId: number;
  let attemptCount: number;

  if (existingRow) {
    const claimed = await db
      .update(memberEmailNotifications)
      .set({
        status: "sending",
        attemptCount: existingRow.attemptCount + 1,
        failureCategory: null,
        lastAttemptedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(memberEmailNotifications.id, existingRow.id),
          or(
            ne(memberEmailNotifications.status, "sending"),
            lt(memberEmailNotifications.lastAttemptedAt, staleCutoff)
          )
        )
      )
      .returning({
        id: memberEmailNotifications.id,
        attemptCount: memberEmailNotifications.attemptCount,
      });

    if (claimed.length === 0) {
      throw new ApprovalRetryError(
        "An email request is currently processing.",
        409
      );
    }
    trackingId = claimed[0].id;
    attemptCount = claimed[0].attemptCount;
  } else {
    const inserted = await db
      .insert(memberEmailNotifications)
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
          memberEmailNotifications.memberId,
          memberEmailNotifications.notificationType,
        ],
      })
      .returning({
        id: memberEmailNotifications.id,
        attemptCount: memberEmailNotifications.attemptCount,
      });

    if (inserted.length === 0) {
      throw new ApprovalRetryError(
        "An email request is currently processing.",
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

  let messageId: string | null = null;
  try {
    const sent = await sendEmailImpl({
      toEmail: member.email,
      firstName,
      recipientName: member.fullName,
      membershipNumber: member.membershipNumber,
      chapterName,
    });
    messageId = sent.messageId;
  } catch (sendErr) {
    const failureCategory = classifyEmailFailureCategory(sendErr);
    try {
      await db
        .update(memberEmailNotifications)
        .set({
          status: "failed",
          failureCategory,
          updatedAt: new Date(),
        })
        .where(eq(memberEmailNotifications.id, trackingId));
    } catch (dbErr) {
      console.error(
        "[EMAIL_TRACKING] Failed to persist failed resend state:",
        { memberId: member.id, failureCategory, dbErr }
      );
    }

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

  const acceptedAt = new Date();
  try {
    await db
      .update(memberEmailNotifications)
      .set({
        status: "accepted",
        providerMessageId: messageId,
        failureCategory: null,
        sentAt: acceptedAt,
        updatedAt: acceptedAt,
      })
      .where(eq(memberEmailNotifications.id, trackingId));
  } catch (dbErr) {
    console.error(
      "[EMAIL_TRACKING] Provider accepted approval email resend but DB update failed:",
      { memberId: member.id, providerMessageId: messageId, dbErr }
    );
    return {
      status: "accepted",
      messageId,
      failureCategory: "tracking_update_failed",
      attemptCount,
    };
  }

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
}
