import { createClient } from "@supabase/supabase-js";
import { eq, inArray, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  deleteMediaFileIfUnreferenced,
  isValidMediaKey,
} from "@/lib/media-storage";
import { isSupabaseStorageConfigured } from "@/lib/supabase-storage";

export const MAX_BULK_DELETE_COUNT = 50;
export const DELETE_CONFIRMATION_PHRASE = "DELETE";

export class MemberDeletionValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MemberDeletionValidationError";
  }
}

export class MemberNotFoundError extends Error {
  constructor(message = "Member record not found or already deleted.") {
    super(message);
    this.name = "MemberNotFoundError";
  }
}

export function normalizeDeleteMemberIds(rawIds: unknown): number[] {
  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    throw new MemberDeletionValidationError(
      "At least one valid member ID is required."
    );
  }

  const uniqueIds: number[] = [];
  const seen = new Set<number>();

  for (const raw of rawIds) {
    const id = typeof raw === "number" ? raw : Number(raw);
    if (!Number.isInteger(id) || id <= 0) {
      throw new MemberDeletionValidationError(
        "All member IDs must be positive integers."
      );
    }
    if (!seen.has(id)) {
      seen.add(id);
      uniqueIds.push(id);
    }
  }

  if (uniqueIds.length > MAX_BULK_DELETE_COUNT) {
    throw new MemberDeletionValidationError(
      `Cannot permanently delete more than ${MAX_BULK_DELETE_COUNT} members in a single request.`
    );
  }

  return uniqueIds;
}

export function validateDeleteConfirmation(confirmation: unknown): void {
  if (confirmation !== DELETE_CONFIRMATION_PHRASE) {
    throw new MemberDeletionValidationError(
      `Type ${DELETE_CONFIRMATION_PHRASE} to confirm permanent deletion.`
    );
  }
}

export interface DeleteMembersResult {
  deletedCount: number;
  deletedMemberIds: number[];
  missingMemberIds: number[];
  affectedRecords: {
    duplicateFlags: number;
    membershipRecords: number;
    chapterMembershipHistory: number;
    farmMemberLinks: number;
    organizationOfficerAssignments: number;
    unlinkedPrimaryFarms: number;
    clearedDuplicatePointers: number;
  };
  orphanedFiles: string[];
}

async function cleanupMemberOwnedMediaKeys(
  candidateKeys: string[]
): Promise<string[]> {
  if (candidateKeys.length === 0) return [];
  const uniqueKeys = Array.from(
    new Set(candidateKeys.filter((k) => isValidMediaKey(k)))
  );
  if (uniqueKeys.length === 0) return [];

  const db = await getDb();
  const orphaned: string[] = [];

  for (const key of uniqueKeys) {
    // Only delete files exclusively owned by deleted members (never shared/referenced files)
    const [remainingMemberRefs, farmRefs] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.members)
        .where(
          or(
            eq(schema.members.profileImageKey, key),
            eq(schema.members.pendingProfileImageKey, key)
          )
        ),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.farmImages)
        .where(eq(schema.farmImages.imageKey, key)),
    ]);

    const totalRefs =
      (remainingMemberRefs[0]?.count ?? 0) + (farmRefs[0]?.count ?? 0);
    if (totalRefs > 0) {
      continue;
    }

    if (key.startsWith("member-photos/")) {
      if (!isSupabaseStorageConfigured()) {
        orphaned.push(key);
        continue;
      }
      try {
        const supabaseUrl =
          process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
        const serviceKey =
          process.env.SUPABASE_SERVICE_ROLE_KEY ||
          process.env.SUPABASE_SECRET_KEY;
        const client = createClient(supabaseUrl!, serviceKey!, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { error } = await client.storage.from("media").remove([key]);
        if (error) {
          console.error("Failed to remove member storage photo:", key, error);
          orphaned.push(key);
        }
      } catch (err) {
        console.error("Error removing member storage photo:", key, err);
        orphaned.push(key);
      }
    } else {
      try {
        await deleteMediaFileIfUnreferenced(key);
      } catch (err) {
        console.error("Failed to remove local member media:", key, err);
        orphaned.push(key);
      }
    }
  }

  return orphaned;
}

/**
 * Permanently deletes one or more member records inside a single database
 * transaction, preserving unrelated farms/chapters/events/audit history,
 * then cleans up exclusively-owned private member photo objects.
 */
