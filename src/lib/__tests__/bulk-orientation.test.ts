import test from "node:test";
import assert from "node:assert/strict";
import {
  BulkOrientationValidationError,
  MAX_BULK_ORIENTATION_COUNT,
  getBulkOrientationEligibility,
  normalizeBulkOrientationRequest,
} from "../member-orientation-bulk";

test("normalizeBulkOrientationRequest validates status, deduplicates IDs, and caps batch size", () => {
  assert.deepEqual(normalizeBulkOrientationRequest([1, "2", 1, 3], "attended"), {
    memberIds: [1, 2, 3],
    targetStatus: "attended",
  });

  assert.deepEqual(normalizeBulkOrientationRequest([5], "pending"), {
    memberIds: [5],
    targetStatus: "pending",
  });

  assert.throws(
    () => normalizeBulkOrientationRequest([1], "invalid"),
    BulkOrientationValidationError,
  );
  assert.throws(
    () => normalizeBulkOrientationRequest([], "attended"),
    BulkOrientationValidationError,
  );
  assert.throws(
    () => normalizeBulkOrientationRequest([0, 1], "attended"),
    BulkOrientationValidationError,
  );

  const oversized = Array.from(
    { length: MAX_BULK_ORIENTATION_COUNT + 1 },
    (_, i) => i + 1,
  );
  assert.throws(
    () => normalizeBulkOrientationRequest(oversized, "attended"),
    BulkOrientationValidationError,
  );
});

test("getBulkOrientationEligibility enforces approved, active, and opposite-status rules", () => {
  const approvedPending = {
    id: 1,
    fullName: "Ana Santos",
    approvalStatus: "approved",
    isRevoked: false,
    isArchived: false,
    orientationStatus: "pending",
  };
  const approvedAttended = {
    id: 2,
    fullName: "Ben Cruz",
    approvalStatus: "approved",
    isRevoked: false,
    isArchived: false,
    orientationStatus: "attended",
  };

  assert.equal(getBulkOrientationEligibility(approvedPending, "attended").eligible, true);
  assert.equal(getBulkOrientationEligibility(approvedPending, "pending").eligible, false);

  assert.equal(getBulkOrientationEligibility(approvedAttended, "pending").eligible, true);
  assert.equal(getBulkOrientationEligibility(approvedAttended, "attended").eligible, false);

  assert.equal(
    getBulkOrientationEligibility(
      { ...approvedPending, approvalStatus: "pending" },
      "attended",
    ).eligible,
    false,
  );
  assert.equal(
    getBulkOrientationEligibility(
      { ...approvedPending, approvalStatus: "rejected" },
      "attended",
    ).eligible,
    false,
  );
  assert.equal(
    getBulkOrientationEligibility(
      { ...approvedPending, isRevoked: true },
      "attended",
    ).eligible,
    false,
  );
  assert.equal(
    getBulkOrientationEligibility(
      { ...approvedAttended, isArchived: true },
      "pending",
    ).eligible,
    false,
  );
});
