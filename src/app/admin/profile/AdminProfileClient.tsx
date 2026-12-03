"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
  UserCheck,
} from "lucide-react";
import { getRoleLabel } from "@/lib/roles";
import { UI } from "@/lib/ui";

interface AdminProfile {
  id: number;
  email: string;
  name: string;
  role: string;
  isActive: boolean;
  hasAvatar: boolean;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AD";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function notifyShellProfileUpdated(detail: {
  name?: string;
  email?: string;
  avatarUrl?: string | null;
}) {
  window.dispatchEvent(new CustomEvent("admin-profile-updated", { detail }));
}

export function AdminProfileClient() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Personal info form
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [emailConfirmPassword, setEmailConfirmPassword] = useState("");
  const [infoSaving, setInfoSaving] = useState(false);
  const [infoError, setInfoError] = useState("");
  const [infoSuccess, setInfoSuccess] = useState("");

  // Avatar upload
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const [avatarSuccess, setAvatarSuccess] = useState("");

  // Password change
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError("");
      try {
        const res = await fetch("/api/admin/profile", { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) {
          if (res.status === 401) {
            router.refresh();
            return;
          }
          setLoadError(data.error || "Failed to load profile.");
          return;
        }
        if (!active) return;
        setProfile(data.profile);
        setName(data.profile.name);
        setEmail(data.profile.email);
      } catch {
        if (active) setLoadError("Network error while loading your profile.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [router]);

  const emailChanged =
    profile !== null && email.trim().toLowerCase() !== profile.email.toLowerCase();

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setAvatarError("");
    setAvatarSuccess("");
    setAvatarBusy(true);

    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/admin/profile/avatar", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setAvatarError(data.error || "Failed to upload profile photo.");
        return;
      }
      setProfile((prev) =>
        prev
          ? { ...prev, hasAvatar: true, avatarUrl: data.avatarUrl }
          : prev
      );
      setAvatarSuccess("Profile photo updated.");
      notifyShellProfileUpdated({ avatarUrl: data.avatarUrl });
    } catch {
      setAvatarError("Network error while uploading photo.");
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleRemoveAvatar() {
    setAvatarError("");
    setAvatarSuccess("");
    setAvatarBusy(true);
    try {
      const res = await fetch("/api/admin/profile/avatar", {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setAvatarError(data.error || "Failed to remove profile photo.");
        return;
      }
      setProfile((prev) =>
        prev ? { ...prev, hasAvatar: false, avatarUrl: null } : prev
      );
      setAvatarSuccess("Profile photo removed.");
      notifyShellProfileUpdated({ avatarUrl: null });
    } catch {
      setAvatarError("Network error while removing photo.");
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleSaveInfo(e: React.FormEvent) {
    e.preventDefault();
    setInfoError("");
    setInfoSuccess("");
    setInfoSaving(true);

    try {
      const res = await fetch("/api/admin/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          ...(emailChanged ? { currentPassword: emailConfirmPassword } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setInfoError(data.error || "Failed to update profile.");
        return;
      }
      setProfile(data.profile);
      setName(data.profile.name);
      setEmail(data.profile.email);
      setEmailConfirmPassword("");
      setInfoSuccess("Personal information saved.");
      notifyShellProfileUpdated({
        name: data.profile.name,
        email: data.profile.email,
      });
      router.refresh();
    } catch {
      setInfoError("Network error while saving profile.");
    } finally {
      setInfoSaving(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError("");
    setPwSuccess("");

    if (newPassword !== confirmNewPassword) {
      setPwError("New passwords do not match.");
      return;
    }

    setPwSaving(true);
    try {
      const res = await fetch("/api/admin/profile/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmNewPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwError(data.error || "Failed to update password.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      setPwSuccess(
        data.message || "Password updated. Redirecting to sign in again..."
      );
      window.dispatchEvent(new Event("admin-session-cleared"));
      setTimeout(() => {
        router.push("/admin");
        router.refresh();
      }, 1200);
    } catch {
      setPwError("Network error while changing password.");
    } finally {
      setPwSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-[#172E23]/12 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-2.5 text-sm text-[#172E23]/75">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          <span>Loading your administrator profile...</span>
        </div>
      </div>
    );
  }

  if (loadError || !profile) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-red-700/25 bg-red-50 p-6 text-sm text-red-800"
      >
        {loadError || "Unable to load administrator profile."}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-xs font-semibold tracking-wider text-[#828D6C] uppercase">
          Administrator Account
        </p>
        <h1 className="mt-1 hidden text-2xl font-semibold text-[#172E23] sm:text-3xl lg:block">
          My Profile Settings
        </h1>
        <p className="mt-1 text-sm text-[#202520]/70">
          Manage your personal administrator identity, private profile photo, and
          account password.
        </p>
      </div>

      {/* 1. Profile Header and Avatar */}
      <section className="rounded-2xl border border-[#172E23]/12 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-5">
            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border-2 border-[#172E23]/15 bg-[#172E23] text-white">
              {profile.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatarUrl}
                  alt={profile.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xl font-semibold tracking-wide text-[#DCEB97]">
                  {getInitials(profile.name)}
                </div>
              )}
              {avatarBusy && (
                <div className="absolute inset-0 flex items-center justify-center bg-[#172E23]/65">
                  <Loader2 className="h-5 w-5 animate-spin text-white" />
                </div>
              )}
            </div>

            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold text-[#172E23]">
                {profile.name}
              </h2>
              <p className="truncate text-sm text-[#202520]/70">{profile.email}</p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#172E23]/10 px-3 py-1 text-xs font-medium text-[#172E23]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {getRoleLabel(profile.role)}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ${
                    profile.isActive
                      ? "bg-[#DCEB97]/55 text-[#172E23]"
                      : "bg-red-100 text-red-800"
                  }`}
                >
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {profile.isActive ? "Active Account" : "Inactive"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarChange}
              className="hidden"
              aria-label="Upload profile photo"
            />
            <button
              type="button"
              disabled={avatarBusy}
              onClick={() => fileInputRef.current?.click()}
              className={UI.btnPrimary}
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              {profile.hasAvatar ? "Replace Photo" : "Upload Photo"}
            </button>
            {profile.hasAvatar && (
              <button
                type="button"
                disabled={avatarBusy}
                onClick={handleRemoveAvatar}
                className={UI.btnSecondary}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Remove Photo
              </button>
            )}
          </div>
        </div>

        <p className="mt-4 text-xs text-[#202520]/60">
          Private administrator photo stored in Supabase Storage (JPEG, PNG, or
          WebP up to 5 MB).
        </p>

        {avatarError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-700/25 bg-red-50 px-4 py-2.5 text-sm text-red-800"
          >
            {avatarError}
          </div>
        )}
        {avatarSuccess && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-xl border border-[#172E23]/20 bg-[#DCEB97]/35 px-4 py-2.5 text-sm text-[#172E23]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{avatarSuccess}</span>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* 2. Personal Information */}
        <section className="rounded-2xl border border-[#172E23]/12 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-[#172E23]">
            Personal Information
          </h2>
          <p className="mt-1 text-xs text-[#202520]/65">
            Update your display name or email address. Role and account status are
            managed by platform administration.
          </p>

          <form onSubmit={handleSaveInfo} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="profile-name"
                className="block text-sm font-medium text-[#172E23]"
              >
                Display Name
              </label>
              <input
                id="profile-name"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={`mt-1.5 ${UI.input}`}
              />
            </div>

            <div>
              <label
                htmlFor="profile-email"
                className="block text-sm font-medium text-[#172E23]"
              >
                Email Address
              </label>
              <input
                id="profile-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={`mt-1.5 ${UI.input}`}
              />
            </div>

            {emailChanged && (
              <div className="rounded-2xl border border-[#172E23]/15 bg-[#F5F4EE]/70 p-4">
                <label
                  htmlFor="email-confirm-password"
                  className="block text-xs font-semibold text-[#172E23]"
                >
                  Confirm Current Password to Change Email
                </label>
                <input
                  id="email-confirm-password"
                  type="password"
                  required
                  value={emailConfirmPassword}
                  onChange={(e) => setEmailConfirmPassword(e.target.value)}
                  placeholder="Enter your current password"
                  className={`mt-2 ${UI.input}`}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <span className="block text-xs font-medium text-[#202520]/60">
                  Role (read-only)
                </span>
                <p className="mt-1 rounded-full border border-[#172E23]/12 bg-[#F5F4EE] px-4 py-2 text-xs font-medium text-[#172E23]">
                  {getRoleLabel(profile.role)}
                </p>
              </div>
              <div>
                <span className="block text-xs font-medium text-[#202520]/60">
                  Status (read-only)
                </span>
                <p className="mt-1 rounded-full border border-[#172E23]/12 bg-[#F5F4EE] px-4 py-2 text-xs font-medium text-[#172E23]">
                  {profile.isActive ? "Active" : "Inactive"}
                </p>
              </div>
            </div>

            {infoError && (
              <div
                role="alert"
                className="rounded-xl border border-red-700/25 bg-red-50 px-4 py-2.5 text-sm text-red-800"
              >
                {infoError}
              </div>
            )}
            {infoSuccess && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-[#172E23]/20 bg-[#DCEB97]/35 px-4 py-2.5 text-sm text-[#172E23]"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{infoSuccess}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={infoSaving}
              className={`w-full ${UI.btnPrimary}`}
            >
              {infoSaving ? "Saving..." : "Save Changes"}
            </button>
          </form>
        </section>

        {/* 3. Security / Change Password */}
        <section className="rounded-2xl border border-[#172E23]/12 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#172E23]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-[#172E23]">
              Security &amp; Password
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#202520]/65">
            Minimum 10 characters with uppercase, lowercase, and a number.
            Changing your password signs out active sessions.
          </p>

          <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="current-password"
                className="block text-sm font-medium text-[#172E23]"
              >
                Current Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="current-password"
                  type={showCurrentPw ? "text" : "password"}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className={`${UI.input} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPw((v) => !v)}
                  aria-label={showCurrentPw ? "Hide current password" : "Show current password"}
                  className="absolute inset-y-0 right-3 flex items-center text-[#172E23]/60 hover:text-[#172E23]"
                >
                  {showCurrentPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="new-password"
                className="block text-sm font-medium text-[#172E23]"
              >
                New Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="new-password"
                  type={showNewPw ? "text" : "password"}
                  required
                  minLength={10}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={`${UI.input} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPw((v) => !v)}
                  aria-label={showNewPw ? "Hide new password" : "Show new password"}
                  className="absolute inset-y-0 right-3 flex items-center text-[#172E23]/60 hover:text-[#172E23]"
                >
                  {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="confirm-new-password"
                className="block text-sm font-medium text-[#172E23]"
              >
                Confirm New Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="confirm-new-password"
                  type={showConfirmPw ? "text" : "password"}
                  required
                  minLength={10}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className={`${UI.input} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPw((v) => !v)}
                  aria-label={
                    showConfirmPw ? "Hide confirm new password" : "Show confirm new password"
                  }
                  className="absolute inset-y-0 right-3 flex items-center text-[#172E23]/60 hover:text-[#172E23]"
                >
                  {showConfirmPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {pwError && (
              <div
                role="alert"
                className="rounded-xl border border-red-700/25 bg-red-50 px-4 py-2.5 text-sm text-red-800"
              >
                {pwError}
              </div>
            )}
            {pwSuccess && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-[#172E23]/20 bg-[#DCEB97]/35 px-4 py-2.5 text-sm text-[#172E23]"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{pwSuccess}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={pwSaving}
              className={`w-full ${UI.btnPrimary}`}
            >
              {pwSaving ? "Updating Password..." : "Update Password"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
