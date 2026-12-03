import { PDFDocument, degrees, rgb } from "pdf-lib";
import { renderIdCardSideToCanvas } from "@/lib/id-card-canvas";
import {
  ID_CARD_MM_HEIGHT,
  ID_CARD_MM_WIDTH,
  type IdCardMemberData,
  type IdTemplateConfig,
} from "@/lib/id-template";

// Exact PDF point conversions (1 inch = 72 pt, 1 inch = 25.4 mm)
export const PT_PER_INCH = 72;
export const PT_PER_MM = PT_PER_INCH / 25.4;

export const PAPER_8X11_WIDTH_IN = 8;
export const PAPER_8X11_HEIGHT_IN = 11;
export const PAPER_8X11_WIDTH_PT = PAPER_8X11_WIDTH_IN * PT_PER_INCH; // 576 pt
export const PAPER_8X11_HEIGHT_PT = PAPER_8X11_HEIGHT_IN * PT_PER_INCH; // 792 pt

export const CR80_WIDTH_PT = ID_CARD_MM_WIDTH * PT_PER_MM; // ~242.646 pt
export const CR80_HEIGHT_PT = ID_CARD_MM_HEIGHT * PT_PER_MM; // ~153.014 pt

export type PdfLayoutPreset = "sheet_fold" | "duplex" | "cropped_single";
export type DuplexFlipMode = "long_edge" | "short_edge";
export type CardSpacingPreset = "compact" | "standard" | "wide";

export interface PrintLayoutOptions {
  preset: PdfLayoutPreset;
  duplexFlip?: DuplexFlipMode;
  spacing?: CardSpacingPreset;
  showCutGuides?: boolean;
  isSamplePreview?: boolean;
  onProgress?: (completed: number, total: number) => void;
}

export interface CardSlotPosition {
  x: number;
  y: number;
  width: number;
  height: number;
  rotateDeg?: 0 | 180;
  memberIndex: number;
  side: "front" | "back";
}

export function getSpacingPoints(spacing: CardSpacingPreset = "standard"): {
  colGap: number;
  foldGap: number;
  pairGap: number;
  duplexRowGap: number;
} {
  switch (spacing) {
    case "compact":
      return { colGap: 10, foldGap: 2, pairGap: 14, duplexRowGap: 18 };
    case "wide":
      return { colGap: 20, foldGap: 6, pairGap: 26, duplexRowGap: 32 };
    default:
      return { colGap: 14, foldGap: 4, pairGap: 20, duplexRowGap: 24 };
  }
}

export function computeSheetFoldSlots(
  memberCountInChunk: number,
  spacing: CardSpacingPreset = "standard"
): CardSlotPosition[] {
  const { colGap, foldGap, pairGap } = getSpacingPoints(spacing);
  const totalGridW = CR80_WIDTH_PT * 2 + colGap;
  const totalGridH = CR80_HEIGHT_PT * 4 + foldGap * 2 + pairGap;

  const startX = (PAPER_8X11_WIDTH_PT - totalGridW) / 2;
  const topY = PAPER_8X11_HEIGHT_PT - (PAPER_8X11_HEIGHT_PT - totalGridH) / 2;

  const colX = [startX, startX + CR80_WIDTH_PT + colGap];
  // PDF y=0 is bottom-left; compute bottom-left y for each of the 4 rows from top down
  const rowY = [
    topY - CR80_HEIGHT_PT, // Row 0: Pair 1 Front
    topY - CR80_HEIGHT_PT * 2 - foldGap, // Row 1: Pair 1 Back
    topY - CR80_HEIGHT_PT * 3 - foldGap - pairGap, // Row 2: Pair 2 Front
    topY - CR80_HEIGHT_PT * 4 - foldGap * 2 - pairGap, // Row 3: Pair 2 Back
  ];

  const slots: CardSlotPosition[] = [];
  for (let i = 0; i < Math.min(4, memberCountInChunk); i++) {
    const col = i % 2;
    const pairRow = Math.floor(i / 2); // 0 or 1
    const frontRowIdx = pairRow * 2;
    const backRowIdx = pairRow * 2 + 1;

    slots.push({
      x: colX[col],
      y: rowY[frontRowIdx],
      width: CR80_WIDTH_PT,
      height: CR80_HEIGHT_PT,
      rotateDeg: 0,
      memberIndex: i,
      side: "front",
    });
    slots.push({
      x: colX[col],
      y: rowY[backRowIdx],
      width: CR80_WIDTH_PT,
      height: CR80_HEIGHT_PT,
      rotateDeg: 0,
      memberIndex: i,
      side: "back",
    });
  }
  return slots;
}

