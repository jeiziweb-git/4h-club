import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { IdTemplateRecord } from "@/lib/id-template";
import { deletePrivateStorageObject } from "@/lib/supabase-storage";

function isMissingTemplateTableError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: string }).code;
  const message = (err as { message?: string }).message || "";
  return code === "42P01" || message.includes("membership_id_templates");
}

function toRecord(row: typeof schema.membershipIdTemplates.$inferSelect): IdTemplateRecord {
  return {
    id: row.id,
    name: row.name,
    status: row.status === "active" ? "active" : "draft",
    frontBackgroundKey: row.frontBackgroundKey,
    backBackgroundKey: row.backBackgroundKey,
    config: row.config,
    activatedAt: row.activatedAt ? row.activatedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getActiveIdTemplate(): Promise<IdTemplateRecord | null> {
  try {
    const db = await getDb();
    const [row] = await db
      .select()
      .from(schema.membershipIdTemplates)
      .where(eq(schema.membershipIdTemplates.status, "active"))
      .limit(1);
    return row ? toRecord(row) : null;
  } catch (err) {
    if (isMissingTemplateTableError(err)) {
      return null;
    }
    throw err;
  }
}

export async function getIdTemplateStudioRows(): Promise<{
  draft: IdTemplateRecord | null;
  active: IdTemplateRecord | null;
  migrationMissing: boolean;
}> {
  try {
    const db = await getDb();
    const rows = await db.select().from(schema.membershipIdTemplates);
    const draftRow = rows.find((r) => r.status === "draft");
    const activeRow = rows.find((r) => r.status === "active");
    return {
      draft: draftRow ? toRecord(draftRow) : null,
      active: activeRow ? toRecord(activeRow) : null,
      migrationMissing: false,
    };
  } catch (err) {
    if (isMissingTemplateTableError(err)) {
      return { draft: null, active: null, migrationMissing: true };
    }
    throw err;
  }
}

export async function cleanupUnusedTemplateBackgrounds(
  candidateKeys: Array<string | null | undefined>
): Promise<void> {
  const uniqueCandidates = Array.from(
    new Set(candidateKeys.filter((k): k is string => Boolean(k)))
  );
  if (uniqueCandidates.length === 0) return;

  try {
    const db = await getDb();
    const rows = await db
      .select({
        frontBackgroundKey: schema.membershipIdTemplates.frontBackgroundKey,
        backBackgroundKey: schema.membershipIdTemplates.backBackgroundKey,
      })
      .from(schema.membershipIdTemplates);

    const referenced = new Set<string>();
    for (const row of rows) {
      if (row.frontBackgroundKey) referenced.add(row.frontBackgroundKey);
      if (row.backBackgroundKey) referenced.add(row.backBackgroundKey);
    }

    for (const key of uniqueCandidates) {
      if (!referenced.has(key)) {
        await deletePrivateStorageObject(key);
      }
    }
  } catch {
    // Non-fatal background cleanup
  }
}
