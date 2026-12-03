"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, ShieldAlert, UserPlus } from "lucide-react";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { ADMIN_ROLES, getRoleLabel, type AdminRole } from "@/lib/roles";
import { UI } from "@/lib/ui";

interface AdminAccountItem {
  id: number;
  email: string;
  name: string;
  role: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

const ROLE_OPTIONS = ADMIN_ROLES.map((role) => ({
  value: role,
  label: getRoleLabel(role),
}));

export function AdminAccountsClient({
  currentAdminId,
}: {
  currentAdminId: number | null;
}) {
  const [accounts, setAccounts] = useState<AdminAccountItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "staff" as AdminRole,
  });
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/accounts", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(data.error || "Failed to load administrator accounts.");
          return;
        }
        setAccounts(data.accounts || []);
      })
      .catch(() => {
        if (active) setError("Network error while loading administrator accounts.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError("");
    setStatusMessage("");
    try {
      const res = await fetch("/api/admin/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create administrator.");
        return;
      }
      setAccounts((prev) => [...prev, data.account]);
      setForm({ name: "", email: "", password: "", role: "staff" });
      setStatusMessage(`Created ${data.account.name} (${getRoleLabel(data.account.role)}).`);
    } catch {
      setError("Network error while creating administrator.");
    } finally {
      setCreating(false);
    }
  }

  async function handleUpdateAccount(
    accountId: number,
    payload: { role?: AdminRole; isActive?: boolean }
  ) {
    setBusyId(accountId);
    setError("");
    setStatusMessage("");
    try {
      const res = await fetch(`/api/admin/accounts/${accountId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update administrator account.");
        return;
      }
      setAccounts((prev) =>
        prev.map((acc) => (acc.id === accountId ? data.account : acc))
      );
      setStatusMessage(
        `Updated ${data.account.name} (${getRoleLabel(data.account.role)}).`
      );
    } catch {
      setError("Network error while updating administrator.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="text-xs font-semibold tracking-wider text-[#828D6C] uppercase">
          Super Admin Security
        </p>
        <h1 className="mt-1 hidden text-2xl font-semibold text-[#172E23] sm:text-3xl lg:block">
          Administrator Accounts
        </h1>
        <p className="mt-1 text-sm text-[#202520]/70">
          Manage administrator accounts and assign roles (Super Admin, Admin, or Staff).
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-red-700/25 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-[#172E23]/20 bg-[#DCEB97]/35 px-4 py-3 text-sm text-[#172E23]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Create Administrator */}
      <section className="rounded-2xl border border-[#172E23]/12 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-[#172E23]" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-[#172E23]">Create Administrator</h2>
        </div>

        <form onSubmit={handleCreate} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="new-admin-name" className="block text-xs font-medium text-[#172E23]">
              Full Name
            </label>
            <input
              id="new-admin-name"
              type="text"
              required
              minLength={2}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={`mt-1 ${UI.input}`}
            />
          </div>

          <div>
            <label htmlFor="new-admin-email" className="block text-xs font-medium text-[#172E23]">
              Email Address
            </label>
            <input
              id="new-admin-email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className={`mt-1 ${UI.input}`}
            />
          </div>

          <div>
            <label htmlFor="new-admin-password" className="block text-xs font-medium text-[#172E23]">
              Initial Password
            </label>
            <input
              id="new-admin-password"
              type="password"
              required
              minLength={10}
              placeholder="10+ chars, Aa1"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className={`mt-1 ${UI.input}`}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172E23]">Role</label>
            <div className="mt-1">
              <CustomSelect
                aria-label="New administrator role"
                value={form.role}
                onValueChange={(val) => setForm({ ...form, role: val as AdminRole })}
                options={ROLE_OPTIONS}
              />
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
            <button type="submit" disabled={creating} className={UI.btnPrimary}>
              {creating ? "Creating..." : "Create Administrator"}
            </button>
          </div>
        </form>
      </section>

      {/* Existing Accounts */}
      <section className="rounded-2xl border border-[#172E23]/12 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-[#172E23]">Existing Administrators</h2>

        {loading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-[#172E23]/70">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Loading accounts...</span>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[#172E23]/10">
            {accounts.map((acc) => {
              const isSelf = acc.id === currentAdminId;
              const isBusy = busyId === acc.id;
              return (
                <div
                  key={acc.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-[#172E23]">{acc.name}</p>
                      {isSelf && (
                        <span className="rounded-full bg-[#172E23]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#172E23]">
                          You
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          acc.isActive
                            ? "bg-[#DCEB97]/55 text-[#172E23]"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {acc.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <p className="truncate text-xs text-[#202520]/65">{acc.email}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <CustomSelect
                      aria-label={`Role for ${acc.name}`}
                      value={acc.role}
                      disabled={isSelf || isBusy}
                      onValueChange={(val) =>
                        handleUpdateAccount(acc.id, { role: val as AdminRole })
                      }
                      options={ROLE_OPTIONS}
                      size="sm"
                      className="w-40"
                    />
                    <button
                      type="button"
                      disabled={isSelf || isBusy}
                      onClick={() =>
                        handleUpdateAccount(acc.id, { isActive: !acc.isActive })
                      }
                      className={UI.btnSecondary}
                    >
                      {acc.isActive ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
