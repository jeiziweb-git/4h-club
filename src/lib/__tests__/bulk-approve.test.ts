import assert from "node:assert/strict";
import test from "node:test";
import {
  BulkApproveValidationError,
  getBulkApprovalEligibility,
  MAX_BULK_APPROVE_COUNT,
  normalizeBulkApproveMemberIds,
} from "../member-approval-bulk";

test("normalizeBulkApproveMemberIds validates, deduplicates, and caps batch size", () => {
  assert.deepEqual(normalizeBulkApproveMemberIds([10, "12", 10]), [10, 12]);

  assert.throws(
    () => normalizeBulkApproveMemberIds([]),
    BulkApproveValidationError
  );
  assert.throws(
    () => normalizeBulkApproveMemberIds([0]),
    BulkApproveValidationError
  );
  assert.throws(
    () => normalizeBulkApproveMemberIds([-2]),
    BulkApproveValidationError
  );
  assert.throws(
    () => normalizeBulkApproveMemberIds(["invalid"]),
    BulkApproveValidationError
  );

  const overLimit = Array.from(
    { length: MAX_BULK_APPROVE_COUNT + 1 },
    (_, i) => i + 1
  );
  assert.throws(
    () => normalizeBulkApproveMemberIds(overLimit),
    BulkApproveValidationError
  );
});

test("getBulkApprovalEligibility allows only active, unflagged pending members", () => {
  assert.deepEqual(
    getBulkApprovalEligibility({
      id: 1,
      fullName: "Pending Member",
      approvalStatus: "pending",
      isRevoked: false,
      isArchived: false,
      pendingFlag: null,
    }),
    { eligible: true, reason: null }
  );

  assert.equal(
    getBulkApprovalEligibility({
      id: 2,
      fullName: "Approved Member",
      approvalStatus: "approved",
      isRevoked: false,
      isArchived: false,
    }).eligible,
    false
  );

  assert.equal(
    getBulkApprovalEligibility({
      id: 3,
      fullName: "Declined Member",
      approvalStatus: "declined",
      isRevoked: false,
      isArchived: false,
    }).eligible,
    false
  );

  assert.equal(
    getBulkApprovalEligibility({
      id: 4,
      fullName: "Revoked Member",
      approvalStatus: "pending",
      isRevoked: true,
      isArchived: true,
    }).eligible,
    false
  );

  assert.equal(
    getBulkApprovalEligibility({
      id: 5,
      fullName: "Archived Member",
      approvalStatus: "pending",
      isRevoked: false,
      isArchived: true,
    }).eligible,
    false
  );

  assert.equal(
    getBulkApprovalEligibility({
      id: 6,
      fullName: "Flagged Member",
      approvalStatus: "pending",
      isRevoked: false,
      isArchived: false,
      pendingFlag: { id: 99 },
    }).eligible,
    false
  );
});
