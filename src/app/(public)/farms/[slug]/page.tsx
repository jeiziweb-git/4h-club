import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq } from "drizzle-orm";
import { ArrowLeft, Building2, MapPin, Phone, User } from "lucide-react";
import { getDb, schema } from "@/db";
import { mediaUrlForKey } from "@/lib/media-storage";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const db = await getDb();
    const farm = await db.query.farms.findFirst({
      where: (f) => and(eq(f.slug, slug), eq(f.isPublished, true)),
    });
    if (!farm) {
      return buildPageMetadata({
        title: "Farm Not Found",
        description: "The requested 4-H affiliated farm could not be found.",
        path: `/farms/${slug}`,
        noIndex: true,
      });
    }
    const summary = farm.description.trim().slice(0, 155);
    return buildPageMetadata({
      title: farm.name,
      description:
        summary ||
        `4-H Club Calapan City Federation affiliated farm in ${farm.municipality}.`,
      path: `/farms/${farm.slug}`,
      image: farm.imageUrl
        ? { url: farm.imageUrl, alt: farm.name }
        : undefined,
    });
  } catch {
    return buildPageMetadata({
      title: "Farm Directory",
      description: "4-H Club Calapan City Federation affiliated farm.",
      path: `/farms/${slug}`,
    });
  }
}

export default async function FarmDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const db = await getDb();
  const farm = await db.query.farms.findFirst({
    where: (f) => and(eq(f.slug, slug), eq(f.isPublished, true)),
  });

  if (!farm) {
    notFound();
  }

  const [images, chapterRows] = await Promise.all([
    db
      .select()
      .from(schema.farmImages)
      .where(eq(schema.farmImages.farmId, farm.id))
      .orderBy(
        desc(schema.farmImages.isCover),
        asc(schema.farmImages.displayOrder),
        asc(schema.farmImages.id)
      ),
    farm.chapterId
      ? db
          .select({ name: schema.chapters.name, slug: schema.chapters.slug })
          .from(schema.chapters)
          .where(eq(schema.chapters.id, farm.chapterId))
          .limit(1)
      : Promise.resolve([]),
  ]);

  const gallery = images
    .map((img) => ({
      id: img.id,
      url: mediaUrlForKey(img.imageKey),
      caption: img.caption,
      isCover: img.isCover,
    }))
    .filter((img): img is { id: number; url: string; caption: string | null; isCover: boolean } =>
      Boolean(img.url)
    );

  const coverUrl = gallery[0]?.url || farm.imageUrl;
  const chapter = chapterRows[0] ?? null;

  return (
    <div className="bg-[#F7F6F0]">
      <div className="mx-auto max-w-[1000px] px-4 py-12 sm:px-6 lg:px-8">
        <Link
          href="/farms"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#18382B] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Farm Directory
        </Link>

        <article className="mt-8 overflow-hidden rounded-2xl border border-[#18382B]/15 bg-white">
          {coverUrl && (
            <div className="aspect-[16/7] w-full overflow-hidden bg-[#F5F4EE]">
              {/* eslint-disable-next-line @next/next/no-img-element -- Published farm cover */}
              <img
                src={coverUrl}
                alt={farm.name}
                className="h-full w-full object-cover"
              />
            </div>
          )}

          <div className="p-6 sm:p-10">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#738269]">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              {farm.publicLocationLabel}
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#18382B]">
              {farm.name}
            </h1>

            <div className="mt-4 flex flex-wrap gap-6 border-t border-b border-[#18382B]/15 py-4 text-sm text-[#202923]/80">
              <span className="inline-flex items-center gap-2">
                <User className="h-4 w-4 text-[#18382B]" aria-hidden="true" />
                Steward: {farm.ownerDisplayName}
              </span>
              {chapter && (
                <Link
                  href={`/chapters/${chapter.slug}`}
                  className="inline-flex items-center gap-2 text-[#18382B] hover:underline"
                >
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                  {chapter.name}
                </Link>
              )}
              {farm.publicContact && (
                <span className="inline-flex items-center gap-2">
                  <Phone className="h-4 w-4 text-[#18382B]" aria-hidden="true" />
                  {farm.publicContact}
                </span>
              )}
            </div>

            <p className="mt-6 whitespace-pre-line text-sm leading-relaxed text-[#202923]/85">
              {farm.description}
            </p>

            {gallery.length > 1 && (
              <div className="mt-8 border-t border-[#18382B]/15 pt-6">
                <h2 className="text-base font-semibold text-[#18382B]">Farm Photo Gallery</h2>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {gallery.map((img) => (
                    <figure
                      key={img.id}
                      className="overflow-hidden rounded-xl border border-[#18382B]/15 bg-[#F7F6F0]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- Published farm gallery */}
                      <img
                        src={img.url}
                        alt={img.caption || farm.name}
                        className="h-44 w-full object-cover"
                      />
                      {img.caption && (
                        <figcaption className="px-3 py-2 text-xs text-[#202923]/80">
                          {img.caption}
                        </figcaption>
                      )}
                    </figure>
                  ))}
                </div>
              </div>
            )}

            {farm.offerings && farm.offerings.length > 0 && (
              <div className="mt-8 border-t border-[#18382B]/15 pt-6">
                <h2 className="text-base font-semibold text-[#18382B]">
                  Agricultural Products &amp; Services
                </h2>
                <div className="mt-4 divide-y divide-[#18382B]/10 border border-[#18382B]/15">
                  {farm.offerings.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex flex-col justify-between gap-2 p-4 text-sm sm:flex-row sm:items-center"
                    >
                      <div>
                        <p className="font-medium text-[#18382B]">{item.name}</p>
                        {item.notes && <p className="text-xs text-[#738269]">{item.notes}</p>}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-[#738269]">
                        <span className="rounded-sm border border-[#18382B]/15 bg-[#F7F6F0] px-2 py-0.5 text-[#18382B]">
                          {item.category}
                        </span>
                        {item.seasonality && <span>{item.seasonality}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </article>
      </div>
    </div>
  );
}
