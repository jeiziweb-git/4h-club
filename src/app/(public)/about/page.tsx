import Link from "next/link";
import { and, asc, eq, notLike } from "drizzle-orm";
import { ArrowDown, ArrowRight, MapPin } from "lucide-react";
import { getDb, schema } from "@/db";
import { getSiteSettings } from "@/lib/settings";
import { SITE_MEDIA } from "@/lib/media";
import { Reveal } from "@/components/Reveal";
import { FourFoldIndex } from "./FourFoldIndex";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = buildPageMetadata({
  title: "About 4-H Calapan",
  description:
    "Learn about the 4-H Club Calapan City Federation, its motto, slogan, four core programs, membership requirements, and Calapan City chapters.",
  path: "/about",
});

const EXPLORE_INDEX = [
  {
    num: "01",
    title: "Chapter Directory",
    note: "Explore the active barangay chapters of the 4-H Club Calapan City Federation",
    href: "/chapters",
  },
  {
    num: "02",
    title: "Farm Directory & Map",
    note: "Discover affiliated demonstration plots and agricultural offerings",
    href: "/farms",
  },
  {
    num: "03",
    title: "Events Calendar",
    note: "Upcoming trainings, assemblies, and community activities",
    href: "/events",
  },
  {
    num: "04",
    title: "Membership Registration",
    note: "Accountless registration and Digital Membership ID retrieval",
    href: "/membership/register",
  },
];

