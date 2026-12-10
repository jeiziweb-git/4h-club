import { NextResponse } from "next/server";
import { and, eq, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getAdminSession, getMemberIdSession } from "@/lib/auth";
import {
  getMimeTypeForKey,
  isValidMediaKey,
  readMediaFile,
} from "@/lib/media-storage";
import {
  downloadPrivateStorageObject,
  isSupabaseStorageConfigured,
} from "@/lib/supabase-storage";
import { calculateAgeFromBirthDate } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string }> }
) {
  try {
    const { key } = await context.params;
    if (!isValidMediaKey(key)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const admin = await getAdminSession();
    const db = await getDb();

    if (!admin) {
      if (key.startsWith("m_") || key.startsWith("member-photos/")) {
        const [member] = await db
          .select({
            id: schema.members.id,
            birthDate: schema.members.birthDate,
            approvalStatus: schema.members.approvalStatus,
            isRevoked: schema.members.isRevoked,
            isArchived: schema.members.isArchived,
            photoPublicConsent: schema.members.photoPublicConsent,
            profileImageKey: schema.members.profileImageKey,
            pendingProfileImageKey: schema.members.pendingProfileImageKey,
          })
          .from(schema.members)
          .where(
            or(
              eq(schema.members.profileImageKey, key),
              eq(schema.members.pendingProfileImageKey, key)
            )
          )
          .limit(1);

        if (
          !member ||
          member.approvalStatus !== "approved" ||
          member.isRevoked ||
          member.isArchived
        ) {
          return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const memberSession = await getMemberIdSession();
        const isOwnDigitalIdSession = memberSession?.memberId === member.id;

        if (!isOwnDigitalIdSession) {
          if (member.profileImageKey !== key || !member.photoPublicConsent) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
          }

          const age = calculateAgeFromBirthDate(member.birthDate);
          if (age !== null && age < 18) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
          }

          // Public member photo requires an active published org-chart assignment with public consent
          const publishedAssignment = await db
            .select({ id: schema.organizationOfficerAssignments.id })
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
                eq(schema.organizationOfficerAssignments.memberId, member.id),
                eq(schema.organizationOfficerAssignments.status, "active"),
                eq(schema.organizationOfficerAssignments.publicConsent, true),
                eq(schema.organizationPositions.isActive, true),
                eq(schema.organizationCharts.status, "published")
              )
            )
            .limit(1);

          if (publishedAssignment.length === 0) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
          }
        }
      } else if (key.startsWith("f_")) {
        const publishedFarmImg = await db
          .select({ id: schema.farmImages.id })
          .from(schema.farmImages)
          .innerJoin(schema.farms, eq(schema.farmImages.farmId, schema.farms.id))
          .where(
            and(
              eq(schema.farmImages.imageKey, key),
              eq(schema.farms.isPublished, true)
            )
          )
          .limit(1);

        if (publishedFarmImg.length === 0) {
          return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
      } else if (key.startsWith("articles/")) {
        const publishedArticleImg = await db
          .select({ id: schema.articleImages.id })
          .from(schema.articleImages)
          .innerJoin(
            schema.articles,
            eq(schema.articleImages.articleId, schema.articles.id)
          )
          .where(
            and(
              eq(schema.articleImages.imageKey, key),
              eq(schema.articles.isPublished, true)
            )
          )
          .limit(1);

        if (publishedArticleImg.length === 0) {
          return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
      } else if (key.startsWith("events/")) {
        const publishedEventImg = await db
          .select({ id: schema.eventImages.id })
          .from(schema.eventImages)
          .innerJoin(
            schema.events,
            eq(schema.eventImages.eventId, schema.events.id)
          )
          .where(
            and(
              eq(schema.eventImages.imageKey, key),
              eq(schema.events.isPublished, true)
            )
          )
          .limit(1);

        if (publishedEventImg.length === 0) {
          return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
      }
    }

    if (
      key.startsWith("member-photos/") ||
      ((key.startsWith("articles/") || key.startsWith("events/")) &&
        isSupabaseStorageConfigured())
    ) {
      const stored = await downloadPrivateStorageObject(key);
      if (!stored) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      const isMemberPrivate = key.startsWith("member-photos/");
      return new NextResponse(new Uint8Array(stored.buffer), {
        status: 200,
        headers: {
          "Content-Type": stored.mime,
          "Cache-Control": isMemberPrivate || admin ? "private, max-age=300" : "public, max-age=3600",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    const buffer = readMediaFile(key);
    if (!buffer) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": getMimeTypeForKey(key),
        "Content-Length": String(buffer.length),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": key.startsWith("m_")
          ? "private, max-age=300"
          : "public, max-age=3600",
      },
    });
  } catch (err) {
    console.error("Media serve error:", err);
    return NextResponse.json({ error: "Failed to load media" }, { status: 500 });
  }
}
