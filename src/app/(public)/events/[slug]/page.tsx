import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ArrowLeft, Calendar, MapPin } from "lucide-react";
import { getDb } from "@/db";
import { PublicPhotoGallery } from "@/components/PublicPhotoGallery";
import { listContentImages } from "@/lib/content-images";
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
    const event = await db.query.events.findFirst({
      where: (e) => and(eq(e.slug, slug), eq(e.isPublished, true)),
    });
    if (!event) {
      return buildPageMetadata({
        title: "Event Not Found",
        description: "The requested 4-H event could not be found.",
        path: `/events/${slug}`,
        noIndex: true,
      });
    }
    const images = await listContentImages("events", event.id);
    const coverImage = images.find((img) => img.isCover) ?? images[0] ?? null;
    const ogImageUrl = coverImage?.url || event.imageUrl || null;
    const ogImageAlt = coverImage?.altText || event.title;
    const summary = event.description.trim().slice(0, 155);
    return buildPageMetadata({
      title: event.title,
      description:
        summary || "Official event of the 4-H Club Calapan City Federation.",
      path: `/events/${event.slug}`,
      image: ogImageUrl
        ? { url: ogImageUrl, alt: ogImageAlt }
        : undefined,
    });
  } catch {
    return buildPageMetadata({
      title: "Events Calendar",
      description: "4-H Club Calapan City Federation event.",
      path: `/events/${slug}`,
    });
  }
}

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const db = await getDb();
  const event = await db.query.events.findFirst({
    where: (e) => and(eq(e.slug, slug), eq(e.isPublished, true)),
  });

  if (!event) {
    notFound();
  }

  const images = await listContentImages("events", event.id);
  const coverImage = images.find((img) => img.isCover) ?? images[0] ?? null;
  const coverUrl = coverImage?.url || event.imageUrl || null;
  const coverAlt = coverImage?.altText || event.title;
  const galleryPhotos = images
    .filter((img) => img.url && img.id !== coverImage?.id && img.url !== coverUrl)
    .map((img, idx) => ({
      id: img.id,
      url: img.url as string,
      alt: img.altText || `${event.title} — photo ${idx + 2}`,
      caption: img.caption,
    }));

  return (
    <div className="bg-[#F7F6F0]">
      <div className="mx-auto max-w-[900px] px-4 py-12 sm:px-6 lg:px-8">
        <Link
          href="/events"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#18382B] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Events Calendar
        </Link>

        <article className="mt-8 rounded-sm border border-[#18382B]/15 bg-white p-6 sm:p-10">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#BD9455]">
            {event.category.replace("_", " ")}
          </span>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#18382B] sm:text-4xl">
            {event.title}
          </h1>

          <div className="mt-5 flex flex-wrap gap-6 border-t border-b border-[#18382B]/15 py-4 text-sm text-[#202923]/80">
            <span className="inline-flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#18382B]" aria-hidden="true" />
              {new Date(event.eventDate).toLocaleDateString("en-US", {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </span>
            <span className="inline-flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#18382B]" aria-hidden="true" />
              {event.location}, {event.province}
            </span>
          </div>

          {coverUrl && (
            <figure className="mt-6">
              <img
                src={coverUrl}
                alt={coverAlt}
                className="aspect-[16/9] w-full rounded-sm border border-[#18382B]/15 object-cover"
              />
              {coverImage?.caption && (
                <figcaption className="mt-2 text-xs text-[#738269]">
                  {coverImage.caption}
                </figcaption>
              )}
            </figure>
          )}

          <p className="mt-6 font-serif text-lg leading-relaxed text-[#202923]">
            {event.summary}
          </p>

          <div className="mt-6 whitespace-pre-line text-sm leading-relaxed text-[#202923]/85">
            {event.description}
          </div>

          <PublicPhotoGallery photos={galleryPhotos} heading="Event Photos" />
        </article>
      </div>
    </div>
  );
}
