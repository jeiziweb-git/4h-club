import { Suspense } from "react";
import { DigitalIdClient } from "./DigitalIdClient";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Digital Membership ID",
  description:
    "Verify your membership number via email OTP to view, print, or download your 4-H Digital Membership ID.",
  path: "/membership/digital-id",
  noIndex: true,
});

export default function DigitalIdPage() {
  return (
    <div className="bg-[#F6F5F0] text-[#17231D]">
      <div className="mx-auto max-w-[960px] px-4 pt-10 pb-16 sm:px-6 lg:px-10">
        <div className="no-print border-b border-[#17231D]/15 pb-7">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#163B2B]">
            Member Credentials
          </p>
          <h1 className="display-lg mt-2 font-semibold text-[#17231D]">
            Digital Membership ID
          </h1>
          <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[#17231D]/75">
            Verify your membership number and registered email via a one-time code to
            view, print, or export your institutional credential.
          </p>
        </div>

        <div className="mt-10">
          <Suspense
            fallback={<div className="text-sm text-[#17231D]/60">Loading verification...</div>}
          >
            <DigitalIdClient />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
