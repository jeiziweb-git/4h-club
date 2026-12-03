import crypto from "crypto";
import { and, asc, eq, ilike, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  getPublicDirectoryEligibilityStatus,
  isEligibleForPublicDirectory,
  tokenizeDirectoryQuery,
} from "@/lib/public-directory-eligibility";

export { getPublicDirectoryEligibilityStatus, isEligibleForPublicDirectory };

export interface PublicDirectoryChapter {
  name: string;
  slug: string;
}

export interface PublicDirectoryOfficerPosition {
  title: string;
  termLabel: string | null;
}

export interface PublicDirectoryFarmAffiliation {
  name: string;
  slug: string;
  relationshipType: string;
  publicLocationLabel: string;
}

export interface PublicDirectoryMemberProfile {
  slug: string;
  fullName: string;
  verifiedMember: true;
  chapter: PublicDirectoryChapter | null;
  officerPosition: PublicDirectoryOfficerPosition | null;
  farms: PublicDirectoryFarmAffiliation[];
}

export function generateOpaqueDirectorySlug(): string {
  return `m-${crypto.randomBytes(6).toString("hex")}`;
}

type DbOrTx = Pick<Awaited<ReturnType<typeof getDb>>, "select">;

export async function generateUniqueOpaqueDirectorySlug(
  dbOrTx: DbOrTx
): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = generateOpaqueDirectorySlug();
    const existing = await dbOrTx
      .select({ id: schema.members.id })
      .from(schema.members)
      .where(eq(schema.members.publicDirectorySlug, candidate))
      .limit(1);
    if (existing.length === 0) {
      return candidate;
    }
  }
  throw new Error("Unable to allocate a unique public directory slug.");
}

function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

async function hydratePublicProfiles(
  eligibleMembers: Array<{
    id: number;
    fullName: string;
    chapterId: number | null;
    publicDirectorySlug: string | null;
  }>
): Promise<PublicDirectoryMemberProfile[]> {
  if (eligibleMembers.length === 0) return [];

  const db = await getDb();
  const memberIds = eligibleMembers.map((m) => m.id);
  const chapterIds = Array.from(
    new Set(
      eligibleMembers
        .map((m) => m.chapterId)
        .filter((id): id is number => Boolean(id))
    )
  );

  const [chapterRows, officerRows, farmRows] = await Promise.all([
    chapterIds.length > 0
      ? db
          .select({
            id: schema.chapters.id,
            name: schema.chapters.name,
            slug: schema.chapters.slug,
            status: schema.chapters.status,
          })
          .from(schema.chapters)
          .where(inArray(schema.chapters.id, chapterIds))
      : Promise.resolve([]),
    db
      .select({
        memberId: schema.organizationOfficerAssignments.memberId,
        title: schema.organizationPositions.title,
        termLabel: schema.organizationOfficerAssignments.termLabel,
      })
      .from(schema.organizationOfficerAssignments)
      .innerJoin(
        schema.organizationPositions,
        eq(schema.organizationOfficerAssignments.positionId, schema.organizationPositions.id)
      )
      .innerJoin(
        schema.organizationCharts,
        eq(schema.organizationPositions.chartId, schema.organizationCharts.id)
      )
      .where(
        and(
          inArray(schema.organizationOfficerAssignments.memberId, memberIds),
          eq(schema.organizationOfficerAssignments.status, "active"),
          eq(schema.organizationOfficerAssignments.publicConsent, true),
          eq(schema.organizationPositions.isActive, true),
          eq(schema.organizationCharts.status, "published")
        )
      ),
    db
      .select({
        memberId: schema.farmMemberLinks.memberId,
        relationshipType: schema.farmMemberLinks.relationshipType,
        farmName: schema.farms.name,
        farmSlug: schema.farms.slug,
        publicLocationLabel: schema.farms.publicLocationLabel,
      })
      .from(schema.farmMemberLinks)
      .innerJoin(schema.farms, eq(schema.farmMemberLinks.farmId, schema.farms.id))
      .where(
        and(
          inArray(schema.farmMemberLinks.memberId, memberIds),
          eq(schema.farms.isPublished, true),
          eq(schema.farmMemberLinks.isVerified, true),
          eq(schema.farmMemberLinks.publicConsent, true)
        )
      )
      .orderBy(asc(schema.farms.name)),
  ]);

  const chapterById = new Map<number, PublicDirectoryChapter>();
  for (const ch of chapterRows) {
    if (ch.status === "active") {
      chapterById.set(ch.id, { name: ch.name, slug: ch.slug });
    }
  }

  const officerByMemberId = new Map<number, PublicDirectoryOfficerPosition>();
  for (const off of officerRows) {
    if (!officerByMemberId.has(off.memberId)) {
      officerByMemberId.set(off.memberId, {
        title: off.title,
        termLabel: off.termLabel,
      });
    }
  }

  const farmsByMemberId = new Map<number, PublicDirectoryFarmAffiliation[]>();
  for (const f of farmRows) {
    const list = farmsByMemberId.get(f.memberId) ?? [];
    list.push({
      name: f.farmName,
      slug: f.farmSlug,
      relationshipType: f.relationshipType,
      publicLocationLabel: f.publicLocationLabel,
    });
    farmsByMemberId.set(f.memberId, list);
  }

  return eligibleMembers.map((m) => ({
    slug: m.publicDirectorySlug!,
    fullName: m.fullName,
    verifiedMember: true as const,
    chapter: m.chapterId ? chapterById.get(m.chapterId) ?? null : null,
    officerPosition: officerByMemberId.get(m.id) ?? null,
    farms: farmsByMemberId.get(m.id) ?? [],
  }));
}

