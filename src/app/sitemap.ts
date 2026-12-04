import type { MetadataRoute } from "next";
import { and, desc, eq, notLike } from "drizzle-orm";
import { getDb, logDatabaseError, schema } from "@/db";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";

const STATIC_PUBLIC_ROUTES: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}> = [
  { path: "/", changeFrequency: "weekly", priority: 1.0 },
  { path: "/about", changeFrequency: "monthly", priority: 0.9 },
  { path: "/chapters", changeFrequency: "weekly", priority: 0.85 },
  { path: "/events", changeFrequency: "weekly", priority: 0.85 },
  { path: "/news", changeFrequency: "weekly", priority: 0.85 },
  { path: "/farms", changeFrequency: "weekly", priority: 0.8 },
  { path: "/organization", changeFrequency: "monthly", priority: 0.75 },
  { path: "/resources", changeFrequency: "monthly", priority: 0.7 },
  { path: "/contact", changeFrequency: "yearly", priority: 0.65 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = STATIC_PUBLIC_ROUTES.map((route) => ({
    url: `${SITE_URL}${route.path}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  try {
    const db = await getDb();
    const isProd = process.env.NODE_ENV === "production";

    const [chapterRows, eventRows, articleRows, farmRows] = await Promise.all([
      db
        .select({ slug: schema.chapters.slug, updatedAt: schema.chapters.updatedAt })
        .from(schema.chapters)
        .where(
          and(
            eq(schema.chapters.status, "active"),
            notLike(schema.chapters.slug, "demo-%")
          )
        ),
      db
        .select({ slug: schema.events.slug, updatedAt: schema.events.updatedAt })
        .from(schema.events)
        .where(eq(schema.events.isPublished, true))
        .orderBy(desc(schema.events.eventDate)),
      db
        .select({
          slug: schema.articles.slug,
          updatedAt: schema.articles.updatedAt,
          publishedAt: schema.articles.publishedAt,
        })
        .from(schema.articles)
        .where(eq(schema.articles.isPublished, true))
        .orderBy(desc(schema.articles.publishedAt)),
      db
        .select({ slug: schema.farms.slug, updatedAt: schema.farms.updatedAt })
        .from(schema.farms)
        .where(
          isProd
            ? and(
                eq(schema.farms.isPublished, true),
                notLike(schema.farms.slug, "demo-%")
              )
            : eq(schema.farms.isPublished, true)
        ),
    ]);

    for (const ch of chapterRows) {
      entries.push({
        url: `${SITE_URL}/chapters/${ch.slug}`,
        lastModified: ch.updatedAt ?? now,
        changeFrequency: "monthly",
        priority: 0.7,
      });
    }

    for (const ev of eventRows) {
      entries.push({
        url: `${SITE_URL}/events/${ev.slug}`,
        lastModified: ev.updatedAt ?? now,
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }

    for (const art of articleRows) {
      entries.push({
        url: `${SITE_URL}/news/${art.slug}`,
        lastModified: art.updatedAt ?? art.publishedAt ?? now,
        changeFrequency: "monthly",
        priority: 0.7,
      });
    }

    for (const farm of farmRows) {
      entries.push({
        url: `${SITE_URL}/farms/${farm.slug}`,
        lastModified: farm.updatedAt ?? now,
        changeFrequency: "monthly",
        priority: 0.65,
      });
    }
  } catch (err) {
    logDatabaseError("sitemap", err);
  }

  return entries;
}