export async function permanentlyDeleteMembers(params: {
  memberIds: unknown;
  confirmation: unknown;
  actorAdminId: number;
  mode: "individual" | "bulk";
  ipAddress?: string | null;
}): Promise<DeleteMembersResult> {
  validateDeleteConfirmation(params.confirmation);
  const requestedIds = normalizeDeleteMemberIds(params.memberIds);

  const db = await getDb();
  const now = new Date();

  const txResult = await db.transaction(async (tx) => {
    const targetMembers = await tx
      .select({
        id: schema.members.id,
        profileImageKey: schema.members.profileImageKey,
        pendingProfileImageKey: schema.members.pendingProfileImageKey,
      })
      .from(schema.members)
      .where(inArray(schema.members.id, requestedIds));

    if (targetMembers.length === 0) {
      throw new MemberNotFoundError(
        params.mode === "individual"
          ? "Member not found or already deleted."
          : "None of the selected members were found or they were already deleted."
      );
    }

    const foundIds = targetMembers.map((m) => m.id);
    const foundSet = new Set(foundIds);
    const missingMemberIds = requestedIds.filter((id) => !foundSet.has(id));

    const photoKeys: string[] = [];
    for (const m of targetMembers) {
      if (m.profileImageKey) photoKeys.push(m.profileImageKey);
      if (m.pendingProfileImageKey) photoKeys.push(m.pendingProfileImageKey);
    }

    // Delete member-linked records in explicit FK-safe order
    const deletedFlags = await tx
      .delete(schema.duplicateFlags)
      .where(
        or(
          inArray(schema.duplicateFlags.memberId, foundIds),
          inArray(schema.duplicateFlags.matchedMemberId, foundIds)
        )
      )
      .returning({ id: schema.duplicateFlags.id });

    const deletedMembershipRecords = await tx
      .delete(schema.membershipRecords)
      .where(inArray(schema.membershipRecords.memberId, foundIds))
      .returning({ id: schema.membershipRecords.id });

    const deletedChapterHistory = await tx
      .delete(schema.chapterMembershipHistory)
      .where(inArray(schema.chapterMembershipHistory.memberId, foundIds))
      .returning({ id: schema.chapterMembershipHistory.id });

    const deletedFarmLinks = await tx
      .delete(schema.farmMemberLinks)
      .where(inArray(schema.farmMemberLinks.memberId, foundIds))
      .returning({ id: schema.farmMemberLinks.id });

    const deletedOfficerAssignments = await tx
      .delete(schema.organizationOfficerAssignments)
      .where(inArray(schema.organizationOfficerAssignments.memberId, foundIds))
      .returning({ id: schema.organizationOfficerAssignments.id });

    // Preserve farm records; safely clear primaryMemberId reference
    const unlinkedFarms = await tx
      .update(schema.farms)
      .set({
        primaryMemberId: null,
        primaryRelationshipType: null,
        updatedAt: now,
      })
      .where(inArray(schema.farms.primaryMemberId, foundIds))
      .returning({ id: schema.farms.id });

    // Clear self-referential duplicateOfMemberId on any remaining members
    const clearedDuplicatePointers = await tx
      .update(schema.members)
      .set({
        duplicateOfMemberId: null,
        updatedAt: now,
      })
      .where(inArray(schema.members.duplicateOfMemberId, foundIds))
      .returning({ id: schema.members.id });

    // Delete the member records themselves (also clears otpCodeHash/otpExpiresAt)
    const deletedMembers = await tx
      .delete(schema.members)
      .where(inArray(schema.members.id, foundIds))
      .returning({ id: schema.members.id });

    const affectedRecords = {
      duplicateFlags: deletedFlags.length,
      membershipRecords: deletedMembershipRecords.length,
      chapterMembershipHistory: deletedChapterHistory.length,
      farmMemberLinks: deletedFarmLinks.length,
      organizationOfficerAssignments: deletedOfficerAssignments.length,
      unlinkedPrimaryFarms: unlinkedFarms.length,
      clearedDuplicatePointers: clearedDuplicatePointers.length,
    };

    // Minimal deletion audit trail (no unnecessary deleted PII)
    await tx.insert(schema.auditLogs).values({
      actorType: "admin",
      actorId: String(params.actorAdminId),
      action:
        params.mode === "individual"
          ? "member.permanently_deleted"
          : "member.bulk_permanently_deleted",
      entityType: "member",
      entityId:
        params.mode === "individual" ? String(foundIds[0]) : "bulk",
      details: {
        mode: params.mode,
        deletedMemberIds: foundIds,
        deletedCount: deletedMembers.length,
        affectedRecords,
        deletedAt: now.toISOString(),
      },
      ipAddress: params.ipAddress ?? null,
    });

    return {
      deletedCount: deletedMembers.length,
      deletedMemberIds: foundIds,
      missingMemberIds,
      affectedRecords,
      photoKeys,
    };
  });

  // Clean up exclusively-owned storage objects after DB commit;
  // failures report orphanedFiles without rolling back the DB transaction.
  const orphanedFiles = await cleanupMemberOwnedMediaKeys(txResult.photoKeys);

  return {
    deletedCount: txResult.deletedCount,
    deletedMemberIds: txResult.deletedMemberIds,
    missingMemberIds: txResult.missingMemberIds,
    affectedRecords: txResult.affectedRecords,
    orphanedFiles,
  };
}
