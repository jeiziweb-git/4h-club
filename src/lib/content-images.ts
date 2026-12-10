import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { and, asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdminSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import {
  deleteMediaFileIfUnreferenced,
  mediaUrlForKey,
  saveUploadedImage,
} from "@/lib/media-storage";
import {
  isSupabaseStorageConfigured,
  uploadContentImage,
} from "@/lib/supabase-storage";

export type ContentKind = "articles" | "events";

export const MAX_CONTENT_IMAGES_PER_RECORD = 20;

export interface ContentImageItem {
  id: number;
  imageKey: string;
  url: string | null;
  caption: string | null;
  altText: string | null;
  displayOrder: number;
  isCover: boolean;
}

function getTableMeta(kind: ContentKind) {
  if (kind === "articles") {
    return {
      parentTable: schema.articles,
      imageTable: schema.articleImages,
      parentFk: schema.articleImages.articleId,
      entityType: "article" as const,
      revalidateTargets: ["/news", "/admin", "/admin/news"],
    };
  }
  return {
    parentTable: schema.events,
    imageTable: schema.eventImages,
    parentFk: schema.eventImages.eventId,
    entityType: "event" as const,
    revalidateTargets: ["/events", "/admin", "/admin/events"],
  };
}

export async function listContentImages(
  kind: ContentKind,
  recordId: number,
): Promise<ContentImageItem[]> {
  try {
    const db = await getDb();
    const { imageTable, parentFk } = getTableMeta(kind);
    const rows = await db
      .select({
        id: imageTable.id,
        imageKey: imageTable.imageKey,
        caption: imageTable.caption,
        altText: imageTable.altText,
        displayOrder: imageTable.displayOrder,
        isCover: imageTable.isCover,
      })
      .from(imageTable)
      .where(eq(parentFk, recordId))
      .orderBy(asc(imageTable.displayOrder), asc(imageTable.id));

    return rows.map((row) => ({
      ...row,
      url: mediaUrlForKey(row.imageKey),
    }));
  } catch {
    // Gracefully degrade if manual SQL migration 15 has not been applied yet
    return [];
  }
}

async function syncContentCoverUrl(
  db: Awaited<ReturnType<typeof getDb>>,
  kind: ContentKind,
  recordId: number,
): Promise<ContentImageItem[]> {
  const { parentTable, imageTable, parentFk } = getTableMeta(kind);
  const ordered = await db
    .select({
      id: imageTable.id,
      imageKey: imageTable.imageKey,
      caption: imageTable.caption,
      altText: imageTable.altText,
      displayOrder: imageTable.displayOrder,
      isCover: imageTable.isCover,
    })
    .from(imageTable)
    .where(eq(parentFk, recordId))
    .orderBy(desc(imageTable.isCover), asc(imageTable.displayOrder), asc(imageTable.id));

  const cover = ordered[0] ?? null;
  if (cover && !cover.isCover) {
    await db
      .update(imageTable)
      .set({ isCover: true })
      .where(eq(imageTable.id, cover.id));
  }

  await db
    .update(parentTable)
    .set({
      imageUrl: cover ? mediaUrlForKey(cover.imageKey) : null,
      updatedAt: new Date(),
    })
    .where(eq(parentTable.id, recordId));

  const byDisplayOrder = [...ordered].sort((a, b) =>
    a.displayOrder !== b.displayOrder ? a.displayOrder - b.displayOrder : a.id - b.id,
  );

  return byDisplayOrder.map((img) => ({
    ...img,
    isCover: cover ? img.id === cover.id : false,
    url: mediaUrlForKey(img.imageKey),
  }));
}

function parsePositiveInt(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function revalidateContentPaths(kind: ContentKind, slug?: string | null) {
  const { revalidateTargets } = getTableMeta(kind);
  for (const p of revalidateTargets) {
    revalidatePath(p);
  }
  if (slug) {
    revalidatePath(`/${kind}/${slug}`);
  }
}

export async function handleContentImagesGet(
  kind: ContentKind,
  rawRecordId: string,
) {
  try {
    await requireAdminSession(["super_admin", "admin", "staff"]);
    const recordId = parsePositiveInt(rawRecordId);
    if (!recordId) {
      return NextResponse.json({ error: "Invalid record ID." }, { status: 400 });
    }
    const items = await listContentImages(kind, recordId);
    return NextResponse.json({ items });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to load images." }, { status: 500 });
  }
}

export async function handleContentImagesPost(
  request: Request,
  kind: ContentKind,
  rawRecordId: string,
) {
  try {
    const admin = await requireAdminSession(["super_admin", "admin", "staff"]);
    const recordId = parsePositiveInt(rawRecordId);
    if (!recordId) {
      return NextResponse.json({ error: "Invalid record ID." }, { status: 400 });
    }

    const db = await getDb();
    const { parentTable, imageTable, parentFk, entityType } = getTableMeta(kind);
    const [parent] = await db
      .select({ id: parentTable.id, slug: parentTable.slug })
      .from(parentTable)
      .where(eq(parentTable.id, recordId))
      .limit(1);
    if (!parent) {
      return NextResponse.json({ error: "Record not found." }, { status: 404 });
    }

    const formData = await request.formData();
    const fileEntries = formData
      .getAll("files")
      .filter((item): item is File => item instanceof File);
    const singleFile = formData.get("file");
    if (fileEntries.length === 0 && singleFile instanceof File) {
      fileEntries.push(singleFile);
    }

    if (fileEntries.length === 0) {
      return NextResponse.json(
        { error: "At least one image file is required." },
        { status: 400 },
      );
    }

    const existingImages = await db
      .select({ id: imageTable.id, displayOrder: imageTable.displayOrder })
      .from(imageTable)
      .where(eq(parentFk, recordId))
      .orderBy(asc(imageTable.displayOrder), asc(imageTable.id));

    if (existingImages.length + fileEntries.length > MAX_CONTENT_IMAGES_PER_RECORD) {
      return NextResponse.json(
        {
          error: `Maximum of ${MAX_CONTENT_IMAGES_PER_RECORD} photos per ${entityType}.`,
        },
        { status: 400 },
      );
    }

    const caption =
      String(formData.get("caption") || "").trim().slice(0, 240) || null;
    const altText =
      String(formData.get("altText") || "").trim().slice(0, 240) || null;
    const isCoverRequested = formData.get("isCover") === "true";

    const nextBaseOrder =
      existingImages.length > 0
        ? Math.max(...existingImages.map((i) => i.displayOrder)) + 1
        : 0;

    let uploadedCount = 0;
    const failedFiles: string[] = [];

    for (let idx = 0; idx < fileEntries.length; idx += 1) {
      const file = fileEntries[idx];
      try {
        const saved = isSupabaseStorageConfigured()
          ? await uploadContentImage(kind, recordId, file)
          : await saveUploadedImage(file, "f");

        const shouldBeCover =
          (isCoverRequested && idx === 0) ||
          (existingImages.length === 0 && idx === 0);

        if (shouldBeCover) {
          await db
            .update(imageTable)
            .set({ isCover: false })
            .where(eq(parentFk, recordId));
        }

        const values =
          kind === "articles"
            ? {
                articleId: recordId,
                imageKey: saved.key,
                caption,
                altText,
                displayOrder: nextBaseOrder + idx,
                isCover: shouldBeCover,
              }
            : {
                eventId: recordId,
                imageKey: saved.key,
                caption,
                altText,
                displayOrder: nextBaseOrder + idx,
                isCover: shouldBeCover,
              };

        await db.insert(imageTable).values(values as never);
        uploadedCount += 1;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (msg === "FILE_TOO_LARGE") {
          failedFiles.push(`${file.name}: exceeds 5 MB limit`);
        } else if (msg === "UNSUPPORTED_TYPE") {
          failedFiles.push(`${file.name}: only JPG, PNG, and WebP allowed`);
        } else {
          failedFiles.push(`${file.name}: upload failed`);
        }
      }
    }

    if (uploadedCount === 0) {
      return NextResponse.json(
        { error: failedFiles[0] || "Failed to upload image(s)." },
        { status: 400 },
      );
    }

    const synced = await syncContentCoverUrl(db, kind, recordId);
    await recordAuditLog({
      actorType: "admin",
      actorId: admin.adminId,
      action: `${entityType}.images_uploaded`,
      entityType,
      entityId: recordId,
      details: { uploadedCount, failedCount: failedFiles.length },
    });

    revalidateContentPaths(kind, parent.slug);

    return NextResponse.json(
      {
        items: synced,
        uploadedCount,
        failedFiles,
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    console.error("Content image upload error:", err);
    return NextResponse.json(
      { error: "Failed to upload images." },
      { status: 500 },
    );
  }
}

export async function handleContentImagesPatch(
  request: Request,
  kind: ContentKind,
  rawRecordId: string,
) {
  try {
    const admin = await requireAdminSession(["super_admin", "admin", "staff"]);
    const recordId = parsePositiveInt(rawRecordId);
    if (!recordId) {
      return NextResponse.json({ error: "Invalid record ID." }, { status: 400 });
    }

    const body = (await request.json()) as {
      coverImageId?: number;
      orderedIds?: number[];
      imageId?: number;
      caption?: string | null;
      altText?: string | null;
    };

    const db = await getDb();
    const { parentTable, imageTable, parentFk, entityType } = getTableMeta(kind);
    const [parent] = await db
      .select({ id: parentTable.id, slug: parentTable.slug })
      .from(parentTable)
      .where(eq(parentTable.id, recordId))
      .limit(1);
    if (!parent) {
      return NextResponse.json({ error: "Record not found." }, { status: 404 });
    }

    if (body.coverImageId) {
      await db
        .update(imageTable)
        .set({ isCover: false })
        .where(eq(parentFk, recordId));
      await db
        .update(imageTable)
        .set({ isCover: true })
        .where(and(eq(imageTable.id, body.coverImageId), eq(parentFk, recordId)));
    }

    if (Array.isArray(body.orderedIds) && body.orderedIds.length > 0) {
      for (let i = 0; i < body.orderedIds.length; i += 1) {
        const imgId = Number(body.orderedIds[i]);
        if (!Number.isInteger(imgId) || imgId <= 0) continue;
        await db
          .update(imageTable)
          .set({ displayOrder: i })
          .where(and(eq(imageTable.id, imgId), eq(parentFk, recordId)));
      }
    }

    if (body.imageId) {
      const updates: { caption?: string | null; altText?: string | null } = {};
      if (body.caption !== undefined) {
        updates.caption =
          typeof body.caption === "string"
            ? body.caption.trim().slice(0, 240) || null
            : null;
      }
      if (body.altText !== undefined) {
        updates.altText =
          typeof body.altText === "string"
            ? body.altText.trim().slice(0, 240) || null
            : null;
      }
      if (Object.keys(updates).length > 0) {
        await db
          .update(imageTable)
          .set(updates)
          .where(and(eq(imageTable.id, body.imageId), eq(parentFk, recordId)));
      }
    }

    const synced = await syncContentCoverUrl(db, kind, recordId);
    await recordAuditLog({
      actorType: "admin",
      actorId: admin.adminId,
      action: `${entityType}.images_updated`,
      entityType,
      entityId: recordId,
      details: {
        coverImageId: body.coverImageId ?? null,
        reordered: Array.isArray(body.orderedIds),
        editedMetadataFor: body.imageId ?? null,
      },
    });

    revalidateContentPaths(kind, parent.slug);
    return NextResponse.json({ items: synced });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.json(
      { error: "Failed to update images." },
      { status: 500 },
    );
  }
}

export async function handleContentImagesDelete(
  request: Request,
  kind: ContentKind,
  rawRecordId: string,
) {
  try {
    const admin = await requireAdminSession(["super_admin", "admin", "staff"]);
    const recordId = parsePositiveInt(rawRecordId);
    if (!recordId) {
      return NextResponse.json({ error: "Invalid record ID." }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const imageId = Number(searchParams.get("imageId") || 0);
    if (!Number.isInteger(imageId) || imageId <= 0) {
      return NextResponse.json({ error: "imageId is required." }, { status: 400 });
    }

    const db = await getDb();
    const { parentTable, imageTable, parentFk, entityType } = getTableMeta(kind);
    const [parent] = await db
      .select({ id: parentTable.id, slug: parentTable.slug })
      .from(parentTable)
      .where(eq(parentTable.id, recordId))
      .limit(1);
    if (!parent) {
      return NextResponse.json({ error: "Record not found." }, { status: 404 });
    }

    const [target] = await db
      .select({ id: imageTable.id, imageKey: imageTable.imageKey })
      .from(imageTable)
      .where(and(eq(imageTable.id, imageId), eq(parentFk, recordId)))
      .limit(1);
    if (!target) {
      return NextResponse.json({ error: "Image not found." }, { status: 404 });
    }

    await db
      .delete(imageTable)
      .where(and(eq(imageTable.id, imageId), eq(parentFk, recordId)));

    await deleteMediaFileIfUnreferenced(target.imageKey);

    const synced = await syncContentCoverUrl(db, kind, recordId);
    await recordAuditLog({
      actorType: "admin",
      actorId: admin.adminId,
      action: `${entityType}.image_deleted`,
      entityType,
      entityId: recordId,
      details: { imageId },
    });

    revalidateContentPaths(kind, parent.slug);
    return NextResponse.json({ items: synced });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.json(
      { error: "Failed to delete image." },
      { status: 500 },
    );
  }
}
