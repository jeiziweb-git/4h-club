import Link from "next/link";
import { BrandMark } from "./BrandMark";
import { BackToTopButton } from "./BackToTopButton";
import type { SiteSettingsMap } from "@/lib/settings";
import { SITE_MEDIA } from "@/lib/media";

interface ExternalLinkItem {
  id: number;
  title: string;
  url: string;
  category: string;
}

export function SiteFooter({
  settings,
  externalLinks = [],
}: {
  settings: SiteSettingsMap;
  externalLinks?: ExternalLinkItem[];
}) {
  return (
    <footer className="no-print relative mt-auto overflow-hidden bg-[#172E23] text-[#F5F4EE]">
      {/* Subtle atmospheric photographic backdrop */}
      <div className="pointer-events-none absolute inset-0 opacity-15">
        <img
          src={SITE_MEDIA.heroTerraces.src}
          alt=""
          aria-hidden="true"
          className="h-full w-full object-cover object-bottom"
        />
      </div>

      <div className="relative mx-auto max-w-[1440px] px-4 pt-16 pb-10 sm:px-6 lg:px-10">
        {/* Top Brand Statement & Back-to-Top */}
        <div className="flex flex-col justify-between gap-8 border-b border-[#F5F4EE]/15 pb-12 lg:flex-row lg:items-end">
          <div>
            <div className="flex items-center gap-3">
              <BrandMark className="h-10 w-10 rounded-full border border-[#F5F4EE]/25" />
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#DCEB97]">
                {settings.org_tagline}
              </span>
            </div>
            <p className="display-xl mt-5 font-semibold tracking-tight text-white">
              {settings.org_name}
            </p>
          </div>
          <div className="self-start lg:self-end">
            <BackToTopButton />
          </div>
        </div>

        {/* Organized Navigation & Approved Contact */}
        <div className="grid grid-cols-1 gap-10 py-12 md:grid-cols-12">
          <div className="md:col-span-4">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C5A168]">
              Federation Office
            </h2>
            <div className="mt-4 space-y-2 text-sm text-[#F5F4EE]/85">
              <p>{settings.office_address}</p>
              <p>
                <a
                  href={`mailto:${settings.contact_email}`}
                  className="hover:text-white hover:underline"
                >
                  {settings.contact_email}
                </a>
              </p>
              <p className="flex flex-wrap gap-x-2 gap-y-1">
                {settings.contact_phone
                  .split(/[/;]+/)
                  .map((p) => p.trim())
                  .filter(Boolean)
                  .map((phone, idx) => (
                    <span key={phone} className="inline-flex items-center gap-2">
                      {idx > 0 && <span aria-hidden="true">&middot;</span>}
                      <a
                        href={`tel:${phone.replace(/[^+\d]/g, "")}`}
                        className="hover:text-white hover:underline"
                      >
                        {phone}
                      </a>
                    </span>
                  ))}
              </p>
            </div>
          </div>

          <div className="md:col-span-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C5A168]">
              Organization
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-[#F5F4EE]/85">
              <li>
                <Link href="/about" className="hover:text-white hover:underline">
                  About 4-H
                </Link>
              </li>
              <li>
                <Link href="/events" className="hover:text-white hover:underline">
                  Events
                </Link>
              </li>
              <li>
                <Link href="/news" className="hover:text-white hover:underline">
                  News
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-white hover:underline">
                  Contact
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C5A168]">
              Explore &amp; Membership
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-[#F5F4EE]/85">
              <li>
                <Link href="/chapters" className="hover:text-white hover:underline">
                  Chapter Directory
                </Link>
              </li>
              <li>
                <Link href="/organization" className="hover:text-white hover:underline">
                  Organizational Chart
                </Link>
              </li>
              <li>
                <Link href="/farms" className="hover:text-white hover:underline">
                  Farm Directory &amp; Map
                </Link>
              </li>
              <li>
                <Link href="/membership/register" className="hover:text-white hover:underline">
                  Become a Member
                </Link>
              </li>
              <li>
                <Link href="/membership/digital-id" className="hover:text-white hover:underline">
                  Digital Membership ID
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C5A168]">
              Resources &amp; Governance
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-[#F5F4EE]/85">
              {externalLinks.slice(0, 4).map((link) => (
                <li key={link.id}>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-white hover:underline"
                  >
                    {link.title}
                  </a>
                </li>
              ))}
              <li>
                <Link
                  href="/resources"
                  className="font-medium text-[#DCEB97] hover:text-white hover:underline"
                >
                  View All Resources
                </Link>
              </li>
              <li className="pt-2">
                <Link
                  href="/admin"
                  className="text-xs text-[#F5F4EE]/60 hover:text-white hover:underline"
                >
                  Admin Portal
                </Link>
              </li>
            </ul>

            <h2 className="mt-6 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C5A168]">
              Legal &amp; Privacy
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-[#F5F4EE]/85">
              <li>
                <Link href="/terms" className="hover:text-white hover:underline">
                  Terms of Use
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-white hover:underline">
                  Privacy Policy
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Legal Bar */}
        <div className="flex flex-col items-start justify-between gap-4 border-t border-[#F5F4EE]/15 pt-6 text-xs text-[#F5F4EE]/60 sm:flex-row sm:items-center">
          <p>&copy; {new Date().getFullYear()} {settings.org_name}. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link href="/terms" className="hover:text-white hover:underline">
              Terms of Use
            </Link>
            <span aria-hidden="true">&middot;</span>
            <Link href="/privacy" className="hover:text-white hover:underline">
              Privacy Policy
            </Link>
            <span aria-hidden="true">&middot;</span>
            <span>Head, Heart, Hands, Health</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
