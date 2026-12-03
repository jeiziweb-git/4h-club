import assert from "node:assert/strict";
import test from "node:test";
import { ADMIN_NAV_ITEMS, resolveAdminMobileRoute } from "../admin-navigation";

test("resolveAdminMobileRoute maps overview, main pages, and nested pages accurately", () => {
  assert.deepEqual(resolveAdminMobileRoute("/admin"), {
    title: "4-H Calapan",
    parentHref: null,
    isOverview: true,
  });

  assert.deepEqual(resolveAdminMobileRoute("/admin/members"), {
    title: "Members & IDs",
    parentHref: "/admin",
    isOverview: false,
  });

  assert.deepEqual(resolveAdminMobileRoute("/admin/members/15"), {
    title: "Member Details",
    parentHref: "/admin/members",
    isOverview: false,
  });

  assert.deepEqual(resolveAdminMobileRoute("/admin/chapters/3"), {
    title: "Chapter Workspace",
    parentHref: "/admin/chapters",
    isOverview: false,
  });

  assert.deepEqual(resolveAdminMobileRoute("/admin/profile"), {
    title: "My Profile",
    parentHref: "/admin",
    isOverview: false,
  });
});

test("ADMIN_NAV_ITEMS respects existing role permissions", () => {
  const superAdminItems = ADMIN_NAV_ITEMS.filter(
    (item) => !item.isVisible || item.isVisible("super_admin")
  ).map((i) => i.href);
  assert.ok(superAdminItems.includes("/admin/accounts"));
  assert.ok(superAdminItems.includes("/admin/id-template"));
  assert.ok(superAdminItems.includes("/admin/settings"));

  const staffItems = ADMIN_NAV_ITEMS.filter(
    (item) => !item.isVisible || item.isVisible("staff")
  ).map((i) => i.href);
  assert.equal(staffItems.includes("/admin/accounts"), false);
  assert.equal(staffItems.includes("/admin/id-template"), false);
  assert.equal(staffItems.includes("/admin/settings"), false);
  assert.ok(staffItems.includes("/admin/members"));
});
