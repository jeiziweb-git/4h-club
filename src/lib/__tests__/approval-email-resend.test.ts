import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateResendLock,
  RESEND_COOLDOWN_SECONDS,
  resolveNotificationSummaryStatus,
  STALE_SENDING_LOCK_SECONDS,
} from "../approval-email-notification";
import { formatFailureCategoryLabel } from "../email";

test("evaluateResendLock protects active sending requests with 409", () => {
  const now = new Date("2026-12-05T07:00:00.000Z");
  const activeAttempt = new Date(now.getTime() - 15 * 1000);

  const outcome = evaluateResendLock(
    { status: "sending", lastAttemptedAt: activeAttempt },
    now
  );

  assert.deepEqual(outcome, {
    action: "reject",
    statusCode: 409,
    message: "An email request is currently processing.",
  });
});

test("evaluateResendLock detects expired sending lock as unknown outcome and allows confirmed reclaim", () => {
  const now = new Date("2026-12-05T07:05:00.000Z");
  const staleAttempt = new Date(
    now.getTime() - (STALE_SENDING_LOCK_SECONDS + 30) * 1000
  );

  // Without explicit confirmation, warns about unknown previous outcome
  const unconfirmed = evaluateResendLock(
    { status: "sending", lastAttemptedAt: staleAttempt },
    now,
    { confirmUncertainRetry: false }
  );
  assert.deepEqual(unconfirmed, {
    action: "reject",
    statusCode: 409,
    message:
      "Previous email status could not be confirmed. Please check before resending.",
  });

  // With explicit Super Admin confirmation, allows atomic reclaim of stale lock
  const confirmed = evaluateResendLock(
    { status: "sending", lastAttemptedAt: staleAttempt },
    now,
    { confirmUncertainRetry: true }
  );
  assert.deepEqual(confirmed, { action: "allow_stale_reclaim" });
});

test("evaluateResendLock handles unknown status and cooldown enforcement", () => {
  const now = new Date("2026-12-05T07:05:00.000Z");
  const oldAttempt = new Date(
    now.getTime() - (RESEND_COOLDOWN_SECONDS + 10) * 1000
  );
  const recentAttempt = new Date(now.getTime() - 20 * 1000);

  assert.deepEqual(
    evaluateResendLock(
      { status: "unknown", lastAttemptedAt: oldAttempt },
      now,
      { confirmUncertainRetry: false }
    ),
    {
      action: "reject",
      statusCode: 409,
      message:
        "Previous email status could not be confirmed. Please check before resending.",
    }
  );

  assert.deepEqual(
    evaluateResendLock(
      { status: "unknown", lastAttemptedAt: oldAttempt },
      now,
      { confirmUncertainRetry: true }
    ),
    { action: "allow" }
  );

  const cooldown = evaluateResendLock(
    { status: "failed", lastAttemptedAt: recentAttempt },
    now
  );
  assert.equal(cooldown.action, "reject");
  if (cooldown.action === "reject") {
    assert.equal(cooldown.statusCode, 429);
  }

  assert.deepEqual(
    evaluateResendLock(
      { status: "failed", lastAttemptedAt: oldAttempt },
      now
    ),
    { action: "allow" }
  );

  assert.deepEqual(
    evaluateResendLock(
      { status: "accepted", lastAttemptedAt: oldAttempt },
      now
    ),
    { action: "allow" }
  );
});

test("resolveNotificationSummaryStatus distinguishes active sending vs stale unknown and legacy sent", () => {
  const now = new Date("2026-12-05T07:05:00.000Z");
  const fresh = new Date(now.getTime() - 10 * 1000);
  const stale = new Date(
    now.getTime() - (STALE_SENDING_LOCK_SECONDS + 5) * 1000
  );

  assert.equal(resolveNotificationSummaryStatus("sending", fresh, now), "sending");
  assert.equal(resolveNotificationSummaryStatus("sending", stale, now), "unknown");
  assert.equal(resolveNotificationSummaryStatus("sent", stale, now), "accepted");
  assert.equal(resolveNotificationSummaryStatus("accepted", stale, now), "accepted");
  assert.equal(resolveNotificationSummaryStatus("failed", stale, now), "failed");
  assert.ok(
    formatFailureCategoryLabel("unknown_outcome").includes(
      "Previous email status could not be confirmed"
    )
  );
});
