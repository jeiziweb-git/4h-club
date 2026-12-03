import Link from "next/link";
import { ArrowLeft, ArrowUp, FileText, ShieldCheck } from "lucide-react";

export interface PolicySection {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

interface PolicyPageLayoutProps {
  badge: string;
  title: string;
  subtitle: string;
  version: string;
  effectiveDate: string;
  icon: "terms" | "privacy";
  sections: PolicySection[];
  crossLink: {
    href: string;
    label: string;
  };
}

export function PolicyPageLayout({
  badge,
  title,
  subtitle,
  version,
  effectiveDate,
  icon,
  sections,
  crossLink,
}: PolicyPageLayoutProps) {
  return (
    <div id="policy-top" className="bg-[#F5F4EE] py-12 sm:py-16">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-10">
        {/* Top Breadcrumb & Cross-Link */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#172E23] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Home
          </Link>
          <Link
            href={crossLink.href}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#172E23]/20 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#172E23] transition hover:bg-[#DCEB97]/40"
          >
            {crossLink.label}
          </Link>
        </div>

        {/* Hero Header */}
        <header className="mt-6 rounded-2xl border border-[#172E23]/12 bg-white p-6 sm:p-10">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#172E23] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#DCEB97]">
              {icon === "privacy" ? (
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {badge}
            </span>
            <span className="inline-flex items-center rounded-full border border-[#172E23]/15 bg-[#F5F4EE] px-3 py-1 text-[11px] font-medium text-[#172E23]">
              Version {version} &middot; Effective {effectiveDate}
            </span>
          </div>

          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-[#172E23] sm:text-4xl">
            {title}
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#202520]/80 sm:text-base">
            {subtitle}
          </p>
        </header>

        {/* Main Content + Table of Contents */}
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <aside className="lg:col-span-4">
            <nav
              aria-label="Table of contents"
              className="rounded-2xl border border-[#172E23]/12 bg-white p-5 lg:sticky lg:top-24"
            >
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#828D6C]">
                Table of Contents
              </h2>
              <ol className="mt-3 space-y-1.5 text-xs">
                {sections.map((sec) => (
                  <li key={sec.id}>
                    <a
                      href={`#${sec.id}`}
                      className="block rounded-lg px-2.5 py-1.5 font-medium text-[#172E23]/85 transition hover:bg-[#F5F4EE] hover:text-[#172E23]"
                    >
                      {sec.title}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </aside>

          <article className="space-y-5 lg:col-span-8">
            {sections.map((sec) => (
              <section
                key={sec.id}
                id={sec.id}
                className="scroll-mt-24 rounded-2xl border border-[#172E23]/12 bg-white p-6 sm:p-8"
              >
                <h2 className="text-lg font-semibold text-[#172E23] sm:text-xl">
                  {sec.title}
                </h2>
                <div className="mt-3 space-y-3 text-sm leading-relaxed text-[#202520]/85">
                  {sec.paragraphs.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                  {sec.bullets && sec.bullets.length > 0 && (
                    <ul className="list-disc space-y-1.5 pl-5">
                      {sec.bullets.map((b, idx) => (
                        <li key={idx}>{b}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            ))}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#172E23]/12 bg-white px-6 py-4 text-xs">
              <span className="text-[#738269]">
                Policy Version {version} &middot; Effective {effectiveDate}
              </span>
              <a
                href="#policy-top"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#172E23]/20 bg-[#F5F4EE] px-3.5 py-1.5 font-semibold text-[#172E23] transition hover:bg-[#DCEB97]/50"
              >
                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Top
              </a>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
}
