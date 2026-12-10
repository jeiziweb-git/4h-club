export const MAX_BULK_APPROVE_COUNT = 50;

export class BulkApproveValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BulkApproveValidationError";
  }
}

export function normalizeBulkApproveMemberIds(rawIds: unknown): number[] {
  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    throw new BulkApproveValidationError(
      "At least one valid member ID is required."
    );
  }

  const uniqueIds: number[] = [];
  const seen = new Set<number>();

  for (const raw of rawIds) {
    const id = typeof raw === "number" ? raw : Number(raw);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BulkApproveValidationError(
        "All member IDs must be positive integers."
      );
    }
    if (!seen.has(id)) {
      seen.add(id);
      uniqueIds.push(id);
    }
  }

  if (uniqueIds.length > MAX_BULK_APPROVE_COUNT) {
    throw new BulkApproveValidationError(
      `Cannot bulk-approve more than ${MAX_BULK_APPROVE_COUNT} members in a single request.`
    );
  }

  return uniqueIds;
}

export interface BulkApprovalCandidate {
  id: number;
  fullName: string;
  approvalStatus: string;
  isRevoked: boolean;
  isArchived: boolean;
  pendingFlag?: unknown | null;
}

export function getBulkApprovalEligibility(member: BulkApprovalCandidate): {
  eligible: boolean;
  reason: string | null;
} {
  if (member.isRevoked) {
    return { eligible: false, reason: "Revoked member" };
  }
  if (member.isArchived) {
    return { eligible: false, reason: "Archived member" };
  }
  if (member.pendingFlag) {
    return { eligible: false, reason: "Flagged for duplicate review" };
  }
  if (member.approvalStatus === "approved") {
    return { eligible: false, reason: "Already approved" };
  }
  if (member.approvalStatus === "declined") {
    return { eligible: false, reason: "Rejected application" };
  }
  if (member.approvalStatus !== "pending") {
    return { eligible: false, reason: "Not pending approval" };
  }
  return { eligible: true, reason: null };
}
