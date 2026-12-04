"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  Building2,
  Calendar,
  CreditCard,
  ExternalLink,
  FileText,
  LayoutDashboard,
  LogOut,
  Network,
  Settings,
  Shield,
  Sprout,
  UserCircle,
  Users,
} from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { AdminInstallPrompt } from "@/components/admin/AdminInstallPrompt";
import { MobileAdminHeader } from "@/components/admin/MobileAdminHeader";
import { MobileAdminMenu } from "@/components/admin/MobileAdminMenu";
import {
  ADMIN_NAV_ITEMS,
  type AdminNavIconKey,
} from "@/lib/admin-navigation";
import { getRoleLabel } from "@/lib/roles";
import { UI } from "@/lib/ui";

export interface AdminShellUser {
  adminId: number;
  email: string;
  name: string;
  role: string;
}

function renderAdminNavIcon(iconKey: AdminNavIconKey): ReactNode {
  switch (iconKey) {
    case "overview":
      return <LayoutDashboard className="h-4 w-4" aria-hidden="true" />;
    case "members":
      return <Users className="h-4 w-4" aria-hidden="true" />;
    case "events":
      return <Calendar className="h-4 w-4" aria-hidden="true" />;
    case "news":
      return <FileText className="h-4 w-4" aria-hidden="true" />;
    case "chapters":
      return <Building2 className="h-4 w-4" aria-hidden="true" />;
    case "organization":
      return <Network className="h-4 w-4" aria-hidden="true" />;
    case "farms":
      return <Sprout className="h-4 w-4" aria-hidden="true" />;
    case "resources":
      return <ExternalLink className="h-4 w-4" aria-hidden="true" />;
    case "settings":
      return <Settings className="h-4 w-4" aria-hidden="true" />;
    case "id_template":
      return <CreditCard className="h-4 w-4" aria-hidden="true" />;
    case "accounts":
      return <Shield className="h-4 w-4" aria-hidden="true" />;
  }
}

