import test from "node:test";
import assert from "node:assert/strict";
import {
  DELETE_CONFIRMATION_PHRASE,
  MAX_BULK_DELETE_COUNT,
  MemberDeletionValidationError,
  normalizeDeleteMemberIds,
  validateDeleteConfirmation,
} from "../member-deletion";

test("normalizeDeleteMemberIds validates, deduplicates, and enforces batch limits", () => {
  assert.deepEqual(normalizeDeleteMemberIds([12, "15", 12]), [12, 15]);

  assert.throws(
    () => normalizeDeleteMemberIds([]),
    MemberDeletionValidationError
  );
  assert.throws(
    () => normalizeDeleteMemberIds([0]),
    MemberDeletionValidationError
  );
  assert.throws(
    () => normalizeDeleteMemberIds([-3]),
    MemberDeletionValidationError
  );
  assert.throws(
    () => normalizeDeleteMemberIds(["abc"]),
    MemberDeletionValidationError
  );

  const overLimit = Array.from(
    { length: MAX_BULK_DELETE_COUNT + 1 },
    (_, idx) => idx + 1
  );
  assert.throws(
    () => normalizeDeleteMemberIds(overLimit),
    MemberDeletionValidationError
  );
});

test("validateDeleteConfirmation requires exact DELETE phrase", () => {
  assert.doesNotThrow(() =>
    validateDeleteConfirmation(DELETE_CONFIRMATION_PHRASE)
  );
  assert.throws(
    () => validateDeleteConfirmation("delete"),
    MemberDeletionValidationError
  );
  assert.throws(
    () => validateDeleteConfirmation(""),
    MemberDeletionValidationError
  );
  assert.throws(
    () => validateDeleteConfirmation(null),
    MemberDeletionValidationError
  );
});