export async function searchPublicMemberDirectory({
  query,
  page = 1,
  pageSize = 12,
}: {
  query: string;
  page?: number;
  pageSize?: number;
}): Promise<{
  items: PublicDirectoryMemberProfile[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const normalizedQuery = query.trim().replace(/\s+/g, " ");
  const tokens = tokenizeDirectoryQuery(normalizedQuery);
  if (normalizedQuery.length < 2 || tokens.length === 0) {
    return { items: [], total: 0, page: 1, pageSize };
  }

  const tokenConditions = tokens.map((token) => {
    const pattern = `%${escapeIlikePattern(token)}%`;
    return or(
      ilike(schema.members.fullName, pattern),
      ilike(schema.members.firstName, pattern),
      ilike(schema.members.middleName, pattern),
      ilike(schema.members.lastName, pattern)
    );
  });

  const db = await getDb();
  const candidates = await db
    .select({
      id: schema.members.id,
      fullName: schema.members.fullName,
      birthDate: schema.members.birthDate,
      chapterId: schema.members.chapterId,
      approvalStatus: schema.members.approvalStatus,
      isRevoked: schema.members.isRevoked,
      isArchived: schema.members.isArchived,
      publicDirectoryConsent: schema.members.publicDirectoryConsent,
      publicDirectoryConsentAt: schema.members.publicDirectoryConsentAt,
      publicDirectoryConsentSource: schema.members.publicDirectoryConsentSource,
      publicDirectoryConsentBasis: schema.members.publicDirectoryConsentBasis,
      publicDirectoryWithdrawnAt: schema.members.publicDirectoryWithdrawnAt,
      publicDirectorySuppressed: schema.members.publicDirectorySuppressed,
      publicDirectorySlug: schema.members.publicDirectorySlug,
    })
    .from(schema.members)
    .where(
      and(
        eq(schema.members.approvalStatus, "approved"),
        eq(schema.members.isRevoked, false),
        eq(schema.members.isArchived, false),
        eq(schema.members.publicDirectoryConsent, true),
        isNotNull(schema.members.publicDirectoryConsentAt),
        or(
          isNotNull(schema.members.publicDirectoryConsentSource),
          isNotNull(schema.members.publicDirectoryConsentBasis)
        ),
        isNull(schema.members.publicDirectoryWithdrawnAt),
        eq(schema.members.publicDirectorySuppressed, false),
        isNotNull(schema.members.publicDirectorySlug),
        ...tokenConditions
      )
    )
    .orderBy(asc(schema.members.fullName), asc(schema.members.id));

  // Enforce adult-only (18+) rule strictly on the server
  const eligible = candidates.filter((c) => isEligibleForPublicDirectory(c));
  const total = eligible.length;
  const safePage = Math.max(1, page);
  const start = (safePage - 1) * pageSize;
  const pageSlice = eligible.slice(start, start + pageSize);

  const items = await hydratePublicProfiles(pageSlice);
  return { items, total, page: safePage, pageSize };
}

export async function getPublicMemberProfileBySlug(
  slug: string
): Promise<PublicDirectoryMemberProfile | null> {
  const cleaned = slug.trim();
  if (!/^m-[a-f0-9]{12}$/.test(cleaned)) {
    return null;
  }

  const db = await getDb();
  const [candidate] = await db
    .select({
      id: schema.members.id,
      fullName: schema.members.fullName,
      birthDate: schema.members.birthDate,
      chapterId: schema.members.chapterId,
      approvalStatus: schema.members.approvalStatus,
      isRevoked: schema.members.isRevoked,
      isArchived: schema.members.isArchived,
      publicDirectoryConsent: schema.members.publicDirectoryConsent,
      publicDirectoryConsentAt: schema.members.publicDirectoryConsentAt,
      publicDirectoryConsentSource: schema.members.publicDirectoryConsentSource,
      publicDirectoryConsentBasis: schema.members.publicDirectoryConsentBasis,
      publicDirectoryWithdrawnAt: schema.members.publicDirectoryWithdrawnAt,
      publicDirectorySuppressed: schema.members.publicDirectorySuppressed,
      publicDirectorySlug: schema.members.publicDirectorySlug,
    })
    .from(schema.members)
    .where(eq(schema.members.publicDirectorySlug, cleaned))
    .limit(1);

  if (!candidate || !isEligibleForPublicDirectory(candidate)) {
    return null;
  }

  const [profile] = await hydratePublicProfiles([candidate]);
  return profile ?? null;
}
