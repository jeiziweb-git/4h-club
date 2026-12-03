/**
 * Resolve structured name parts for ID card rendering without guessing
 * compound surname splits on legacy records.
 */
export function resolveMemberIdNameParts(member: {
  fullName: string;
  firstName?: string | null;
  middleName?: string | null;
  lastName?: string | null;
}): {
  firstName: string;
  middleName: string;
  lastName: string;
} {
  const hasStructured = Boolean(
    member.firstName?.trim() || member.lastName?.trim()
  );
  if (hasStructured) {
    return {
      firstName: member.firstName?.trim() ?? "",
      middleName: member.middleName?.trim() ?? "",
      lastName: member.lastName?.trim() ?? "",
    };
  }

  // Backward-compatible fallback for legacy records without structured name parts:
  // preserve fullName without guessing compound surname splits.
  return {
    firstName: member.fullName.trim(),
    middleName: "",
    lastName: "",
  };
}

export function formatMemberAddress(parts: {
  barangay?: string | null;
  municipality?: string | null;
  province?: string | null;
}): string {
  return [parts.barangay, parts.municipality, parts.province]
    .map((v) => (v ?? "").trim())
    .filter(Boolean)
    .join(", ");
}

export function formatIdCardDate(raw: string | Date | null | undefined): string {
  if (!raw) return "";
  if (typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    const [y, m, d] = raw.trim().split("-").map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d));
    return utcDate.toLocaleDateString("en-US", {
      timeZone: "UTC",
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  const d = raw instanceof Date ? raw : new Date(raw);
  if (Number.isNaN(d.getTime())) {
    return typeof raw === "string" ? raw : "";
  }
  return d.toLocaleDateString("en-US", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
