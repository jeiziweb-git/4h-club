import { NextResponse } from "next/server";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdminSession } from "@/lib/auth";

export async function GET() {
  try {
    const admin = await requireAdminSession();
    const db = await getDb();

    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
    thirtyDaysAgo.setHours(0, 0, 0, 0);

    const [
      totalMembers,
      pendingMembers,
      approvedMembers,
      declinedMembers,
      revokedMembers,
      archivedMembers,
      unresolvedFlagsCount,
      unverifiedCount,
      publishedEvents,
      publishedArticles,
      activeChapters,
      publishedFarms,
      recentRegistrations,
      pendingOrFlaggedMembers,
      pendingFlagRows,
      upcomingEvents,
      recentArticles,
      recentEvents,
      recentChapters,
      recentFarms,
      recentAudit,
      adminRows,
    ] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(schema.members),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.members)
        .where(
          and(
            eq(schema.members.approvalStatus, "pending"),
            eq(schema.members.isRevoked, false),
            eq(schema.members.isArchived, false)
          )
        ),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.members)
        .where(
          and(
            eq(schema.members.approvalStatus, "approved"),
            eq(schema.members.isRevoked, false),
            eq(schema.members.isArchived, false)
          )
        ),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.members)
        .where(
          and(
            eq(schema.members.approvalStatus, "declined"),
            eq(schema.members.isRevoked, false),
            eq(schema.members.isArchived, false)
          )
        ),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.members)
        .where(eq(schema.members.isRevoked, true)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.members)
        .where(eq(schema.members.isArchived, true)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.duplicateFlags)
        .where(eq(schema.duplicateFlags.reviewStatus, "pending")),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.members)
        .where(
          and(
            eq(schema.members.verificationStatus, "unverified"),
            eq(schema.members.isRevoked, false),
            eq(schema.members.isArchived, false)
          )
        ),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.events)
        .where(eq(schema.events.isPublished, true)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.articles)
        .where(eq(schema.articles.isPublished, true)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.chapters)
        .where(eq(schema.chapters.status, "active")),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.farms)
        .where(eq(schema.farms.isPublished, true)),
      db
        .select({ createdAt: schema.members.createdAt })
        .from(schema.members)
        .where(gte(schema.members.createdAt, thirtyDaysAgo)),
      db
        .select({
          id: schema.members.id,
          fullName: schema.members.fullName,
          province: schema.members.province,
          municipality: schema.members.municipality,
          approvalStatus: schema.members.approvalStatus,
          verificationStatus: schema.members.verificationStatus,
          createdAt: schema.members.createdAt,
        })
        .from(schema.members)
        .where(
          and(
            eq(schema.members.isRevoked, false),
            eq(schema.members.isArchived, false)
          )
        )
        .orderBy(desc(schema.members.createdAt))
        .limit(25),
      db
        .select({
          memberId: schema.duplicateFlags.memberId,
          severity: schema.duplicateFlags.severity,
        })
        .from(schema.duplicateFlags)
        .where(eq(schema.duplicateFlags.reviewStatus, "pending")),
      db
        .select({
          id: schema.events.id,
          title: schema.events.title,
          slug: schema.events.slug,
          eventDate: schema.events.eventDate,
          location: schema.events.location,
          province: schema.events.province,
          category: schema.events.category,
          isPublished: schema.events.isPublished,
        })
        .from(schema.events)
        .where(
          and(
            eq(schema.events.isPublished, true),
            gte(schema.events.eventDate, now)
          )
        )
        .orderBy(asc(schema.events.eventDate))
        .limit(3),
      db
        .select({
          id: schema.articles.id,
          title: schema.articles.title,
          category: schema.articles.category,
          isPublished: schema.articles.isPublished,
          updatedAt: schema.articles.updatedAt,
        })
        .from(schema.articles)
        .orderBy(desc(schema.articles.updatedAt))
        .limit(3),
      db
        .select({
          id: schema.events.id,
          title: schema.events.title,
          province: schema.events.province,
          isPublished: schema.events.isPublished,
          updatedAt: schema.events.updatedAt,
        })
        .from(schema.events)
        .orderBy(desc(schema.events.updatedAt))
        .limit(3),
      db
        .select({
          id: schema.chapters.id,
          name: schema.chapters.name,
          province: schema.chapters.province,
          status: schema.chapters.status,
          updatedAt: schema.chapters.updatedAt,
        })
        .from(schema.chapters)
        .orderBy(desc(schema.chapters.updatedAt))
        .limit(3),
      db
        .select({
          id: schema.farms.id,
          name: schema.farms.name,
          province: schema.farms.province,
          isPublished: schema.farms.isPublished,
          updatedAt: schema.farms.updatedAt,
        })
        .from(schema.farms)
        .orderBy(desc(schema.farms.updatedAt))
        .limit(3),
      db
        .select()
        .from(schema.auditLogs)
        .orderBy(desc(schema.auditLogs.createdAt))
        .limit(8),
      db
        .select({
          id: schema.adminUsers.id,
          name: schema.adminUsers.name,
        })
        .from(schema.adminUsers),
    ]);

    // Build 30-day daily registration series using actual createdAt timestamps
    const dayCounts = new Map<string, number>();
    for (let i = 0; i < 30; i++) {
      const d = new Date(thirtyDaysAgo.getTime() + i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      dayCounts.set(key, 0);
    }
    for (const row of recentRegistrations) {
      const key = new Date(row.createdAt).toISOString().slice(0, 10);
      if (dayCounts.has(key)) {
        dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
      }
    }
    const registrationTrend = Array.from(dayCounts.entries()).map(([date, count]) => ({
      date,
      count,
    }));

    // Map pending duplicate flags by memberId
    const flagMap = new Map<number, string>();
    for (const f of pendingFlagRows) {
      if (!flagMap.has(f.memberId) || f.severity === "strong") {
        flagMap.set(f.memberId, f.severity);
      }
    }

    // Build up to 5 actionable items for the Membership Action Center
    const attentionItems = pendingOrFlaggedMembers
      .filter(
        (m) =>
          m.approvalStatus === "pending" ||
          flagMap.has(m.id) ||
          m.verificationStatus === "unverified"
      )
      .slice(0, 5)
      .map((m) => ({
        id: m.id,
        fullName: m.fullName,
        location: `${m.municipality}, ${m.province}`,
        approvalStatus: m.approvalStatus,
        verificationStatus: m.verificationStatus,
        hasPendingFlag: flagMap.has(m.id),
        flagSeverity: flagMap.get(m.id) ?? null,
        createdAt: m.createdAt,
      }));

    // Also include flagged members that might be older than top 25 if needed
    const flaggedIdsOutside = Array.from(flagMap.keys()).filter(
      (id) => !pendingOrFlaggedMembers.some((m) => m.id === id)
    );
    if (attentionItems.length < 5 && flaggedIdsOutside.length > 0) {
      const extraFlagged = await db
        .select({
          id: schema.members.id,
          fullName: schema.members.fullName,
          province: schema.members.province,
          municipality: schema.members.municipality,
          approvalStatus: schema.members.approvalStatus,
          verificationStatus: schema.members.verificationStatus,
          createdAt: schema.members.createdAt,
        })
        .from(schema.members)
        .where(
          and(
            inArray(schema.members.id, flaggedIdsOutside),
            eq(schema.members.isArchived, false)
          )
        )
        .limit(5 - attentionItems.length);
      for (const m of extraFlagged) {
        attentionItems.push({
          id: m.id,
          fullName: m.fullName,
          location: `${m.municipality}, ${m.province}`,
          approvalStatus: m.approvalStatus,
          verificationStatus: m.verificationStatus,
          hasPendingFlag: flagMap.has(m.id),
          flagSeverity: flagMap.get(m.id) ?? null,
          createdAt: m.createdAt,
        });
      }
    }

    // Merge recent content updates across modules
    const recentContent = [
      ...recentArticles.map((a) => ({
        id: `article-${a.id}`,
        module: "articles" as const,
        typeLabel: "Article",
        title: a.title,
        subtitle: a.category.replace("_", " "),
        statusLabel: a.isPublished ? "Published" : "Draft",
        updatedAt: a.updatedAt,
      })),
      ...recentEvents.map((e) => ({
        id: `event-${e.id}`,
        module: "events" as const,
        typeLabel: "Event",
        title: e.title,
        subtitle: e.province,
        statusLabel: e.isPublished ? "Published" : "Draft",
        updatedAt: e.updatedAt,
      })),
      ...recentChapters.map((c) => ({
        id: `chapter-${c.id}`,
        module: "chapters" as const,
        typeLabel: "Chapter",
        title: c.name,
        subtitle: c.province,
        statusLabel: c.status === "active" ? "Active" : "Inactive",
        updatedAt: c.updatedAt,
      })),
      ...recentFarms.map((f) => ({
        id: `farm-${f.id}`,
        module: "farms" as const,
        typeLabel: "Farm",
        title: f.name,
        subtitle: f.province,
        statusLabel: f.isPublished ? "Published" : "Draft",
        updatedAt: f.updatedAt,
      })),
    ]
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      )
      .slice(0, 5);

    const adminNameMap = new Map<string, string>(
      adminRows.map((a) => [String(a.id), a.name])
    );

    const enrichedAudit = recentAudit.map((log) => ({
      ...log,
      actorName:
        log.actorType === "admin" && log.actorId
          ? adminNameMap.get(log.actorId) || `Admin #${log.actorId}`
          : log.actorType,
    }));

    return NextResponse.json({
      metrics: {
        totalMembers: totalMembers[0]?.count ?? 0,
        pendingMembers: pendingMembers[0]?.count ?? 0,
        approvedMembers: approvedMembers[0]?.count ?? 0,
        declinedMembers: declinedMembers[0]?.count ?? 0,
        revokedMembers: revokedMembers[0]?.count ?? 0,
        archivedMembers: archivedMembers[0]?.count ?? 0,
        flaggedApplications: flagMap.size,
        unresolvedFlagsCount: unresolvedFlagsCount[0]?.count ?? 0,
        unverifiedCount: unverifiedCount[0]?.count ?? 0,
        publishedEvents: publishedEvents[0]?.count ?? 0,
        publishedArticles: publishedArticles[0]?.count ?? 0,
        activeChapters: activeChapters[0]?.count ?? 0,
        publishedFarms: publishedFarms[0]?.count ?? 0,
      },
      registrationTrend,
      attentionItems,
      upcomingEvents,
      recentContent,
      recentAudit: admin.role === "super_admin" ? enrichedAudit : [],
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to load overview" }, { status: 500 });
  }
}
