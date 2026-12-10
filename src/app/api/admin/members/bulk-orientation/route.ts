import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdminSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";
import {
  BulkOrientationValidationError,
  getBulkOrientationEligibility,
  normalizeBulkOrientationRequest,
  type BulkOrientationTargetStatus,
} from "@/lib/member-orientation-bulk";

export type BulkOrientationItemOutcome = "updated" | "skipped" | "failed";

export interface BulkOrientationMemberResult {
  memberId: number;
  fullName: string | null;
  previousOrientationStatus: string | null;
  orientationStatus: BulkOrientationTargetStatus | null;
  outcome: BulkOrientationItemOutcome;
  reason: string;
}

export async function POST(request: NextRequest) {
  let session;
  try {
    session = await requireAdminSession(["super_admin", "admin", "staff"]);
  } catch (err) {
    const message = err instanceof Error ? err.message : "UNAUTHORIZED";
    return NextResponse.json(
      {
        error:
          message === "FORBIDDEN"
            ? "You do not have permission to update orientation status."
            : "Unauthorized",
      },
      { status: message === "FORBIDDEN" ? 403 : 401 },
    );
  }

  let body: { memberIds?: unknown; orientationStatus?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  let memberIds: number[];
  let targetStatus: BulkOrientationTargetStatus;
  try {
    const normalized = normalizeBulkOrientationRequest(
      body?.memberIds,
      body?.orientationStatus,
    );
    memberIds = normalized.memberIds;
    targetStatus = normalized.targetStatus;
  } catch (err) {
    if (err instanceof BulkOrientationValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Invalid orientation update request." },
      { status: 400 },
    );
  }

  const db = await getDb();
  const existingRows = await db
    .select({
      id: schema.members.id,
      fullName: schema.members.fullName,
      approvalStatus: schema.members.approvalStatus,
      isRevoked: schema.members.isRevoked,
      isArchived: schema.members.isArchived,
      orientationStatus: schema.members.orientationStatus,
    })
    .from(schema.members)
    .where(inArray(schema.members.id, memberIds));

  const memberById = new Map(existingRows.map((row) => [row.id, row]));
  const ip = getClientIp(request);

  const results: BulkOrientationMemberResult[] = [];
  const processedMemberIds: number[] = [];

  let updatedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (const memberId of memberIds) {
    const existing = memberById.get(memberId);
    if (!existing) {
      skippedCount += 1;
      results.push({
        memberId,
        fullName: null,
        previousOrientationStatus: null,
        orientationStatus: null,
        outcome: "skipped",
        reason: "Member record not found.",
      });
      continue;
    }

    const eligibility = getBulkOrientationEligibility(existing, targetStatus);
    if (!eligibility.eligible) {
      skippedCount += 1;
      processedMemberIds.push(memberId);
      results.push({
        memberId,
        fullName: existing.fullName,
        previousOrientationStatus: existing.orientationStatus,
        orientationStatus: null,
        outcome: "skipped",
        reason: eligibility.reason || "Member is not eligible for this update.",
      });
      continue;
    }

    const previousStatus =
      existing.orientationStatus === "attended" ? "attended" : "pending";

    try {
      const updated = await db.transaction(async (tx) => {
        const rows = await tx
          .update(schema.members)
          .set({
            orientationStatus: targetStatus,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(schema.members.id, memberId),
              eq(schema.members.approvalStatus, "approved"),
              eq(schema.members.isRevoked, false),
              eq(schema.members.isArchived, false),
              ne(schema.members.orientationStatus, targetStatus),
            ),
          )
          .returning({ id: schema.members.id });

        if (rows.length === 0) {
          return null;
        }

        await tx.insert(schema.membershipRecords).values({
          memberId,
          recordType: "status_update",
          notes: `Orientation status marked '${targetStatus}' (from '${previousStatus}') by ${session.name}. (Bulk update; separate from membership approval.)`,
          issuedByAdminId: session.adminId,
        });

        return rows[0];
      });

      if (!updated) {
        skippedCount += 1;
        processedMemberIds.push(memberId);
        results.push({
          memberId,
          fullName: existing.fullName,
          previousOrientationStatus: previousStatus,
          orientationStatus: null,
          outcome: "skipped",
          reason: "Member status changed concurrently or is already up to date.",
        });
        continue;
      }

      updatedCount += 1;
      processedMemberIds.push(memberId);

      await recordAuditLog({
        actorType: "admin",
        actorId: session.adminId,
        action: "member.orientation_updated",
        entityType: "member",
        entityId: memberId,
        details: {
          previousOrientationStatus: previousStatus,
          orientationStatus: targetStatus,
          bulk: true,
        },
        ipAddress: ip,
      });

      results.push({
        memberId,
        fullName: existing.fullName,
        previousOrientationStatus: previousStatus,
        orientationStatus: targetStatus,
        outcome: "updated",
        reason:
          targetStatus === "attended"
            ? "Marked orientation as attended."
            : "Marked orientation as pending.",
      });
    } catch (err) {
      console.error("Bulk orientation update error for member", memberId, err);
      failedCount += 1;
      results.push({
        memberId,
        fullName: existing.fullName,
        previousOrientationStatus: previousStatus,
        orientationStatus: null,
        outcome: "failed",
        reason: "Failed to update orientation status due to a server error.",
      });
    }
  }

  if (updatedCount > 0) {
    revalidatePath("/admin");
    revalidatePath("/admin/members");
  }

  return NextResponse.json({
    results,
    processedMemberIds,
    summary: {
      totalRequested: memberIds.length,
      updatedCount,
      skippedCount,
      failedCount,
    },
  });
}
