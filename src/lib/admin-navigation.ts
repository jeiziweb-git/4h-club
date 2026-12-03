import {
  canManageAdminAccounts,
  canManageIdTemplates,
  canManageResources,
  canManageWebsiteSettings,
} from "@/lib/roles";

export type AdminNavIconKey =
  | "overview"
  | "members"
  | "events"
  | "news"
  | "chapters"
  | "organization"
  | "farms"
  | "resources"
  | "settings"
  | "id_template"
  | "accounts";

export interface AdminNavItemConfig {
  href: string;
  label: string;
  iconKey: AdminNavIconKey;
  match: (pathname: string) => boolean;
  isVisible?: (role: string) => boolean;
}

export const ADMIN_NAV_ITEMS: AdminNavItemConfig[] = [
  {
    href: "/admin",
    label: "Overview",
    iconKey: "overview",
    match: (p) => p === "/admin",
  },
  {
    href: "/admin/members",
    label: "Members & IDs",
    iconKey: "members",
    match: (p) => p === "/admin/members" || p.startsWith("/admin/members/"),
  },
  {
    href: "/admin/events",
    label: "Events",
    iconKey: "events",
    match: (p) => p === "/admin/events" || p.startsWith("/admin/events/"),
  },
  {
    href: "/admin/news",
    label: "News & Articles",
    iconKey: "news",
    match: (p) => p === "/admin/news" || p.startsWith("/admin/news/"),
  },
  {
    href: "/admin/chapters",
    label: "Chapters",
    iconKey: "chapters",
    match: (p) => p === "/admin/chapters" || p.startsWith("/admin/chapters/"),
  },
  {
    href: "/admin/organization",
    label: "Organizational Chart",
    iconKey: "organization",
    match: (p) => p === "/admin/organization" || p.startsWith("/admin/organization/"),
  },
  {
    href: "/admin/farms",
    label: "Farms",
    iconKey: "farms",
    match: (p) => p === "/admin/farms" || p.startsWith("/admin/farms/"),
  },
  {
    href: "/admin/resources",
    label: "Resources",
    iconKey: "resources",
    match: (p) => p === "/admin/resources" || p.startsWith("/admin/resources/"),
    isVisible: (role) => canManageResources(role),
  },
  {
    href: "/admin/settings",
    label: "Website Settings",
    iconKey: "settings",
    match: (p) => p === "/admin/settings" || p.startsWith("/admin/settings/"),
    isVisible: (role) => canManageWebsiteSettings(role),
  },
  {
    href: "/admin/id-template",
    label: "ID Template",
    iconKey: "id_template",
    match: (p) => p === "/admin/id-template" || p.startsWith("/admin/id-template/"),
    isVisible: (role) => canManageIdTemplates(role),
  },
  {
    href: "/admin/accounts",
    label: "Admin Accounts",
    iconKey: "accounts",
    match: (p) => p === "/admin/accounts" || p.startsWith("/admin/accounts/"),
    isVisible: (role) => canManageAdminAccounts(role),
  },
];

export interface AdminMobileRouteMeta {
  title: string;
  parentHref: string | null;
  isOverview: boolean;
}

export function resolveAdminMobileRoute(pathname: string): AdminMobileRouteMeta {
  const clean = pathname.replace(/\/+$/, "") || "/admin";

  if (clean === "/admin") {
    return { title: "4-H Calapan", parentHref: null, isOverview: true };
  }
  if (clean === "/admin/members") {
    return { title: "Members & IDs", parentHref: "/admin", isOverview: false };
  }
  if (clean.startsWith("/admin/members/")) {
    return { title: "Member Details", parentHref: "/admin/members", isOverview: false };
  }
  if (clean === "/admin/chapters") {
    return { title: "Chapters", parentHref: "/admin", isOverview: false };
  }
  if (clean.startsWith("/admin/chapters/")) {
    return { title: "Chapter Workspace", parentHref: "/admin/chapters", isOverview: false };
  }
  if (clean === "/admin/events" || clean.startsWith("/admin/events/")) {
    return { title: "Events", parentHref: "/admin", isOverview: false };
  }
  if (clean === "/admin/news" || clean.startsWith("/admin/news/")) {
    return { title: "News & Articles", parentHref: "/admin", isOverview: false };
  }
  if (clean === "/admin/organization" || clean.startsWith("/admin/organization/")) {
    return { title: "Organizational Chart", parentHref: "/admin", isOverview: false };
  }
  if (clean === "/admin/farms" || clean.startsWith("/admin/farms/")) {
    return { title: "Farms", parentHref: "/admin", isOverview: false };
  }
  if (clean === "/admin/resources" || clean.startsWith("/admin/resources/")) {
    return { title: "Resources", parentHref: "/admin", isOverview: false };
  }
  if (clean === "/admin/settings" || clean.startsWith("/admin/settings/")) {
    return { title: "Website Settings", parentHref: "/admin", isOverview: false };
  }
  if (clean === "/admin/id-template" || clean.startsWith("/admin/id-template/")) {
    return { title: "ID Template", parentHref: "/admin", isOverview: false };
  }
  if (clean === "/admin/accounts" || clean.startsWith("/admin/accounts/")) {
    return { title: "Admin Accounts", parentHref: "/admin", isOverview: false };
  }
  if (clean === "/admin/profile" || clean.startsWith("/admin/profile/")) {
    return { title: "My Profile", parentHref: "/admin", isOverview: false };
  }

  return { title: "Admin Portal", parentHref: "/admin", isOverview: false };
}
