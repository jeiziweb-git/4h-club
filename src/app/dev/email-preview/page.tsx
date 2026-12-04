import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { buildDigitalIdOtpEmail, OTP_EXPIRATION_MINUTES } from "@/lib/email";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Email Preview",
  robots: { index: false, follow: false },
};

export default function DevEmailPreviewPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const { subject, htmlContent, textContent } = buildDigitalIdOtpEmail({
    firstName: "Juan",
    membershipNumber: "4H-2026000001",
    otp: "482913",
    expiresInMinutes: OTP_EXPIRATION_MINUTES,
  });

  return (
    <div className="min-h-screen bg-[#F5F4EE] px-4 py-8 text-[#172E23]">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="rounded-2xl border border-[#172E23]/15 bg-white p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#828D6C]">
            Development-Only Email Preview
          </p>
          <h1 className="mt-1 text-xl font-semibold text-[#172E23]">
            Digital Membership ID OTP Email
          </h1>
          <p className="mt-1 text-sm text-[#202520]/80">
            <strong>Subject:</strong> {subject}
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#172E23]/15 bg-white shadow-sm">
          <iframe
            title="Digital ID OTP Email Preview"
            srcDoc={htmlContent}
            className="h-[640px] w-full border-0"
          />
        </div>

        <div className="rounded-2xl border border-[#172E23]/15 bg-white p-5">
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#828D6C]">
            Plain-Text Alternative
          </h2>
          <pre className="mt-3 whitespace-pre-wrap rounded-xl bg-[#F5F4EE] p-4 font-mono text-xs text-[#172E23]">
            {textContent}
          </pre>
        </div>
      </div>
    </div>
  );
}