export function AdminShell({
  initialAdmin,
  children,
}: {
  initialAdmin: AdminShellUser | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [localAdmin, setLocalAdmin] = useState<AdminShellUser | null>(initialAdmin);
  const admin = initialAdmin ?? localAdmin;
  const [profileOverride, setProfileOverride] = useState<{
    name?: string;
    email?: string;
    avatarUrl?: string | null;
  }>({});
  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [pathname]);

  useEffect(() => {
    if (!admin) return;
    let active = true;
    fetch("/api/admin/profile", { cache: "no-store" })
      .then(async (res) => {
        if (!active) return null;
        if (res.status === 401) {
          setLocalAdmin(null);
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then((data) => {
        if (!active || !data?.profile) return;
        setProfileOverride({
          name: data.profile.name,
          email: data.profile.email,
          avatarUrl: data.profile.avatarUrl,
        });
      })
      .catch(() => {});

    const handleProfileUpdated = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          name?: string;
          email?: string;
          avatarUrl?: string | null;
        }>
      ).detail;
      if (!detail) return;
      setProfileOverride((prev) => ({
        ...prev,
        ...detail,
      }));
    };

    const handleSessionCleared = () => {
      setLocalAdmin(null);
      setProfileOverride({});
    };

    window.addEventListener("admin-profile-updated", handleProfileUpdated);
    window.addEventListener("admin-session-cleared", handleSessionCleared);
    return () => {
      active = false;
      window.removeEventListener("admin-profile-updated", handleProfileUpdated);
      window.removeEventListener("admin-session-cleared", handleSessionCleared);
    };
  }, [admin]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError("");
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || "Sign in failed.");
        return;
      }
      setLocalAdmin(data.admin);
      router.refresh();
    } catch {
      setLoginError("Network error during sign in.");
    } finally {
      setLoginLoading(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/admin/auth", { method: "DELETE" });
    setLocalAdmin(null);
    router.push("/admin");
    router.refresh();
  }

  if (!admin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F4EE] px-4">
        <div className="w-full max-w-md rounded-2xl border border-[#172E23]/15 bg-white p-8 shadow-sm">
          <div className="flex items-center gap-3">
            <BrandMark className="h-9 w-9 rounded-full" />
            <div>
              <h1 className="text-lg font-semibold text-[#172E23]">4-H Calapan Admin</h1>
              <p className="text-xs text-[#828D6C]">4-H Club Calapan City Federation</p>
            </div>
          </div>

          {loginError && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-700/30 bg-red-50 p-3 text-sm text-red-800"
            >
              {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-email" className="block text-sm font-medium text-[#172E23]">
                Email or Gmail Username
              </label>
              <input
                id="admin-email"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                placeholder="Enter email or Gmail username"
                value={loginForm.email}
                onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                className={`mt-1.5 ${UI.input}`}
              />
            </div>
            <div>
              <label
                htmlFor="admin-password"
                className="block text-sm font-medium text-[#172E23]"
              >
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                required
                value={loginForm.password}
                onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                className={`mt-1.5 ${UI.input}`}
              />
            </div>
            <button
              type="submit"
              disabled={loginLoading}
              className={`w-full ${UI.btnPrimary}`}
            >
              {loginLoading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <div className="mt-6 border-t border-[#172E23]/12 pt-4 text-center">
            <Link href="/" className="text-xs text-[#828D6C] hover:text-[#172E23] hover:underline">
              Return to Public Website
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F4EE] lg:flex-row">
      {/* Mobile Social-Inspired Header */}
      <MobileAdminHeader
        pathname={pathname}
        adminName={profileOverride.name ?? admin.name}
        avatarUrl={profileOverride.avatarUrl}
        menuOpen={mobileMenuOpen}
        onMenuToggle={() => setMobileMenuOpen((prev) => !prev)}
      />

      {/* Shared Forest-Green Desktop Admin Sidebar */}
      <aside className="hidden bg-[#172E23] text-[#F5F4EE] lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#172E23]/15">
        <div className="flex items-center justify-between border-b border-[#F5F4EE]/15 px-5 py-4">
          <Link href="/admin" className="flex items-center gap-2.5">
            <BrandMark className="h-8 w-8 rounded-full border border-[#F5F4EE]/25" />
            <div>
              <p className="text-sm font-semibold">4-H Calapan</p>
              <p className="text-[11px] text-[#F5F4EE]/70">{getRoleLabel(admin.role)}</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            className="rounded-full p-2 text-[#F5F4EE]/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav
          aria-label="Admin Portal navigation"
          className="flex flex-col gap-1.5 p-3"
        >
          {ADMIN_NAV_ITEMS.filter((item) => !item.isVisible || item.isVisible(admin.role)).map((item) => {
            const isActive = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex shrink-0 items-center gap-2.5 rounded-full px-4 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-white text-[#172E23] shadow-sm"
                    : "text-[#F5F4EE]/85 hover:bg-white/10"
                }`}
              >
                {renderAdminNavIcon(item.iconKey)}
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[#F5F4EE]/15 p-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-[#F5F4EE]/25 bg-white/10">
              {profileOverride.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profileOverride.avatarUrl}
                  alt={profileOverride.name ?? admin.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-[#DCEB97]">
                  {(profileOverride.name ?? admin.name)
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase() ?? "")
                    .join("") || "AD"}
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-[#F5F4EE]">
                {profileOverride.name ?? admin.name}
              </p>
              <Link
                href="/admin/profile"
                aria-current={pathname === "/admin/profile" ? "page" : undefined}
                className={`mt-0.5 inline-flex items-center gap-1 text-xs transition-colors ${
                  pathname === "/admin/profile"
                    ? "font-semibold text-white underline"
                    : "text-[#DCEB97] hover:underline"
                }`}
              >
                <UserCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>My Profile</span>
              </Link>
            </div>
          </div>
          <Link
            href="/"
            className="mt-3 hidden items-center gap-1 text-xs text-[#F5F4EE]/70 hover:text-[#DCEB97] hover:underline lg:inline-flex"
          >
            View Public Website
          </Link>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 pt-2 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:px-6 lg:p-8">
        {(pathname === "/admin" || pathname === "/admin/profile") && (
          <AdminInstallPrompt />
        )}
        {children}
      </main>

      <MobileAdminMenu
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        pathname={pathname}
        adminName={profileOverride.name ?? admin.name}
        adminRole={admin.role}
        avatarUrl={profileOverride.avatarUrl}
        renderIcon={renderAdminNavIcon}
        onLogout={handleLogout}
      />
    </div>
  );
}
