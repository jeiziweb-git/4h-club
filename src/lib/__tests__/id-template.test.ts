import test from "node:test";
import assert from "node:assert/strict";
import { canManageIdTemplates } from "../roles";
import {
  ID_CARD_HEIGHT,
  ID_CARD_WIDTH,
  SAMPLE_ID_MEMBER,
  clampElementToCard,
  computeIdPhotoCropSpec,
  createDefaultIdTemplateConfig,
  idTemplateBackgroundUrl,
  idTemplateSavePayloadSchema,
  isValidIdTemplateBackgroundKey,
  resolveElementText,
  resolvePhotoSlotAspectRatio,
} from "../id-template";
import {
  formatIdCardDate,
  formatMemberAddress,
  resolveMemberIdNameParts,
} from "../member-id-fields";

test("canManageIdTemplates restricts access to super_admin only", () => {
  assert.equal(canManageIdTemplates("super_admin"), true);
  assert.equal(canManageIdTemplates("admin"), false);
  assert.equal(canManageIdTemplates("staff"), false);
});

test("createDefaultIdTemplateConfig produces valid CR80 front and back layouts", () => {
  const config = createDefaultIdTemplateConfig();
  assert.equal(config.front.elements.length, 11);
  assert.equal(config.back.elements.length, 3);

  const parsed = idTemplateSavePayloadSchema.safeParse({
    action: "apply",
    name: "Official 4-H Membership ID",
    config,
  });
  assert.equal(parsed.success, true);
});

test("clampElementToCard constrains element position and size within card bounds", () => {
  const clamped = clampElementToCard({
    id: "test-el",
    type: "last_name",
    label: "Last Name",
    x: -50,
    y: 900,
    width: 300,
    height: 80,
    visible: true,
  });

  assert.equal(clamped.x, 0);
  assert.equal(clamped.y, ID_CARD_HEIGHT - 80);
  assert.ok(clamped.x + clamped.width <= ID_CARD_WIDTH);
});

test("resolveElementText substitutes all official front and back sample member fields", () => {
  const config = createDefaultIdTemplateConfig();
  const byType = (type: string) =>
    [...config.front.elements, ...config.back.elements].find((e) => e.type === type)!;

  assert.equal(resolveElementText(byType("last_name"), SAMPLE_ID_MEMBER), "Dela Cruz");
  assert.equal(resolveElementText(byType("first_name"), SAMPLE_ID_MEMBER), "Juan");
  assert.equal(resolveElementText(byType("middle_name"), SAMPLE_ID_MEMBER), "Santos");
  assert.equal(resolveElementText(byType("birthdate"), SAMPLE_ID_MEMBER), "May 14, 2004");
  assert.equal(resolveElementText(byType("sex_assigned_at_birth"), SAMPLE_ID_MEMBER), "Male");
  assert.equal(resolveElementText(byType("contact_number"), SAMPLE_ID_MEMBER), "0917 555 0148");
  assert.equal(resolveElementText(byType("chapter_name"), SAMPLE_ID_MEMBER), "4-H Club Balite");
  assert.equal(resolveElementText(byType("date_issued"), SAMPLE_ID_MEMBER), "Nov 28, 2026");
  assert.equal(resolveElementText(byType("membership_id"), SAMPLE_ID_MEMBER), "4H-20261128001");
  assert.equal(resolveElementText(byType("emergency_contact_name"), SAMPLE_ID_MEMBER), "Maria Dela Cruz");
  assert.equal(resolveElementText(byType("emergency_contact_number"), SAMPLE_ID_MEMBER), "0918 555 0192");
});

test("resolveMemberIdNameParts, formatIdCardDate, and formatMemberAddress handle structured and legacy records", () => {
  assert.deepEqual(
    resolveMemberIdNameParts({
      fullName: "Juan Santos Reyes",
      firstName: "Juan",
      middleName: "Santos",
      lastName: "Reyes",
    }),
    {
      firstName: "Juan",
      middleName: "Santos",
      lastName: "Reyes",
    }
  );
  // Legacy record without structured name columns: preserve fullName without guessing splits
  assert.deepEqual(
    resolveMemberIdNameParts({
      fullName: "Maria Clara De La Cruz",
      firstName: null,
      middleName: null,
      lastName: null,
    }),
    {
      firstName: "Maria Clara De La Cruz",
      middleName: "",
      lastName: "",
    }
  );
  assert.equal(formatIdCardDate("2004-05-14"), "May 14, 2004");
  assert.equal(formatIdCardDate("2026-11-28T17:30:00.000Z"), "Nov 29, 2026");
  assert.equal(
    formatMemberAddress({
      barangay: "Balite",
      municipality: "Calapan City",
      province: "Oriental Mindoro",
    }),
    "Balite, Calapan City, Oriental Mindoro"
  );
});

test("background key validation rejects traversal and accepts valid supabase keys", () => {
  const validKey = "id-templates/front/123e4567-e89b-12d3-a456-426614174000.png";
  assert.equal(isValidIdTemplateBackgroundKey(validKey), true);
  assert.equal(
    idTemplateBackgroundUrl(validKey),
    `/api/id-template/background?key=${encodeURIComponent(validKey)}`
  );
  assert.equal(isValidIdTemplateBackgroundKey("../secret.png"), false);
  assert.equal(isValidIdTemplateBackgroundKey("id-templates/front/bad.svg"), false);
  assert.equal(idTemplateBackgroundUrl("../secret.png"), null);
});

test("resolvePhotoSlotAspectRatio and computeIdPhotoCropSpec sync with template photo dimensions and fallback to 1:1", () => {
  const config = createDefaultIdTemplateConfig();
  const photoEl = config.front.elements.find((e) => e.type === "member_photo")!;
  photoEl.width = 247;
  photoEl.height = 241;

  const ratio247 = resolvePhotoSlotAspectRatio(config);
  assert.ok(Math.abs(ratio247 - 247 / 241) < 1e-9);

  const spec247 = computeIdPhotoCropSpec(ratio247);
  assert.equal(spec247.cropBoxWidth, 240);
  assert.equal(spec247.cropBoxHeight, 234);
  assert.equal(spec247.exportWidth, 720);
  assert.equal(spec247.exportHeight, 703);

  // Changing template dimensions updates the cropper spec dynamically
  photoEl.width = 150;
  photoEl.height = 200;
  const specPortrait = computeIdPhotoCropSpec(resolvePhotoSlotAspectRatio(config));
  assert.equal(specPortrait.aspectRatio, 0.75);
  assert.equal(specPortrait.cropBoxWidth, 180);
  assert.equal(specPortrait.cropBoxHeight, 240);
  assert.equal(specPortrait.exportWidth, 540);
  assert.equal(specPortrait.exportHeight, 720);

  // Missing active template or missing photo element falls back to 1:1
  assert.equal(resolvePhotoSlotAspectRatio(null), 1);
  config.front.elements = config.front.elements.filter((e) => e.type !== "member_photo");
  assert.equal(resolvePhotoSlotAspectRatio(config), 1);
  const specFallback = computeIdPhotoCropSpec(resolvePhotoSlotAspectRatio(null));
  assert.equal(specFallback.cropBoxWidth, 240);
  assert.equal(specFallback.cropBoxHeight, 240);
  assert.equal(specFallback.exportWidth, 720);
  assert.equal(specFallback.exportHeight, 720);
});
