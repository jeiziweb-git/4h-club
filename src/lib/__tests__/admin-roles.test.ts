import test from "node:test";
import assert from "node:assert/strict";
import {
  ADMIN_ROLES,
  canApproveMembers,
  canManageAdminAccounts,
  canManageOrgChart,
  canManageResources,
  canManageWebsiteSettings,
  canPublishContent,
  canViewAuditLogs,
  canDeleteMembers,
  getRoleLabel,
  isAdminRole,
} from "../roles";

test("only super_admin, admin, and staff are supported admin roles", () => {
  assert.deepEqual(ADMIN_ROLES, ["super_admin", "admin", "staff"]);
  assert.equal(isAdminRole("super_admin"), true);
  assert.equal(isAdminRole("admin"), true);
  assert.equal(isAdminRole("staff"), true);
  assert.equal(isAdminRole("editor"), false);
  assert.equal(isAdminRole("chapter_lead"), false);
  assert.equal(getRoleLabel("super_admin"), "Super Admin");
  assert.equal(getRoleLabel("admin"), "Admin");
  assert.equal(getRoleLabel("staff"), "Staff");
});

test("role permission matrix enforces least privilege", () => {
  // super_admin: full access
  assert.equal(canApproveMembers("super_admin"), true);
  assert.equal(canPublishContent("super_admin"), true);
  assert.equal(canManageOrgChart("super_admin"), true);
  assert.equal(canManageResources("super_admin"), true);
  assert.equal(canManageWebsiteSettings("super_admin"), true);
  assert.equal(canManageAdminAccounts("super_admin"), true);
  assert.equal(canViewAuditLogs("super_admin"), true);
  assert.equal(canDeleteMembers("super_admin"), true);

  // admin: operational access only
  assert.equal(canApproveMembers("admin"), true);
  assert.equal(canPublishContent("admin"), true);
  assert.equal(canManageOrgChart("admin"), true);
  assert.equal(canManageResources("admin"), true);
  assert.equal(canManageWebsiteSettings("admin"), false);
  assert.equal(canManageAdminAccounts("admin"), false);
  assert.equal(canViewAuditLogs("admin"), false);
  assert.equal(canDeleteMembers("admin"), false);

  // staff: limited draft/assist access only
  assert.equal(canApproveMembers("staff"), false);
  assert.equal(canPublishContent("staff"), false);
  assert.equal(canManageOrgChart("staff"), false);
  assert.equal(canManageResources("staff"), false);
  assert.equal(canManageWebsiteSettings("staff"), false);
  assert.equal(canManageAdminAccounts("staff"), false);
  assert.equal(canViewAuditLogs("staff"), false);
  assert.equal(canDeleteMembers("staff"), false);
});
