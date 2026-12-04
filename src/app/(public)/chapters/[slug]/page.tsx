import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ArrowLeft, Mail, MapPin, Phone, User } from "lucide-react";
import { getDb, schema } from "@/db";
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
    const chapter = await db.query.chapters.findFirst({
      where: (c) => and(eq(c.slug, slug), eq(c.status, "active")),
    });
    if (!chapter) {
      return buildPageMetadata({
        title: "Chapter Not Found",
        description: "The requested 4-H chapter could not be found.",
        path: `/chapters/${slug}`,
        noIndex: true,
      });
    }
    const summary = chapter.description.trim().slice(0, 155);
    return buildPageMetadata({
      title: `${chapter.name} Chapter`,
      description:
        summary ||
        `Official 4-H Club Calapan City Federation chapter in ${chapter.municipality}.`,
      path: `/chapters/${chapter.slug}`,
    });
  } catch {
    return buildPageMetadata({
      title: "Chapter Directory",
      description: "4-H Club Calapan City Federation barangay chapter.",
      path: `/chapters/${slug}`,
    });
  }
}

export default async function ChapterDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const db = await getDb();
  const chapter = await db.query.chapters.findFirst({
    where: (c) => and(eq(c.slug, slug), eq(c.status, "active")),
  });

  if (!chapter) {
    notFound();
  }

  const chapterFarms = await db
    .select({
      id: schema.farms.id,
      slug: schema.farms.slug,
      name: schema.farms.name,
      publicLocationLabel: schema.farms.publicLocationLabel,
    })
    .from(schema.farms)
    .where(and(eq(schema.farms.chapterId, chapter.id), eq(schema.farms.isPublished, true)));

  return (
    <div className="bg-[#F7F6F0]">
      <div className="mx-auto max-w-[1000px] px-4 py-12 sm:px-6 lg:px-8">
        <Link
          href="/chapters"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#18382B] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Chapter Directory
        </Link>

        <div className="mt-8 rounded-sm border border-[#18382B]/15 bg-white p-6 sm:p-10">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#738269]">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            {chapter.barangay ? `${chapter.barangay}, ` : ""}
            {chapter.municipality}, {chapter.province}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#18382B]">
            {chapter.name}
          </h1>

          <p className="mt-5 whitespace-pre-line text-sm leading-relaxed text-[#202923]/85">
            {chapter.description}
          </p>

          <div className="mt-8 grid grid-cols-1 gap-4 border-t border-[#18382B]/15 pt-6 text-sm sm:grid-cols-3">
            {chapter.coordinatorName && (
              <div className="flex items-start gap-2.5">
                <User className="mt-0.5 h-4 w-4 text-[#18382B]" aria-hidden="true" />
                <div>
                  <p className="text-xs uppercase tracking-wider text-[#738269]">Coordinator</p>
                  <p className="font-medium text-[#18382B]">{chapter.coordinatorName}</p>
                </div>
              </div>
            )}
            {chapter.contactEmail && (
              <div className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 text-[#18382B]" aria-hidden="true" />
                <div>
                  <p className="text-xs uppercase tracking-wider text-[#738269]">Email</p>
                  <p className="font-medium text-[#18382B]">{chapter.contactEmail}</p>
                </div>
              </div>
            )}
            {chapter.contactPhone && (
              <div className="flex items-start gap-2.5">
                <Phone className="mt-0.5 h-4 w-4 text-[#18382B]" aria-hidden="true" />
                <div>
                  <p className="text-xs uppercase tracking-wider text-[#738269]">Phone</p>
                  <p className="font-medium text-[#18382B]">{chapter.contactPhone}</p>
                </div>
              </div>
            )}
          </div>

          {chapterFarms.length > 0 && (
            <div className="mt-8 border-t border-[#18382B]/15 pt-6">
              <h2 className="text-base font-semibold text-[#18382B]">
                Affiliated Farms in Directory
              </h2>
              <ul className="mt-3 divide-y divide-[#18382B]/10">
                {chapterFarms.map((farm) => (
                  <li key={farm.id} className="flex items-center justify-between py-2.5 text-sm">
                    <Link
                      href={`/farms/${farm.slug}`}
                      className="font-medium text-[#18382B] hover:underline"
                    >
                      {farm.name}
                    </Link>
                    <span className="text-xs text-[#738269]">{farm.publicLocationLabel}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
