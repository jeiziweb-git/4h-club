export type MobileMenuSnapPosition = "left" | "center" | "right";

export const MOBILE_MENU_SNAP_STORAGE_KEY = "4h_admin_mobile_menu_snap_v1";

export function clampPillLeft(
  left: number,
  viewportWidth: number,
  pillWidth: number,
  margin = 16
): number {
  const maxLeft = Math.max(margin, viewportWidth - pillWidth - margin);
  return Math.min(Math.max(margin, left), maxLeft);
}

export function computeSnappedPillLeft(
  snap: MobileMenuSnapPosition,
  viewportWidth: number,
  pillWidth: number,
  margin = 16
): number {
  if (snap === "left") {
    return margin;
  }
  if (snap === "right") {
    return Math.max(margin, viewportWidth - pillWidth - margin);
  }
  return clampPillLeft((viewportWidth - pillWidth) / 2, viewportWidth, pillWidth, margin);
}

export function resolveNearestSnapPosition(
  pillCenterX: number,
  viewportWidth: number
): MobileMenuSnapPosition {
  if (viewportWidth <= 0) return "center";
  const ratio = pillCenterX / viewportWidth;
  if (ratio < 0.36) return "left";
  if (ratio > 0.64) return "right";
  return "center";
}

export function loadSavedMenuSnap(): MobileMenuSnapPosition {
  if (typeof window === "undefined") return "center";
  try {
    const raw = window.localStorage.getItem(MOBILE_MENU_SNAP_STORAGE_KEY);
    if (raw === "left" || raw === "center" || raw === "right") {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return "center";
}

export function saveMenuSnap(snap: MobileMenuSnapPosition): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MOBILE_MENU_SNAP_STORAGE_KEY, snap);
  } catch {
    // Ignore storage errors
  }
}
