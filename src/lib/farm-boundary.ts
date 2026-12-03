import area from "@turf/area";

export interface FarmBoundaryGeoJson {
  type: "Polygon";
  coordinates: number[][][];
}

export interface FarmBoundaryMetrics {
  areaSqMeters: number;
  areaHectares: number;
  pointCount: number;
}

export interface FarmBoundaryLocalDraft {
  scopeKey: string;
  polygon: FarmBoundaryGeoJson;
  metrics: FarmBoundaryMetrics;
  updatedAt: string;
}

const DRAFT_STORAGE_PREFIX = "4h_farm_boundary_draft_v1:";

export function getFarmBoundaryScopeKey(farmId: number | null): string {
  return farmId ? `farm:${farmId}` : "new";
}

export function calculateFarmBoundaryMetrics(
  polygon: FarmBoundaryGeoJson | null
): FarmBoundaryMetrics {
  if (!polygon || polygon.type !== "Polygon" || !Array.isArray(polygon.coordinates[0])) {
    return { areaSqMeters: 0, areaHectares: 0, pointCount: 0 };
  }

  const ring = polygon.coordinates[0];
  if (ring.length < 4) {
    return { areaSqMeters: 0, areaHectares: 0, pointCount: Math.max(0, ring.length) };
  }

  const first = ring[0];
  const last = ring[ring.length - 1];
  const isClosed =
    first && last && first[0] === last[0] && first[1] === last[1];
  const pointCount = isClosed ? ring.length - 1 : ring.length;

  const sqm = area({
    type: "Feature",
    properties: {},
    geometry: polygon,
  });

  const safeSqm = Number.isFinite(sqm) ? Math.max(0, sqm) : 0;
  return {
    areaSqMeters: Math.round(safeSqm * 100) / 100,
    areaHectares: Math.round((safeSqm / 10000) * 10000) / 10000,
    pointCount,
  };
}

export function formatAreaSqMeters(sqm: number): string {
  return `${sqm.toLocaleString(undefined, { maximumFractionDigits: 2 })} m²`;
}

export function formatAreaHectares(ha: number): string {
  return `${ha.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })} ha`;
}

export function loadFarmBoundaryLocalDraft(
  farmId: number | null
): FarmBoundaryLocalDraft | null {
  if (typeof window === "undefined") return null;
  const scopeKey = getFarmBoundaryScopeKey(farmId);
  try {
    const raw = window.localStorage.getItem(`${DRAFT_STORAGE_PREFIX}${scopeKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FarmBoundaryLocalDraft;
    if (
      !parsed ||
      !parsed.polygon ||
      parsed.polygon.type !== "Polygon" ||
      !Array.isArray(parsed.polygon.coordinates)
    ) {
      return null;
    }
    return {
      scopeKey,
      polygon: parsed.polygon,
      metrics: calculateFarmBoundaryMetrics(parsed.polygon),
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveFarmBoundaryLocalDraft(
  farmId: number | null,
  polygon: FarmBoundaryGeoJson
): FarmBoundaryLocalDraft | null {
  if (typeof window === "undefined") return null;
  const scopeKey = getFarmBoundaryScopeKey(farmId);
  const draft: FarmBoundaryLocalDraft = {
    scopeKey,
    polygon,
    metrics: calculateFarmBoundaryMetrics(polygon),
    updatedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(
      `${DRAFT_STORAGE_PREFIX}${scopeKey}`,
      JSON.stringify(draft)
    );
    return draft;
  } catch {
    return null;
  }
}

export function clearFarmBoundaryLocalDraft(farmId: number | null): void {
  if (typeof window === "undefined") return;
  const scopeKey = getFarmBoundaryScopeKey(farmId);
  try {
    window.localStorage.removeItem(`${DRAFT_STORAGE_PREFIX}${scopeKey}`);
  } catch {
    // Ignore storage errors
  }
}