export function computeDuplexSlots(
  memberCountInChunk: number,
  spacing: CardSpacingPreset = "standard",
  flip: DuplexFlipMode = "long_edge"
): { fronts: CardSlotPosition[]; backs: CardSlotPosition[] } {
  const { colGap, duplexRowGap } = getSpacingPoints(spacing);
  const totalGridW = CR80_WIDTH_PT * 2 + colGap;
  const totalGridH = CR80_HEIGHT_PT * 2 + duplexRowGap;

  const startX = (PAPER_8X11_WIDTH_PT - totalGridW) / 2;
  const topY = PAPER_8X11_HEIGHT_PT - (PAPER_8X11_HEIGHT_PT - totalGridH) / 2;

  const colX = [startX, startX + CR80_WIDTH_PT + colGap];
  const rowY = [
    topY - CR80_HEIGHT_PT, // Top row
    topY - CR80_HEIGHT_PT * 2 - duplexRowGap, // Bottom row
  ];

  const fronts: CardSlotPosition[] = [];
  const backs: CardSlotPosition[] = [];

  for (let i = 0; i < Math.min(4, memberCountInChunk); i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);

    fronts.push({
      x: colX[col],
      y: rowY[row],
      width: CR80_WIDTH_PT,
      height: CR80_HEIGHT_PT,
      rotateDeg: 0,
      memberIndex: i,
      side: "front",
    });

    if (flip === "long_edge") {
      // Portrait long-edge flip mirrors columns horizontally
      const backCol = col === 0 ? 1 : 0;
      backs.push({
        x: colX[backCol],
        y: rowY[row],
        width: CR80_WIDTH_PT,
        height: CR80_HEIGHT_PT,
        rotateDeg: 0,
        memberIndex: i,
        side: "back",
      });
    } else {
      // Portrait short-edge flip mirrors rows vertically and rotates 180 deg
      const backRow = row === 0 ? 1 : 0;
      backs.push({
        x: colX[col],
        y: rowY[backRow],
        width: CR80_WIDTH_PT,
        height: CR80_HEIGHT_PT,
        rotateDeg: 180,
        memberIndex: i,
        side: "back",
      });
    }
  }

  return { fronts, backs };
}

export function calculateExpectedPdfPages(
  memberCount: number,
  preset: PdfLayoutPreset
): number {
  if (memberCount <= 0) return 0;
  if (preset === "cropped_single") return memberCount * 2;
  const chunks = Math.ceil(memberCount / 4);
  return preset === "duplex" ? chunks * 2 : chunks;
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Failed to encode ID card image."));
        return;
      }
      blob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)), reject);
    }, "image/png");
  });
}

function drawCutGuidesForSlot(
  page: ReturnType<PDFDocument["addPage"]>,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const tick = 6;
  const offset = 2;
  const color = rgb(0.45, 0.5, 0.42);
  const thickness = 0.5;

  const corners = [
    // Bottom-left
    [x - offset - tick, y, x - offset, y],
    [x, y - offset - tick, x, y - offset],
    // Bottom-right
    [x + w + offset, y, x + w + offset + tick, y],
    [x + w, y - offset - tick, x + w, y - offset],
    // Top-left
    [x - offset - tick, y + h, x - offset, y + h],
    [x, y + h + offset, x, y + h + offset + tick],
    // Top-right
    [x + w + offset, y + h, x + w + offset + tick, y + h],
    [x + w, y + h + offset, x + w, y + h + offset + tick],
  ];

  for (const [x1, y1, x2, y2] of corners) {
    page.drawLine({
      start: { x: x1, y: y1 },
      end: { x: x2, y: y2 },
      thickness,
      color,
    });
  }
}

