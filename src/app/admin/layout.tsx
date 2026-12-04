import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { requireAdminSession } from "@/lib/auth";
import { AdminShell } from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  themeColor: "#173B2A",
};

export const metadata: Metadata = {
  title: "Admin Portal | 4-H Club Calapan City Federation",
  manifest: "/admin-manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "4-H Admin",
    statusBarStyle: "default",
  },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: ReactNode }) {
  let session = null;
  try {
    session = await requireAdminSession();
  } catch {
    session = null;
  }
  return <AdminShell initialAdmin={session}>{children}</AdminShell>;
}
