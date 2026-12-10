import test from "node:test";
import assert from "node:assert/strict";
import {
  isEventUpcoming,
  sortEventsForTimeframe,
  toManilaDateString,
} from "../event-sorting";

test("toManilaDateString converts UTC timestamps to Asia/Manila calendar dates", () => {
  // 2026-12-10T18:00:00Z is 2026-12-11T02:00:00+08:00 in Asia/Manila
  assert.equal(toManilaDateString("2026-12-10T18:00:00.000Z"), "2026-12-11");
});

test("isEventUpcoming uses endDate for multi-day events in Asia/Manila", () => {
  const now = new Date("2026-12-10T16:30:00.000Z"); // 2026-12-11 in Manila

  // Started Dec 9, ends Dec 12 -> still upcoming/ongoing
  assert.equal(
    isEventUpcoming(
      {
        eventDate: "2026-12-09T00:00:00.000Z",
        endDate: "2026-12-12T00:00:00.000Z",
      },
      now,
    ),
    true,
  );

  // Ended Dec 10 -> past on Dec 11
  assert.equal(
    isEventUpcoming(
      {
        eventDate: "2026-12-08T00:00:00.000Z",
        endDate: "2026-12-10T00:00:00.000Z",
      },
      now,
    ),
    false,
  );
});

test("sortEventsForTimeframe orders all/past descending and upcoming ascending with stable tie-breakers", () => {
  const sample = [
    { id: 1, eventDate: "2022-02-15T00:00:00.000Z" },
    { id: 2, eventDate: "2026-12-20T00:00:00.000Z" },
    { id: 3, eventDate: "2026-12-15T00:00:00.000Z" },
    { id: 4, eventDate: "2026-12-15T00:00:00.000Z" },
  ];

  assert.deepEqual(
    sortEventsForTimeframe(sample, "all").map((e) => e.id),
    [2, 4, 3, 1],
  );
  assert.deepEqual(
    sortEventsForTimeframe(sample, "past").map((e) => e.id),
    [2, 4, 3, 1],
  );
  assert.deepEqual(
    sortEventsForTimeframe(sample, "upcoming").map((e) => e.id),
    [1, 3, 4, 2],
  );
});
