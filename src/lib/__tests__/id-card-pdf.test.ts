import test from "node:test";
import assert from "node:assert/strict";
import { canDownloadPrintableIds } from "../roles";
import {
  CR80_HEIGHT_PT,
  CR80_WIDTH_PT,
  PAPER_8X11_HEIGHT_PT,
  PAPER_8X11_WIDTH_PT,
  buildDuplexCalibrationPdfBytes,
  calculateExpectedPdfPages,
  computeDuplexSlots,
  computeSheetFoldSlots,
} from "../id-card-pdf";
import { PDFDocument } from "pdf-lib";

test("canDownloadPrintableIds allows super_admin and admin, denies staff", () => {
  assert.equal(canDownloadPrintableIds("super_admin"), true);
  assert.equal(canDownloadPrintableIds("admin"), true);
  assert.equal(canDownloadPrintableIds("staff"), false);
});

test("physical paper and CR80 card dimensions match exact 8x11 in and 85.60x53.98 mm", () => {
  assert.equal(PAPER_8X11_WIDTH_PT, 576);
  assert.equal(PAPER_8X11_HEIGHT_PT, 792);
  assert.ok(Math.abs(CR80_WIDTH_PT - 242.64567) < 0.01);
  assert.ok(Math.abs(CR80_HEIGHT_PT - 153.01417) < 0.01);
});

test("calculateExpectedPdfPages computes exact page counts for 1-4, 5-8, 9-12 members", () => {
  assert.equal(calculateExpectedPdfPages(1, "sheet_fold"), 1);
  assert.equal(calculateExpectedPdfPages(4, "sheet_fold"), 1);
  assert.equal(calculateExpectedPdfPages(5, "sheet_fold"), 2);
  assert.equal(calculateExpectedPdfPages(8, "sheet_fold"), 2);
  assert.equal(calculateExpectedPdfPages(9, "sheet_fold"), 3);
  assert.equal(calculateExpectedPdfPages(12, "sheet_fold"), 3);

  assert.equal(calculateExpectedPdfPages(4, "duplex"), 2);
  assert.equal(calculateExpectedPdfPages(5, "duplex"), 4);
  assert.equal(calculateExpectedPdfPages(1, "cropped_single"), 2);
});

test("computeSheetFoldSlots pairs each member's front directly above its back within 8x11 bounds", () => {
  const slots = computeSheetFoldSlots(4, "standard");
  assert.equal(slots.length, 8);

  for (let m = 0; m < 4; m++) {
    const front = slots.find((s) => s.memberIndex === m && s.side === "front")!;
    const back = slots.find((s) => s.memberIndex === m && s.side === "back")!;
    assert.ok(front && back);
    // Same column X, front is above back in PDF bottom-up coordinates
    assert.equal(front.x, back.x);
    assert.ok(front.y > back.y);
    assert.ok(front.x >= 0 && front.x + front.width <= PAPER_8X11_WIDTH_PT);
    assert.ok(back.y >= 0 && front.y + front.height <= PAPER_8X11_HEIGHT_PT);
  }
});

test("computeDuplexSlots mirrors backs correctly for long-edge and short-edge flip", () => {
  const longEdge = computeDuplexSlots(4, "standard", "long_edge");
  // Member 0 front is left column -> back is right column
  assert.ok(longEdge.fronts[0].x < longEdge.backs[0].x);
  assert.equal(longEdge.fronts[0].y, longEdge.backs[0].y);
  assert.equal(longEdge.backs[0].rotateDeg, 0);

  const shortEdge = computeDuplexSlots(4, "standard", "short_edge");
  // Member 0 front is top row -> back is bottom row, rotated 180 deg
  assert.equal(shortEdge.fronts[0].x, shortEdge.backs[0].x);
  assert.ok(shortEdge.fronts[0].y > shortEdge.backs[0].y);
  assert.equal(shortEdge.backs[0].rotateDeg, 180);
});

test("buildDuplexCalibrationPdfBytes produces a valid 2-page 8x11 PDF", async () => {
  const bytes = await buildDuplexCalibrationPdfBytes("standard", "long_edge");
  const loaded = await PDFDocument.load(bytes);
  assert.equal(loaded.getPageCount(), 2);
  const p1 = loaded.getPage(0).getSize();
  assert.equal(p1.width, 576);
  assert.equal(p1.height, 792);
});