export default async function AboutPage() {
  const [settings, db] = await Promise.all([getSiteSettings(), getDb()]);
  const federationChapters = await db
    .select({
      id: schema.chapters.id,
      slug: schema.chapters.slug,
      name: schema.chapters.name,
      barangay: schema.chapters.barangay,
      municipality: schema.chapters.municipality,
    })
    .from(schema.chapters)
    .where(and(eq(schema.chapters.status, "active"), notLike(schema.chapters.slug, "demo-%")))
    .orderBy(asc(schema.chapters.name));

  return (
    <div className="bg-[#F5F4EE] text-[#202520]">
      {/* Section 1 — Layered Editorial Opening */}
      <section className="mx-auto max-w-[1440px] px-4 pt-10 pb-16 sm:px-6 lg:px-10 lg:pt-14 lg:pb-24">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#172E23]/15 pb-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#828D6C]">
          <span>01 / {settings.org_name}</span>
          <span className="text-[#202520]/55">Calapan City, Oriental Mindoro</span>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <h1 className="display-xl font-semibold text-[#172E23] lg:col-span-10">
            What is{" "}
            <span className="font-serif font-normal italic text-[#828D6C]">
              4-H Club?
            </span>
          </h1>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-end">
          <div className="flex flex-col justify-between gap-8 lg:col-span-4">
            <p className="text-base leading-relaxed text-[#202520]/85">
              The 4-H Club is an organization of out-of-school youth (OSY) and in-school
              youth (ISY) involved in agricultural programs and livelihood projects for the
              four-fold development of the Head, Heart, Hands, and Health.
            </p>
            <div className="flex items-center gap-5 border-t border-[#172E23]/15 pt-5">
              <a
                href="#four-core-programs"
                className="inline-flex items-center gap-2 rounded-full bg-[#172E23] px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-white hover:bg-[#202520]"
              >
                Core Programs
                <ArrowDown className="h-3.5 w-3.5 text-[#DCEB97]" aria-hidden="true" />
              </a>
              <Link
                href="/membership/register"
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#172E23] underline decoration-[#C5A168] underline-offset-4"
              >
                Join 4-H
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="relative lg:col-span-8">
            <div className="editorial-image-zoom overflow-hidden rounded-2xl border border-[#172E23]/12 bg-[#172E23]">
              <img
                src={SITE_MEDIA.aboutStewardship.src}
                alt={SITE_MEDIA.aboutStewardship.alt}
                className="aspect-[16/9] w-full object-cover object-[center_22%]"
              />
            </div>
            <div className="mt-3 rounded-xl border-l-4 border-[#DCEB97] bg-[#F5F4EE] p-3.5 text-xs text-[#202520]/80 lg:absolute lg:bottom-4 lg:left-4 lg:mt-0 lg:max-w-xs lg:shadow-md">
              {SITE_MEDIA.aboutStewardship.caption}
            </div>
          </div>
        </div>
      </section>

      {/* Section 2 — Organization Identity, Motto & Slogan */}
      <section className="border-t border-b border-[#17231D]/15 bg-white">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-10 lg:py-24">
          <div className="lg:col-span-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#163B2B]">
              02 / Identity &amp; Purpose
            </p>
            <p className="mt-2 text-xs text-[#17231D]/60">
              {settings.org_name}
            </p>
          </div>

          <div className="lg:col-span-9">
            <p className="font-serif text-2xl leading-snug text-[#17231D] sm:text-3xl lg:text-[2.1rem]">
              Serving youth across Calapan City, Oriental Mindoro through open, voluntary
              participation in community-based agricultural projects and livelihood
              initiatives.
            </p>

            <div className="mt-12 grid grid-cols-1 gap-8 border-t border-[#17231D]/15 pt-8 sm:grid-cols-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#163B2B]">
                  Official Motto
                </p>
                <p className="mt-2 font-serif text-lg italic text-[#17231D]">
                  &ldquo;Make the Best Better&rdquo;
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#163B2B]">
                  Official Slogan
                </p>
                <p className="mt-2 font-serif text-lg italic text-[#17231D]">
                  &ldquo;Learning by Doing&rdquo;
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#163B2B]">
                  The Four H&rsquo;s
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[#17231D]/80">
                  Head, Heart, Hands, and Health &mdash; guiding the four-fold development
                  of both out-of-school youth (OSY) and in-school youth (ISY).
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3 — Four Core Programs */}
      <section id="four-core-programs" className="bg-[#F6F5F0]">
        <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
          <div className="mb-10 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-6">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#163B2B]">
                03 / 4-Core Programs
              </p>
              <h2 className="display-lg mt-2 font-semibold text-[#17231D]">
                Four Core Programs
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-[#17231D]/75 lg:col-span-6">
              The 4-H Club Calapan City Federation organizes its youth development around
              four core programs paired with the four H&rsquo;s.
            </p>
          </div>

          <FourFoldIndex />
        </div>
      </section>

      {/* Section 4 — Membership & Club Formation + Leadership Message */}
      <section className="border-t border-[#172E23]/15 bg-[#828D6C] text-white">
        <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            <Reveal className="lg:col-span-7">
              <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#DCEB97]">
                04 / Membership &amp; Club Formation
              </p>
              <h2 className="display-md font-semibold text-white">
                How to Join and Establish a 4-H Club in Your Community
              </h2>
              <ul className="mt-6 space-y-3 text-sm leading-relaxed text-[#F5F4EE]/95">
                <li>&bull; Filipino youth who are single, from 12&ndash;30 years old.</li>
                <li>&bull; Open and voluntary membership in community-based projects in agriculture.</li>
                <li>&bull; Full participation in all meetings, events, and programs.</li>
                <li>&bull; Must accomplish the membership form and attend the orientation program.</li>
                <li>
                  &bull; <strong>Club Formation:</strong> A minimum of 15 active members is
                  needed to establish a 4-H Club.
                </li>
              </ul>

              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/membership/register"
                  className="inline-flex items-center gap-2 rounded-full bg-[#DCEB97] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#172E23] hover:bg-[#e7f2b3]"
                >
                  Apply for Membership
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </Reveal>

            <Reveal delayMs={90} className="lg:col-span-5">
              <div className="rounded-2xl border border-white/20 bg-[#172E23] p-6 sm:p-8">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#DCEB97]">
                  Federation Leadership Message
                </p>
                <blockquote className="mt-4 font-serif text-lg leading-relaxed italic text-white">
                  &ldquo;{settings.leadership_message}&rdquo;
                </blockquote>
                <div className="mt-6 border-t border-white/15 pt-4">
                  <p className="text-sm font-semibold text-white">{settings.leadership_name}</p>
                  <p className="text-xs text-[#F5F4EE]/75">{settings.leadership_role}</p>
                </div>
              </div>

              <div className="mt-6 rounded-2xl border border-white/20 bg-white/10 p-5 text-xs leading-relaxed text-[#F5F4EE]/90">
                <p className="font-semibold uppercase tracking-[0.14em] text-[#DCEB97]">
                  Past Federation Milestone (2025)
                </p>
                <p className="mt-1.5">
                  <strong>Anikabataan 2025</strong> &mdash; 4-H Club Calapan City Federation
                  Annual Youth Camp (Theme: <em>Saka, Ani, Kita, Lakas at Pagkakaisa ng
                  Kabataang Calape&ntilde;o</em>), documented in the official federation
                  brochure.
                </p>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Section 5 — Calapan City Federation Chapter Directory */}
      <section className="border-t border-[#17231D]/15 bg-[#F6F5F0]">
        <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 lg:py-20">
          <div className="flex flex-col justify-between gap-4 border-b border-[#17231D]/15 pb-6 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#163B2B]">
                05 / Federation Chapters
              </p>
              <h2 className="display-md mt-2 font-semibold text-[#17231D]">
                Calapan City Federation Chapter Directory
              </h2>
            </div>
            <Link
              href="/chapters"
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#163B2B] underline"
            >
              Open Full Directory
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {federationChapters.map((ch) => (
              <Link
                key={ch.id}
                href={`/chapters/${ch.slug}`}
                className="flex items-center justify-between rounded-xl border border-[#172E23]/12 bg-white px-5 py-4 transition-colors hover:border-[#172E23]/35"
              >
                <div>
                  <p className="text-sm font-semibold text-[#172E23]">{ch.name}</p>
                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-[#828D6C]">
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    {ch.barangay ? `Brgy. ${ch.barangay}, ` : ""}
                    {ch.municipality}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-[#163B2B]" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Section 6 — Explore the Organization (Horizontal Editorial Index) */}
      <section className="bg-white">
        <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 lg:py-20">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#163B2B]">
            06 / Explore the Federation
          </p>

          <div className="mt-6 divide-y divide-[#17231D]/15 border-t border-b border-[#17231D]/15">
            {EXPLORE_INDEX.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group grid grid-cols-12 items-center gap-4 py-5 transition-colors hover:bg-[#F6F5F0]/70"
              >
                <span className="col-span-2 font-mono text-sm font-semibold text-[#BB9462] sm:col-span-1">
                  {item.num}
                </span>
                <span className="col-span-8 text-lg font-semibold text-[#17231D] group-hover:text-[#163B2B] sm:col-span-4 sm:text-xl">
                  {item.title}
                </span>
                <span className="hidden text-sm text-[#17231D]/70 sm:col-span-6 sm:block">
                  {item.note}
                </span>
                <span className="col-span-2 flex justify-end text-[#163B2B] transition-transform duration-300 group-hover:translate-x-1 sm:col-span-1">
                  <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
