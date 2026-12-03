import assert from "node:assert/strict";
import test from "node:test";
import {
  clampPillLeft,
  computeSnappedPillLeft,
  resolveNearestSnapPosition,
} from "../mobile-menu-position";

test("resolveNearestSnapPosition snaps to left, center, and right across mobile widths", () => {
  for (const width of [320, 375, 390, 440]) {
    assert.equal(resolveNearestSnapPosition(width * 0.2, width), "left");
    assert.equal(resolveNearestSnapPosition(width * 0.5, width), "center");
    assert.equal(resolveNearestSnapPosition(width * 0.8, width), "right");
  }
});

test("clampPillLeft prevents dragging outside viewport bounds", () => {
  assert.equal(clampPillLeft(-40, 375, 110, 16), 16);
  assert.equal(clampPillLeft(500, 375, 110, 16), 375 - 110 - 16);
  assert.equal(clampPillLeft(120, 375, 110, 16), 120);
});

test("computeSnappedPillLeft returns valid left, center, and right positions", () => {
  assert.equal(computeSnappedPillLeft("left", 390, 110, 16), 16);
  assert.equal(computeSnappedPillLeft("center", 390, 110, 16), 140);
  assert.equal(computeSnappedPillLeft("right", 390, 110, 16), 264);
});
