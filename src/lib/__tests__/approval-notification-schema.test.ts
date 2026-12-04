import assert from "node:assert/strict";
import test from "node:test";
import { getTableColumns } from "drizzle-orm";
import { schema } from "../../db";
import { memberEmailNotifications } from "../../db/schema";

test("memberEmailNotifications is defined on both @/db schema barrel and @/db/schema", () => {
  assert.ok(memberEmailNotifications);
  assert.ok(schema.memberEmailNotifications);
  assert.equal(schema.memberEmailNotifications, memberEmailNotifications);

  const columns = getTableColumns(memberEmailNotifications);
  assert.deepEqual(Object.keys(columns), [
    "id",
    "memberId",
    "notificationType",
    "status",
    "providerMessageId",
    "attemptCount",
    "failureCategory",
    "lastAttemptedAt",
    "sentAt",
    "createdAt",
    "updatedAt",
  ]);
});