export async function buildMembershipIdsPdfBytes(
  template: IdTemplateConfig,
  members: IdCardMemberData[],
  options: PrintLayoutOptions
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle("4-H Club Calapan City Federation — Printable Membership IDs");
  pdfDoc.setCreator("4-H Club Membership ID Studio");

  const showGuides = options.showCutGuides ?? true;
  const spacing = options.spacing ?? "standard";
  const flip = options.duplexFlip ?? "long_edge";

  if (options.preset === "cropped_single") {
    for (let i = 0; i < members.length; i++) {
      const m = members[i];
      const [frontCanvas, backCanvas] = await Promise.all([
        renderIdCardSideToCanvas(template.front, m, {
          isSamplePreview: options.isSamplePreview,
        }),
        renderIdCardSideToCanvas(template.back, m, {
          isSamplePreview: options.isSamplePreview,
        }),
      ]);
      const [frontBytes, backBytes] = await Promise.all([
        canvasToPngBytes(frontCanvas),
        canvasToPngBytes(backCanvas),
      ]);
      const [frontImg, backImg] = await Promise.all([
        pdfDoc.embedPng(frontBytes),
        pdfDoc.embedPng(backBytes),
      ]);

      const frontPage = pdfDoc.addPage([CR80_WIDTH_PT, CR80_HEIGHT_PT]);
      frontPage.drawImage(frontImg, {
        x: 0,
        y: 0,
        width: CR80_WIDTH_PT,
        height: CR80_HEIGHT_PT,
      });

      const backPage = pdfDoc.addPage([CR80_WIDTH_PT, CR80_HEIGHT_PT]);
      backPage.drawImage(backImg, {
        x: 0,
        y: 0,
        width: CR80_WIDTH_PT,
        height: CR80_HEIGHT_PT,
      });

      options.onProgress?.(i + 1, members.length);
    }
    return pdfDoc.save();
  }

  // Render in chunks of 4 members per sheet (or 2-page duplex pair)
  let renderedCount = 0;
  for (let start = 0; start < members.length; start += 4) {
    const chunk = members.slice(start, start + 4);
    const renderedPairs = await Promise.all(
      chunk.map(async (m) => {
        const [frontCanvas, backCanvas] = await Promise.all([
          renderIdCardSideToCanvas(template.front, m, {
            isSamplePreview: options.isSamplePreview,
          }),
          renderIdCardSideToCanvas(template.back, m, {
            isSamplePreview: options.isSamplePreview,
          }),
        ]);
        const [frontBytes, backBytes] = await Promise.all([
          canvasToPngBytes(frontCanvas),
          canvasToPngBytes(backCanvas),
        ]);
        const [frontImg, backImg] = await Promise.all([
          pdfDoc.embedPng(frontBytes),
          pdfDoc.embedPng(backBytes),
        ]);
        return { frontImg, backImg };
      })
    );

    if (options.preset === "sheet_fold") {
      const page = pdfDoc.addPage([PAPER_8X11_WIDTH_PT, PAPER_8X11_HEIGHT_PT]);
      const slots = computeSheetFoldSlots(chunk.length, spacing);

      for (const slot of slots) {
        const pair = renderedPairs[slot.memberIndex];
        const img = slot.side === "front" ? pair.frontImg : pair.backImg;
        page.drawImage(img, {
          x: slot.x,
          y: slot.y,
          width: slot.width,
          height: slot.height,
        });
        if (showGuides) {
          drawCutGuidesForSlot(page, slot.x, slot.y, slot.width, slot.height);
        }
      }
    } else {
      // Duplex mode: Page 1 Fronts, Page 2 Matching Backs
      const frontPage = pdfDoc.addPage([PAPER_8X11_WIDTH_PT, PAPER_8X11_HEIGHT_PT]);
      const backPage = pdfDoc.addPage([PAPER_8X11_WIDTH_PT, PAPER_8X11_HEIGHT_PT]);
      const { fronts, backs } = computeDuplexSlots(chunk.length, spacing, flip);

      for (const slot of fronts) {
        const pair = renderedPairs[slot.memberIndex];
        frontPage.drawImage(pair.frontImg, {
          x: slot.x,
          y: slot.y,
          width: slot.width,
          height: slot.height,
        });
        if (showGuides) {
          drawCutGuidesForSlot(frontPage, slot.x, slot.y, slot.width, slot.height);
        }
      }

      for (const slot of backs) {
        const pair = renderedPairs[slot.memberIndex];
        if (slot.rotateDeg === 180) {
          backPage.drawImage(pair.backImg, {
            x: slot.x + slot.width,
            y: slot.y + slot.height,
            width: slot.width,
            height: slot.height,
            rotate: degrees(180),
          });
        } else {
          backPage.drawImage(pair.backImg, {
            x: slot.x,
            y: slot.y,
            width: slot.width,
            height: slot.height,
          });
        }
        if (showGuides) {
          drawCutGuidesForSlot(backPage, slot.x, slot.y, slot.width, slot.height);
        }
      }
    }

    renderedCount += chunk.length;
    options.onProgress?.(renderedCount, members.length);
  }

  return pdfDoc.save();
}

