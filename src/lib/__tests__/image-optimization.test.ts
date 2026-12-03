import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { optimizeImageBuffer } from "../image-optimization";

test("optimizeImageBuffer resizes large member_photo to <= 600x800, converts to WebP, reduces size, and strips EXIF", async () => {
  // Create a 1200x1600 PNG with EXIF metadata
  const rawPng = await sharp({
    create: {
      width: 1200,
      height: 1600,
      channels: 3,
      background: { r: 23, g: 46, b: 35 },
    },
  })
    .withMetadata({ exif: { IFD0: { Make: "TestCamera", Software: "GPS-Tag-Test" } } })
    .png()
    .toBuffer();

  const result = await optimizeImageBuffer(rawPng, "member_photo");
  assert.equal(result.mime, "image/webp");
  assert.equal(result.ext, "webp");
  assert.ok(result.width <= 600);
  assert.ok(result.height <= 800);
  assert.ok(result.optimizedSize < result.originalSize);

  const outMeta = await sharp(result.buffer).metadata();
  assert.equal(outMeta.format, "webp");
  assert.equal(outMeta.exif, undefined);
});

test("optimizeImageBuffer does not upscale small member photos", async () => {
  const smallJpg = await sharp({
    create: {
      width: 240,
      height: 320,
      channels: 3,
      background: { r: 130, g: 141, b: 108 },
    },
  })
    .jpeg()
    .toBuffer();

  const result = await optimizeImageBuffer(smallJpg, "member_photo");
  assert.equal(result.width, 240);
  assert.equal(result.height, 320);
  assert.equal(result.mime, "image/webp");
});

test("optimizeImageBuffer preserves high print resolution for id_template_background", async () => {
  const bgPng = await sharp({
    create: {
      width: 2568,
      height: 1620,
      channels: 3,
      background: { r: 245, g: 244, b: 238 },
    },
  })
    .png()
    .toBuffer();

  const result = await optimizeImageBuffer(bgPng, "id_template_background");
  assert.equal(result.width, 2568);
  assert.equal(result.height, 1620);
  assert.equal(result.mime, "image/webp");
});

test("optimizeImageBuffer rejects unsupported or corrupt files", async () => {
  await assert.rejects(
    () => optimizeImageBuffer(Buffer.from("not-an-image"), "member_photo"),
    /UNSUPPORTED_TYPE/
  );
  // Fake PNG header with corrupt body
  const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00]);
  await assert.rejects(
    () => optimizeImageBuffer(fakePng, "member_photo"),
    /CORRUPT_IMAGE/
  );
});
