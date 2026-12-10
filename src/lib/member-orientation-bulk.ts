export const MAX_BULK_ORIENTATION_COUNT = 50;

export type BulkOrientationTargetStatus = "attended" | "pending";

export class BulkOrientationValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BulkOrientationValidationError";
  }
}

export function normalizeBulkOrientationRequest(
  rawIds: unknown,
  rawStatus: unknown,
): { memberIds: number[]; targetStatus: BulkOrientationTargetStatus } {
  if (rawStatus !== "attended" && rawStatus !== "pending") {
    throw new BulkOrientationValidationError(
      'Orientation status must be "attended" or "pending".',
    );
  }

  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    throw new BulkOrientationValidationError(
      "At least one valid member ID is required.",
    );
  }

  const uniqueIds: number[] = [];
  const seen = new Set<number>();

  for (const raw of rawIds) {
    const id = typeof raw === "number" ? raw : Number(raw);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BulkOrientationValidationError(
        "All member IDs must be positive integers.",
      );
    }
    if (!seen.has(id)) {
      seen.add(id);
      uniqueIds.push(id);
    }
  }

  if (uniqueIds.length > MAX_BULK_ORIENTATION_COUNT) {
    throw new BulkOrientationValidationError(
      `Cannot update orientation for more than ${MAX_BULK_ORIENTATION_COUNT} members in a single request.`,
    );
  }

  return { memberIds: uniqueIds, targetStatus: rawStatus };
}

export interface BulkOrientationCandidate {
  id: number;
  fullName: string;
  approvalStatus: string;
  isRevoked: boolean;
  isArchived: boolean;
  orientationStatus?: string | null;
}

export function getBulkOrientationEligibility(
  member: BulkOrientationCandidate,
  targetStatus: BulkOrientationTargetStatus,
): { eligible: boolean; reason: string | null } {
  if (member.isRevoked) {
    return { eligible: false, reason: "Revoked member" };
  }
  if (member.isArchived) {
    return { eligible: false, reason: "Archived member" };
  }
  if (member.approvalStatus !== "approved") {
    return {
      eligible: false,
      reason: `Only approved active members can be updated (status: ${member.approvalStatus}).`,
    };
  }

  const currentStatus =
    member.orientationStatus === "attended" ? "attended" : "pending";

  if (targetStatus === "attended" && currentStatus === "attended") {
    return { eligible: false, reason: "Already marked Attended" };
  }
  if (targetStatus === "pending" && currentStatus === "pending") {
    return { eligible: false, reason: "Already marked Pending" };
  }

  return { eligible: true, reason: null };
}