export async function buildDuplexCalibrationPdfBytes(
  spacing: CardSpacingPreset = "standard",
  flip: DuplexFlipMode = "long_edge"
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle("4-H ID Duplex Calibration Test Sheet");

  const frontPage = pdfDoc.addPage([PAPER_8X11_WIDTH_PT, PAPER_8X11_HEIGHT_PT]);
  const backPage = pdfDoc.addPage([PAPER_8X11_WIDTH_PT, PAPER_8X11_HEIGHT_PT]);
  const { fronts, backs } = computeDuplexSlots(4, spacing, flip);

  for (const slot of fronts) {
    frontPage.drawRectangle({
      x: slot.x,
      y: slot.y,
      width: slot.width,
      height: slot.height,
      borderColor: rgb(0.09, 0.18, 0.14),
      borderWidth: 1.5,
    });
    frontPage.drawText(`CALIBRATION SLOT ${slot.memberIndex + 1} - FRONT`, {
      x: slot.x + 16,
      y: slot.y + slot.height / 2,
      size: 11,
      color: rgb(0.09, 0.18, 0.14),
    });
    drawCutGuidesForSlot(frontPage, slot.x, slot.y, slot.width, slot.height);
  }

  for (const slot of backs) {
    backPage.drawRectangle({
      x: slot.x,
      y: slot.y,
      width: slot.width,
      height: slot.height,
      borderColor: rgb(0.51, 0.55, 0.42),
      borderWidth: 1.5,
    });
    const label = `CALIBRATION SLOT ${slot.memberIndex + 1} - BACK (${
      flip === "long_edge" ? "LONG EDGE" : "SHORT EDGE"
    })`;
    if (slot.rotateDeg === 180) {
      backPage.drawText(label, {
        x: slot.x + slot.width - 16,
        y: slot.y + slot.height / 2,
        size: 9,
        color: rgb(0.09, 0.18, 0.14),
        rotate: degrees(180),
      });
    } else {
      backPage.drawText(label, {
        x: slot.x + 16,
        y: slot.y + slot.height / 2,
        size: 9,
        color: rgb(0.09, 0.18, 0.14),
      });
    }
    drawCutGuidesForSlot(backPage, slot.x, slot.y, slot.width, slot.height);
  }

  return pdfDoc.save();
}

export function triggerPdfDownload(bytes: Uint8Array, filename: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
