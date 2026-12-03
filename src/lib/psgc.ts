const PSGC_BASE_URL = "https://psgc.gitlab.io/api";
const CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours

export const NCR_PROVINCE_CODE = "NCR";
export const NCR_REGION_CODE = "130000000";
export const NCR_PROVINCE_LABEL = "Metro Manila (NCR)";

export interface PsgcLocationItem {
  code: string;
  name: string;
  regionCode?: string;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<PsgcLocationItem[]>>();

export class PsgcUnavailableError extends Error {
  constructor(message = "PSGC location service is currently unavailable.") {
    super(message);
    this.name = "PsgcUnavailableError";
  }
}

async function fetchPsgcJson<T>(path: string): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(`${PSGC_BASE_URL}${path}`, {
      signal: controller.signal,
      next: { revalidate: 21600 },
    });
    if (!res.ok) {
      throw new PsgcUnavailableError(`PSGC API returned HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof PsgcUnavailableError) throw err;
    throw new PsgcUnavailableError(
      "Unable to reach the PSGC location service."
    );
  } finally {
    clearTimeout(timeout);
  }
}

function sortByName(items: PsgcLocationItem[]): PsgcLocationItem[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name));
}

export async function getPsgcProvinces(): Promise<PsgcLocationItem[]> {
  const cacheKey = "provinces";
  const cached = memoryCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const raw = await fetchPsgcJson<
    Array<{ code: string; name: string; regionCode?: string }>
  >("/provinces.json");

  const mapped: PsgcLocationItem[] = sortByName(
    raw.map((p) => ({
      code: String(p.code),
      name: String(p.name),
      regionCode: p.regionCode ? String(p.regionCode) : undefined,
    }))
  );

  // Include NCR (has no ordinary province hierarchy in PSGC)
  const withNcr: PsgcLocationItem[] = [
    {
      code: NCR_PROVINCE_CODE,
      name: NCR_PROVINCE_LABEL,
      regionCode: NCR_REGION_CODE,
    },
    ...mapped,
  ];

  memoryCache.set(cacheKey, {
    value: withNcr,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
  return withNcr;
}

export async function getPsgcCitiesByProvince(
  provinceCode: string
): Promise<PsgcLocationItem[]> {
  const cleanCode = provinceCode.trim();
  if (!cleanCode) return [];

  const cacheKey = `cities:${cleanCode}`;
  const cached = memoryCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const endpoint =
    cleanCode === NCR_PROVINCE_CODE
      ? `/regions/${NCR_REGION_CODE}/cities-municipalities.json`
      : `/provinces/${encodeURIComponent(cleanCode)}/cities-municipalities.json`;

  const raw = await fetchPsgcJson<Array<{ code: string; name: string }>>(endpoint);
  const items = sortByName(
    raw.map((c) => ({
      code: String(c.code),
      name: String(c.name),
    }))
  );

  memoryCache.set(cacheKey, {
    value: items,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
  return items;
}

export async function getPsgcBarangaysByCity(
  cityCode: string
): Promise<PsgcLocationItem[]> {
  const cleanCode = cityCode.trim();
  if (!cleanCode) return [];

  const cacheKey = `barangays:${cleanCode}`;
  const cached = memoryCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const raw = await fetchPsgcJson<Array<{ code: string; name: string }>>(
    `/cities-municipalities/${encodeURIComponent(cleanCode)}/barangays.json`
  );
  const items = sortByName(
    raw.map((b) => ({
      code: String(b.code),
      name: String(b.name),
    }))
  );

  memoryCache.set(cacheKey, {
    value: items,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
  return items;
}

export async function validatePsgcAddressHierarchy(input: {
  provinceCode?: string | null;
  cityCode?: string | null;
  barangayCode?: string | null;
  province: string;
  municipality: string;
  barangay: string;
}): Promise<{ valid: boolean; reason?: string; unavailable?: boolean }> {
  const pCode = input.provinceCode?.trim();
  const cCode = input.cityCode?.trim();
  const bCode = input.barangayCode?.trim();

  if (!pCode || !cCode || !bCode) {
    return { valid: true };
  }

  try {
    const provinces = await getPsgcProvinces();
    const matchedProvince = provinces.find((p) => p.code === pCode);
    if (!matchedProvince) {
      return { valid: false, reason: "Selected province is not valid." };
    }

    const cities = await getPsgcCitiesByProvince(pCode);
    const matchedCity = cities.find((c) => c.code === cCode);
    if (!matchedCity) {
      return {
        valid: false,
        reason: "Selected city/municipality does not belong to the selected province.",
      };
    }

    const barangays = await getPsgcBarangaysByCity(cCode);
    const matchedBrgy = barangays.find((b) => b.code === bCode);
    if (!matchedBrgy) {
      return {
        valid: false,
        reason: "Selected barangay does not belong to the selected city/municipality.",
      };
    }

    return { valid: true };
  } catch (err) {
    if (err instanceof PsgcUnavailableError) {
      return { valid: true, unavailable: true };
    }
    throw err;
  }
}

export function formatBarangayWithDetails(
  barangay: string,
  addressDetails?: string | null
): string {
  const cleanBrgy = barangay.trim();
  const cleanDetails = addressDetails?.trim() || "";
  if (!cleanDetails) return cleanBrgy.slice(0, 80);
  return `${cleanDetails}, ${cleanBrgy}`.slice(0, 80);
}

export async function resolveAndValidatePsgcAddress(input: {
  province: string;
  municipality: string;
  barangay: string;
  provinceCode?: string | null;
  cityCode?: string | null;
  barangayCode?: string | null;
  addressDetails?: string | null;
  manualAddressFallback?: boolean;
}): Promise<
  | { ok: true; province: string; municipality: string; barangay: string }
  | { ok: false; error: string }
> {
  if (!input.manualAddressFallback) {
    const check = await validatePsgcAddressHierarchy({
      provinceCode: input.provinceCode,
      cityCode: input.cityCode,
      barangayCode: input.barangayCode,
      province: input.province,
      municipality: input.municipality,
      barangay: input.barangay,
    });
    if (!check.valid) {
      return { ok: false, error: check.reason || "Invalid PSGC address selection." };
    }
  }

  return {
    ok: true,
    province: input.province.trim(),
    municipality: input.municipality.trim(),
    barangay: formatBarangayWithDetails(input.barangay, input.addressDetails),
  };
}
