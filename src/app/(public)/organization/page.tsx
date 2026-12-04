import { Suspense } from "react";
import { and, asc, eq, inArray, isNull, notLike } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { mediaUrlForKey } from "@/lib/media-storage";
import { calculateAgeFromBirthDate } from "@/lib/validation";
import { PublicOrgChartClient } from "./PublicOrgChartClient";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = buildPageMetadata({
  title: "Organizational Chart",
  description:
    "View published organizational charts for the 4-H Club Calapan City Federation and its barangay chapters.",
  path: "/organization",
});

export default async function OrganizationPage() {
  const db = await getDb();

  const chapters = await db
    .select({
      id: schema.chapters.id,
      name: schema.chapters.name,
      slug: schema.chapters.slug,
      barangay: schema.chapters.barangay,
      municipality: schema.chapters.municipality,
    })
    .from(schema.chapters)
    .where(and(eq(schema.chapters.status, "active"), notLike(schema.chapters.slug, "demo-%")))
    .orderBy(asc(schema.chapters.name));

  const [fedChart] = await db
    .select()
    .from(schema.organizationCharts)
    .where(
      and(
        eq(schema.organizationCharts.scopeType, "federation"),
        isNull(schema.organizationCharts.chapterId),
        eq(schema.organizationCharts.status, "published")
      )
    )
    .limit(1);

  let initialPositions: Array<{
    id: number;
    title: string;
    parentPositionId: number | null;
    displayOrder: number;
    officerName: string | null;
    officerPhotoUrl: string | null;
    termLabel: string | null;
    startDate: string | null;
  }> = [];

  if (fedChart) {
    const posRows = await db
      .select({
        id: schema.organizationPositions.id,
        title: schema.organizationPositions.title,
        parentPositionId: schema.organizationPositions.parentPositionId,
        displayOrder: schema.organizationPositions.displayOrder,
      })
      .from(schema.organizationPositions)
      .where(
        and(
          eq(schema.organizationPositions.chartId, fedChart.id),
          eq(schema.organizationPositions.isActive, true)
        )
      )
      .orderBy(
        asc(schema.organizationPositions.displayOrder),
        asc(schema.organizationPositions.id)
      );

    const posIds = posRows.map((p) => p.id);
    const activeMap = new Map<
      number,
      {
        officerName: string;
        officerPhotoUrl: string | null;
        termLabel: string | null;
        startDate: string;
      }
    >();

    if (posIds.length > 0) {
      const assignments = await db
        .select({
          positionId: schema.organizationOfficerAssignments.positionId,
          startDate: schema.organizationOfficerAssignments.startDate,
          termLabel: schema.organizationOfficerAssignments.termLabel,
          publicConsent: schema.organizationOfficerAssignments.publicConsent,
          fullName: schema.members.fullName,
          birthDate: schema.members.birthDate,
          approvalStatus: schema.members.approvalStatus,
          isRevoked: schema.members.isRevoked,
          isArchived: schema.members.isArchived,
          profileImageKey: schema.members.profileImageKey,
          photoPublicConsent: schema.members.photoPublicConsent,
        })
        .from(schema.organizationOfficerAssignments)
        .innerJoin(
          schema.members,
          eq(schema.organizationOfficerAssignments.memberId, schema.members.id)
        )
        .where(
          and(
            inArray(schema.organizationOfficerAssignments.positionId, posIds),
            eq(schema.organizationOfficerAssignments.status, "active")
          )
        );

      for (const a of assignments) {
        if (a.approvalStatus !== "approved" || a.isRevoked || a.isArchived) continue;
        const age = calculateAgeFromBirthDate(a.birthDate);
        const isMinor = age !== null && age < 18;
        const officerName =
          a.publicConsent && !isMinor
            ? a.fullName
            : isMinor
              ? "Youth Officer (Protected)"
              : "Assigned Officer";
        activeMap.set(a.positionId, {
          officerName,
          officerPhotoUrl:
            a.publicConsent && a.photoPublicConsent && !isMinor
              ? mediaUrlForKey(a.profileImageKey)
              : null,
          termLabel: a.termLabel,
          startDate: a.startDate,
        });
      }
    }

    initialPositions = posRows.map((p) => {
      const active = activeMap.get(p.id) ?? null;
      return {
        ...p,
        officerName: active?.officerName ?? null,
        officerPhotoUrl: active?.officerPhotoUrl ?? null,
        termLabel: active?.termLabel ?? null,
        startDate: active?.startDate ?? null,
      };
    });
  }

  return (
    <div className="bg-[#F6F5F0] text-[#17231D]">
      <div className="mx-auto max-w-[1440px] px-4 pt-10 pb-16 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-6 border-b border-[#17231D]/15 pb-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#163B2B]">
              4-H Club Calapan City Federation
            </p>
            <h1 className="display-lg mt-2 font-semibold text-[#17231D]">
              Organizational Structure
            </h1>
          </div>
          <p className="text-sm leading-relaxed text-[#17231D]/75 lg:col-span-6">
            Explore published organizational charts for the federation and its active
            barangay chapters in Calapan City, Oriental Mindoro.
          </p>
        </div>

        <div className="mt-8">
          <Suspense
            fallback={
              <div className="rounded-2xl border border-[#172E23]/12 bg-white p-12 text-center text-sm text-[#828D6C]">
                Loading organizational chart...
              </div>
            }
          >
            <PublicOrgChartClient
              initialData={{
                published: Boolean(fedChart),
                chart: fedChart
                  ? {
                      id: fedChart.id,
                      title: fedChart.title,
                      scopeType: fedChart.scopeType,
                      chapterId: fedChart.chapterId,
                      updatedAt: fedChart.updatedAt.toISOString(),
                    }
                  : null,
                positions: initialPositions,
                chapters,
              }}
            />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
