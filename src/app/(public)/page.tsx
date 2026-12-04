import Link from "next/link";
import { and, asc, desc, eq, gte, notLike, sql } from "drizzle-orm";
import { ArrowRight, ArrowUpRight, Calendar, MapPin } from "lucide-react";
import { getDb, logDatabaseError, schema } from "@/db";
import { getSiteSettings } from "@/lib/settings";
import { SITE_MEDIA } from "@/lib/media";
import { Reveal } from "@/components/Reveal";
import { InteractiveFourHs } from "./InteractiveFourHs";
import {
  buildPageMetadata,
  DEFAULT_DESCRIPTION,
  HOME_TITLE,
  SITE_NAME,
  SITE_URL,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = buildPageMetadata({
  title: HOME_TITLE,
  description: DEFAULT_DESCRIPTION,
  path: "/",
  absoluteTitle: true,
});

const COMMUNITY_TILES = [
  {
    title: "Out-of-School & In-School Youth",
    summary: "Open and voluntary membership for single Filipino youth ages 12–30 across Calapan City.",
    href: "/about",
    image: SITE_MEDIA.aboutStewardship.src,
    alt: SITE_MEDIA.aboutStewardship.alt,
    position: "object-[center_20%]",
  },
  {
    title: "Learning by Doing",
    summary: "Hands-on agricultural programs and community-based livelihood projects.",
    href: "/events",
    image: SITE_MEDIA.handsSoil.src,
    alt: SITE_MEDIA.handsSoil.alt,
    position: "object-center",
  },
  {
    title: "Barangay Chapters",
    summary: "Nine official federation chapters active across Calapan City, Oriental Mindoro.",
    href: "/chapters",
    image: SITE_MEDIA.communityHarvest.src,
    alt: SITE_MEDIA.communityHarvest.alt,
    position: "object-center",
  },
  {
    title: "Make the Best Better",
    summary: "Four-fold development of Head, Heart, Hands, and Health through community service.",
    href: "/farms",
    image: SITE_MEDIA.mulberryPlanting.src,
    alt: SITE_MEDIA.mulberryPlanting.alt,
    position: "object-center",
  },
];

export default async function HomePage() {
  const settings = await getSiteSettings();
  const now = new Date();
  const isProd = process.env.NODE_ENV === "production";

  let upcomingEvents: (typeof schema.events.$inferSelect)[];
  let latestArticles: (typeof schema.articles.$inferSelect)[];
  let chapterCountRow: Array<{ count: number }>;
  let farmCountRow: Array<{ count: number }>;
  let geoFarms: Array<{ id: number; lat: number | null; lng: number | null }>;

  try {
    const db = await getDb();
    [upcomingEvents, latestArticles, chapterCountRow, farmCountRow, geoFarms] =
      await Promise.all([
        db
          .select()
          .from(schema.events)
          .where(
            isProd
              ? and(
                  eq(schema.events.isPublished, true),
                  gte(schema.events.eventDate, now),
                  notLike(schema.events.slug, "demo-%")
                )
              : and(eq(schema.events.isPublished, true), gte(schema.events.eventDate, now))
          )
          .orderBy(asc(schema.events.eventDate))
          .limit(4),
        db
          .select()
          .from(schema.articles)
          .where(
            isProd
              ? and(eq(schema.articles.isPublished, true), notLike(schema.articles.slug, "demo-%"))
              : eq(schema.articles.isPublished, true)
          )
          .orderBy(desc(schema.articles.publishedAt), desc(schema.articles.createdAt))
          .limit(3),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(schema.chapters)
          .where(and(eq(schema.chapters.status, "active"), notLike(schema.chapters.slug, "demo-%"))),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(schema.farms)
          .where(
            isProd
              ? and(eq(schema.farms.isPublished, true), notLike(schema.farms.slug, "demo-%"))
              : eq(schema.farms.isPublished, true)
          ),
        db
          .select({
            id: schema.farms.id,
            lat: schema.farms.approximateLat,
            lng: schema.farms.approximateLng,
          })
          .from(schema.farms)
          .where(
            isProd
              ? and(
                  eq(schema.farms.isPublished, true),
                  eq(schema.farms.locationConsent, true),
                  notLike(schema.farms.slug, "demo-%")
                )
              : and(eq(schema.farms.isPublished, true), eq(schema.farms.locationConsent, true))
          )
          .limit(24),
      ]);
  } catch (err) {
    logDatabaseError("HomePage render", err);
    throw err;
  }

  const activeChaptersCount = chapterCountRow[0]?.count ?? 0;
  const publishedFarmsCount = farmCountRow[0]?.count ?? 0;
  const featuredEvent = upcomingEvents[0];
  const moreEvents = upcomingEvents.slice(1);

  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: settings.org_name || SITE_NAME,
    url: SITE_URL,
    logo: `${SITE_URL}/images/4h-calapan-logo.png`,
    image: `${SITE_URL}/images/og-4hweb.png`,
    description: DEFAULT_DESCRIPTION,
    slogan: "ANGAT KABATAAN, SAKALAPAN!",
    email: settings.contact_email,
    telephone: settings.contact_phone,
    address: {
      "@type": "PostalAddress",
      streetAddress: settings.office_address,
      addressLocality: "Calapan City",
      addressRegion: "Oriental Mindoro",
      addressCountry: "PH",
    },
  };

  return (
    <div className="bg-[#F5F4EE] text-[#202520]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
      />
      {/* SECTION 1 — IMMERSIVE HERO (Flows behind floating pill header) */}
      <section className="hero-full-viewport relative -mt-[54px] flex items-end overflow-hidden bg-[#172E23] pt-[max(6.5rem,env(safe-area-inset-top))] pb-[env(safe-area-inset-bottom)] text-white">
        <div className="absolute inset-0">
          <img
            src={SITE_MEDIA.heroImage.src}
            alt={SITE_MEDIA.heroImage.alt}
            className="h-full w-full object-cover object-[center_40%] sm:object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[#172E23]/45"
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-[#172E23]/90 via-[#172E23]/40 to-transparent"
          />
        </div>

        <div className="relative mx-auto w-full max-w-[1440px] px-4 pb-14 sm:px-6 lg:px-10 lg:pb-20">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#DCEB97]">
            {settings.org_name} &middot; Calapan City, Oriental Mindoro
          </p>
          <div className="mt-4 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-end">
            <h1 className="display-hero font-semibold tracking-tight text-white lg:col-span-8">
              {settings.hero_headline === "ANGAT KABATAAN, SAKALAPAN!" ? (
                <>
                  ANGAT KABATAAN,
                  <br className="hidden sm:inline" /> SAKALAPAN!
                </>
              ) : (
                settings.hero_headline
              )}
            </h1>

            <div className="flex flex-col gap-6 lg:col-span-4 lg:pb-2">
              <p className="text-base leading-relaxed text-[#F5F4EE]/90 sm:text-lg">
                {settings.hero_subheadline}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/membership/register"
                  className="inline-flex items-center gap-2 rounded-full bg-[#DCEB97] px-6 py-3 text-sm font-semibold text-[#172E23] transition-colors hover:bg-[#e7f2b3]"
                >
                  Become a Member
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/about"
                  className="inline-flex items-center gap-2 rounded-full border border-white/40 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-white/10"
                >
                  Explore 4-H
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2 — WHAT WE DO (Olive Green Surface + 4 Vertical Photo Tiles) */}
      <section className="bg-[#828D6C] text-white">
        <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#DCEB97]">
                Our Community
              </p>
              <h2 className="display-lg mt-2 font-semibold text-white">
                Where Learning Takes Root.
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-[#F5F4EE]/90 lg:col-span-5 lg:justify-self-end">
              Local chapters bring youth together around practical field education,
              stewardship, and shared community initiatives.
            </p>
          </div>

          <div className="mt-10 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4 md:grid md:grid-cols-2 md:overflow-visible md:pb-0 lg:grid-cols-4">
            {COMMUNITY_TILES.map((tile) => (
              <Link
                key={tile.title}
                href={tile.href}
                className="editorial-image-zoom group relative aspect-[3/4] w-[76vw] shrink-0 snap-start overflow-hidden rounded-2xl bg-[#172E23] sm:w-[46vw] md:w-auto"
              >
                <img
                  src={tile.image}
                  alt={tile.alt}
                  className={`h-full w-full object-cover ${tile.position}`}
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#172E23]/90 via-[#172E23]/25 to-transparent"
                />
                <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-xl font-semibold text-white">{tile.title}</h3>
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition-colors group-hover:bg-[#DCEB97] group-hover:text-[#172E23]">
                      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#F5F4EE]/85">
                    {tile.summary}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 3 — THE FOUR H'S (Expressive Interactive Typography) */}
      <section className="border-b border-[#172E23]/12 bg-[#F5F4EE]">
        <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
          <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#828D6C]">
                4-Core Programs &middot; Head, Heart, Hands, Health
              </p>
              <h2 className="mt-2 font-serif text-2xl italic text-[#172E23] sm:text-3xl">
                Four core programs guiding every Calapan chapter.
              </h2>
            </div>
            <p className="text-xs text-[#202520]/65">
              Select or hover a program to inspect its 4-H pillar
            </p>
          </div>

          <InteractiveFourHs />
        </div>
      </section>

      {/* SECTION 4 — UPCOMING EVENTS */}
      <section className="border-b border-[#172E23]/12 bg-white">
        <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 lg:py-20">
          <div className="flex flex-col justify-between gap-4 border-b border-[#172E23]/12 pb-6 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#828D6C]">
                Calendar
              </p>
              <h2 className="display-md mt-2 font-semibold text-[#172E23]">
                Upcoming Events
              </h2>
            </div>
            <Link
              href="/events"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#172E23]/20 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#172E23] hover:bg-[#F5F4EE]"
            >
              View Calendar
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {featuredEvent ? (
            <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
              <article className="flex flex-col justify-between rounded-2xl bg-[#F5F4EE] p-7 sm:p-9 lg:col-span-5">
                <div>
                  <span className="inline-block rounded-full bg-[#DCEB97] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#172E23]">
                    Highlighted &middot; {featuredEvent.category.replace("_", " ")}
                  </span>
                  <p className="mt-6 font-serif text-4xl text-[#172E23]">
                    {new Date(featuredEvent.eventDate).toLocaleDateString("en-US", {
                      month: "short",
                      day: "2-digit",
                    })}
                  </p>
                  <h3 className="mt-3 text-2xl font-semibold text-[#172E23]">
                    <Link href={`/events/${featuredEvent.slug}`} className="hover:underline">
                      {featuredEvent.title}
                    </Link>
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#202520]/80">
                    {featuredEvent.summary}
                  </p>
                </div>
                <div className="mt-6 flex items-center justify-between border-t border-[#172E23]/12 pt-4 text-xs text-[#202520]/75">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#172E23]" aria-hidden="true" />
                    {featuredEvent.location}, {featuredEvent.province}
                  </span>
                  <Link
                    href={`/events/${featuredEvent.slug}`}
                    className="font-semibold text-[#172E23] underline"
                  >
                    Details
                  </Link>
                </div>
              </article>

              <div className="divide-y divide-[#172E23]/12 border-t border-b border-[#172E23]/12 lg:col-span-7">
                {moreEvents.length > 0 ? (
                  moreEvents.map((ev) => (
                    <article
                      key={ev.id}
                      className="grid grid-cols-12 items-center gap-4 py-5"
                    >
                      <div className="col-span-3 sm:col-span-2">
                        <p className="text-xs font-semibold uppercase text-[#828D6C]">
                          {new Date(ev.eventDate).toLocaleDateString("en-US", {
                            month: "short",
                          })}
                        </p>
                        <p className="font-serif text-2xl text-[#172E23]">
                          {new Date(ev.eventDate).toLocaleDateString("en-US", {
                            day: "2-digit",
                          })}
                        </p>
                      </div>
                      <div className="col-span-7 sm:col-span-8">
                        <h3 className="text-base font-semibold text-[#172E23]">
                          <Link href={`/events/${ev.slug}`} className="hover:underline">
                            {ev.title}
                          </Link>
                        </h3>
                        <p className="text-xs text-[#202520]/65">
                          {ev.location}, {ev.province}
                        </p>
                      </div>
                      <div className="col-span-2 flex justify-end">
                        <Link
                          href={`/events/${ev.slug}`}
                          className="text-xs font-semibold text-[#172E23] underline"
                        >
                          View
                        </Link>
                      </div>
                    </article>
                  ))
                ) : (
                  <div className="py-8 text-sm text-[#202520]/65">
                    Additional scheduled events will appear here as chapters publish them.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl bg-[#F5F4EE] p-7 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3 text-sm text-[#202520]/80">
                <Calendar className="h-5 w-5 text-[#172E23]" aria-hidden="true" />
                <span>
                  No upcoming events are published yet. Scheduled workshops and field days
                  will appear here.
                </span>
              </div>
              <Link
                href="/events"
                className="text-xs font-semibold uppercase tracking-wider text-[#172E23] underline"
              >
                Explore Archive
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 5 — STORIES & ACTIVITIES (Magazine Editorial) */}
      <section className="border-b border-[#172E23]/12 bg-[#F5F4EE]">
        <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 lg:py-20">
          <div className="flex flex-col justify-between gap-4 border-b border-[#172E23]/12 pb-6 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#828D6C]">
                Stories &amp; Activities
              </p>
              <h2 className="display-md mt-2 font-semibold text-[#172E23]">
                From the Field
              </h2>
            </div>
            <Link
              href="/news"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#172E23]/20 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#172E23] hover:bg-[#A2AC8C]/20"
            >
              All Stories
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {latestArticles.length > 0 ? (
            <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
              <article className="lg:col-span-7">
                <div className="editorial-image-zoom overflow-hidden rounded-2xl border border-[#172E23]/12">
                  <img
                    src={latestArticles[0].imageUrl || SITE_MEDIA.communityHarvest.src}
                    alt={latestArticles[0].title}
                    className="aspect-[16/10] w-full object-cover"
                  />
                </div>
                <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C5A168]">
                  {latestArticles[0].category.replace("_", " ")}
                </p>
                <h3 className="mt-1.5 text-2xl font-semibold text-[#172E23]">
                  <Link href={`/news/${latestArticles[0].slug}`} className="hover:underline">
                    {latestArticles[0].title}
                  </Link>
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#202520]/80">
                  {latestArticles[0].excerpt}
                </p>
              </article>

              <div className="divide-y divide-[#172E23]/12 border-t border-b border-[#172E23]/12 lg:col-span-5">
                {latestArticles.slice(1).map((article) => (
                  <article key={article.id} className="py-6">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C5A168]">
                      {article.category.replace("_", " ")}
                    </span>
                    <h3 className="mt-1.5 text-lg font-semibold text-[#172E23]">
                      <Link href={`/news/${article.slug}`} className="hover:underline">
                        {article.title}
                      </Link>
                    </h3>
                    <p className="mt-2 text-sm text-[#202520]/75">{article.excerpt}</p>
                  </article>
                ))}
              </div>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              <div className="editorial-image-zoom overflow-hidden rounded-2xl lg:col-span-6">
                <img
                  src={SITE_MEDIA.communityHarvest.src}
                  alt={SITE_MEDIA.communityHarvest.alt}
                  className="aspect-[16/9] w-full object-cover"
                />
              </div>
              <div className="lg:col-span-6 lg:pl-6">
                <p className="font-serif text-2xl leading-relaxed text-[#172E23]">
                  Published stories, harvest notes, and chapter announcements will appear
                  here once released by editorial administrators.
                </p>
                <Link
                  href="/news"
                  className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#172E23] underline decoration-[#C5A168] underline-offset-4"
                >
                  Open News Archive
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 6 — EXPLORE OUR CHAPTERS & FARMS */}
      <section className="bg-[#172E23] text-[#F5F4EE]">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-10 lg:py-24">
          <Reveal className="lg:col-span-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#DCEB97]">
              Geographic Discovery
            </p>
            <h2 className="display-lg mt-3 font-semibold text-white">
              Explore Chapters &amp; Affiliated Farms.
            </h2>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-[#F5F4EE]/80">
              Search verified municipal chapters or browse partner farms, crops, and
              services on our interactive regional map.
            </p>

            <div className="mt-8 grid grid-cols-2 gap-4 border-t border-b border-[#F5F4EE]/15 py-6">
              <div>
                <p className="font-mono text-3xl font-semibold text-[#DCEB97]">
                  {activeChaptersCount}
                </p>
                <p className="mt-1 text-xs uppercase tracking-wider text-[#F5F4EE]/70">
                  Active Chapters
                </p>
              </div>
              <div>
                <p className="font-mono text-3xl font-semibold text-[#DCEB97]">
                  {publishedFarmsCount}
                </p>
                <p className="mt-1 text-xs uppercase tracking-wider text-[#F5F4EE]/70">
                  Listed Farms
                </p>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/chapters"
                className="inline-flex items-center gap-2 rounded-full bg-[#DCEB97] px-6 py-3 text-sm font-semibold text-[#172E23] hover:bg-[#e7f2b3]"
              >
                Chapter Directory
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/farms"
                className="inline-flex items-center gap-2 rounded-full border border-[#F5F4EE]/30 px-6 py-3 text-sm font-medium text-white hover:bg-white/10"
              >
                Interactive Farm Map
              </Link>
            </div>
          </Reveal>

          {/* Abstract Geographic Plot from Real Consented Coordinates */}
          <Reveal delayMs={90} className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-[#F5F4EE]/15 bg-[#202520]/40 p-6">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.16em] text-[#A2AC8C]">
                <span>Regional Coordinate Index</span>
                <span>{geoFarms.length} Mapped Locations</span>
              </div>
              <svg
                viewBox="0 0 400 240"
                className="mt-4 h-56 w-full rounded-xl bg-[#172E23]"
                role="img"
                aria-label="Abstract regional plot of published farm coordinates"
              >
                <g stroke="#A2AC8C" strokeOpacity="0.18" strokeWidth="1">
                  <line x1="0" y1="60" x2="400" y2="60" />
                  <line x1="0" y1="120" x2="400" y2="120" />
                  <line x1="0" y1="180" x2="400" y2="180" />
                  <line x1="100" y1="0" x2="100" y2="240" />
                  <line x1="200" y1="0" x2="200" y2="240" />
                  <line x1="300" y1="0" x2="300" y2="240" />
                </g>
                {geoFarms
                  .filter((f) => f.lat != null && f.lng != null)
                  .map((f) => {
                    const x = Math.min(380, Math.max(20, ((f.lng! - 116) / 11) * 360 + 20));
                    const y = Math.min(220, Math.max(20, (1 - (f.lat! - 4.5) / 16.5) * 200 + 20));
                    return (
                      <circle
                        key={f.id}
                        cx={x}
                        cy={y}
                        r="5"
                        fill="#DCEB97"
                        stroke="#172E23"
                        strokeWidth="1.5"
                      />
                    );
                  })}
              </svg>
              <p className="mt-3 text-xs text-[#F5F4EE]/65">
                {geoFarms.length === 0
                  ? "Approved farm coordinates appear on the interactive directory map once published."
                  : "Showing consented approximate farm coordinates."}
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* SECTION 7 — MEMBERSHIP CTA */}
      <section className="bg-[#F5F4EE]">
        <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
          <div className="rounded-3xl border border-[#172E23]/12 bg-white p-8 sm:p-12 lg:flex lg:items-center lg:justify-between lg:p-16">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#828D6C]">
                Accountless Membership
              </p>
              <h2 className="display-lg mt-2 font-semibold text-[#172E23]">
                Your Journey Starts Here.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#202520]/80 sm:text-base">
                Register without creating a conventional username or password. After
                administrative review and approval, you will receive your official 4-H
                Membership ID and can access your Digital Membership ID anytime via email
                verification.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap gap-3 lg:mt-0">
              <Link
                href="/membership/register"
                className="inline-flex items-center gap-2 rounded-full bg-[#172E23] px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#202520]"
              >
                Join the 4H Community
                <ArrowUpRight className="h-4 w-4 text-[#DCEB97]" aria-hidden="true" />
              </Link>
              <Link
                href="/membership/digital-id"
                className="inline-flex items-center rounded-full border border-[#172E23]/25 px-6 py-3.5 text-sm font-medium text-[#172E23] transition-colors hover:bg-[#F5F4EE]"
              >
                Retrieve Digital ID
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
