export const ADMIN_ROLES = ["super_admin", "admin", "staff"] as const;

export type AdminRole = (typeof ADMIN_ROLES)[number];

export const ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  staff: "Staff",
};

export function isAdminRole(role: string): role is AdminRole {
  return (ADMIN_ROLES as readonly string[]).includes(role);
}

export function getRoleLabel(role: string): string {
  return isAdminRole(role) ? ROLE_LABELS[role] : role;
}

export function canApproveMembers(role: string): boolean {
  return role === "super_admin" || role === "admin";
}

export function canPublishContent(role: string): boolean {
  return role === "super_admin" || role === "admin";
}

export function canManageOrgChart(role: string): boolean {
  return role === "super_admin" || role === "admin";
}

export function canManageResources(role: string): boolean {
  return role === "super_admin" || role === "admin";
}

export function canManageWebsiteSettings(role: string): boolean {
  return role === "super_admin";
}

export function canManageIdTemplates(role: string): boolean {
  return role === "super_admin";
}

export function canDownloadPrintableIds(role: string): boolean {
  return role === "super_admin" || role === "admin";
}

export function canManageAdminAccounts(role: string): boolean {
  return role === "super_admin";
}

export function canViewAuditLogs(role: string): boolean {
  return role === "super_admin";
}

export function canDeleteMembers(role: string): boolean {
  return role === "super_admin";
}
