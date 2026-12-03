"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { UI } from "@/lib/ui";

export interface PsgcAddressValue {
  province: string;
  municipality: string;
  barangay: string;
  provinceCode?: string;
  cityCode?: string;
  barangayCode?: string;
  addressDetails?: string;
  manualAddressFallback?: boolean;
}

interface PsgcLocationItem {
  code: string;
  name: string;
  regionCode?: string;
}

interface PsgcAddressSelectorProps {
  value: PsgcAddressValue;
  onChange: (next: PsgcAddressValue) => void;
  defaultToCalapan?: boolean;
  disabled?: boolean;
  idPrefix?: string;
  includeAddressDetails?: boolean;
  compact?: boolean;
}

const DEFAULT_PROVINCE_NAME = "Oriental Mindoro";
const DEFAULT_CITY_NAME = "City of Calapan";

function normalizeName(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/^city of\s+/i, "")
    .replace(/\s+city$/i, "");
}

function findMatchingItem(items: PsgcLocationItem[], targetName: string): PsgcLocationItem | undefined {
  const exact = targetName.trim().toLowerCase();
  if (!exact) return undefined;
  const direct = items.find((item) => item.name.trim().toLowerCase() === exact);
  if (direct) return direct;
  const normalized = normalizeName(targetName);
  return items.find((item) => normalizeName(item.name) === normalized);
}

async function fetchPsgcLocations(
  params: Record<string, string>,
  signal?: AbortSignal
): Promise<PsgcLocationItem[]> {
  const qs = new URLSearchParams(params);
  const res = await fetch(`/api/psgc/locations?${qs.toString()}`, { signal });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || "Unable to load PSGC locations.");
  }
  const data = (await res.json()) as { items?: PsgcLocationItem[] };
  return Array.isArray(data.items) ? data.items : [];
}

export function PsgcAddressSelector({
  value,
  onChange,
  defaultToCalapan = false,
  disabled = false,
  idPrefix = "psgc",
  includeAddressDetails = true,
  compact = false,
}: PsgcAddressSelectorProps) {
  const [provinces, setProvinces] = useState<PsgcLocationItem[]>([]);
  const [cities, setCities] = useState<PsgcLocationItem[]>([]);
  const [barangays, setBarangays] = useState<PsgcLocationItem[]>([]);

  const [loadingProvinces, setLoadingProvinces] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);
  const [loadingBarangays, setLoadingBarangays] = useState(false);

  const [provinceError, setProvinceError] = useState<string | null>(null);
  const [cityError, setCityError] = useState<string | null>(null);
  const [barangayError, setBarangayError] = useState<string | null>(null);

  const [manualFallback, setManualFallback] = useState(Boolean(value.manualAddressFallback));
  const [reloadTick, setReloadTick] = useState(0);

  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    valueRef.current = value;
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    if (manualFallback) return;
    const controller = new AbortController();
    let cancelled = false;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoadingProvinces(true);
      setProvinceError(null);
      try {
        const items = await fetchPsgcLocations({ type: "provinces" }, controller.signal);
        if (cancelled) return;
        setProvinces(items);

        const current = valueRef.current;
        if (!current.provinceCode) {
          const targetProvince =
            current.province || (defaultToCalapan ? DEFAULT_PROVINCE_NAME : "");
          const matched = targetProvince ? findMatchingItem(items, targetProvince) : undefined;
          if (matched) {
            onChangeRef.current({
              ...current,
              province: matched.name,
              provinceCode: matched.code,
            });
          }
        }
      } catch (err) {
        if (cancelled || controller.signal.aborted) return;
        setProvinceError(err instanceof Error ? err.message : "Failed to load provinces.");
      } finally {
        if (!cancelled) {
          setLoadingProvinces(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [defaultToCalapan, manualFallback, reloadTick]);

  useEffect(() => {
    const provinceCode = value.provinceCode;
    if (manualFallback || !provinceCode) return;
    const controller = new AbortController();
    let cancelled = false;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoadingCities(true);
      setCityError(null);
      try {
        const items = await fetchPsgcLocations(
          { type: "cities", provinceCode },
          controller.signal
        );
        if (cancelled) return;
        setCities(items);

        const current = valueRef.current;
        if (!current.cityCode && current.provinceCode === provinceCode) {
          const targetCity =
            current.municipality || (defaultToCalapan ? DEFAULT_CITY_NAME : "");
          const matched = targetCity ? findMatchingItem(items, targetCity) : undefined;
          if (matched) {
            onChangeRef.current({
              ...current,
              municipality: matched.name,
              cityCode: matched.code,
            });
          }
        }
      } catch (err) {
        if (cancelled || controller.signal.aborted) return;
        setCityError(
          err instanceof Error ? err.message : "Failed to load cities/municipalities."
        );
      } finally {
        if (!cancelled) {
          setLoadingCities(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [value.provinceCode, defaultToCalapan, manualFallback, reloadTick]);

  useEffect(() => {
    const cityCode = value.cityCode;
    if (manualFallback || !cityCode) return;
    const controller = new AbortController();
    let cancelled = false;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoadingBarangays(true);
      setBarangayError(null);
      try {
        const items = await fetchPsgcLocations(
          { type: "barangays", cityCode },
          controller.signal
        );
        if (cancelled) return;
        setBarangays(items);

        const current = valueRef.current;
        if (!current.barangayCode && current.cityCode === cityCode && current.barangay) {
          const matched = findMatchingItem(items, current.barangay);
          if (matched) {
            onChangeRef.current({
              ...current,
              barangay: matched.name,
              barangayCode: matched.code,
            });
          }
        }
      } catch (err) {
        if (cancelled || controller.signal.aborted) return;
        setBarangayError(err instanceof Error ? err.message : "Failed to load barangays.");
      } finally {
        if (!cancelled) {
          setLoadingBarangays(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [value.cityCode, manualFallback, reloadTick]);

  const provinceOptions = useMemo(
    () => provinces.map((p) => ({ value: p.code, label: p.name })),
    [provinces]
  );

  const cityOptions = useMemo(
    () => (value.provinceCode ? cities.map((c) => ({ value: c.code, label: c.name })) : []),
    [cities, value.provinceCode]
  );

  const barangayOptions = useMemo(
    () => (value.cityCode ? barangays.map((b) => ({ value: b.code, label: b.name })) : []),
    [barangays, value.cityCode]
  );

  const hasApiError = Boolean(provinceError || cityError || barangayError);

  const handleProvinceChange = (code: string) => {
    const matched = provinces.find((p) => p.code === code);
    if (!matched) return;
    setCities([]);
    setBarangays([]);
    setCityError(null);
    setBarangayError(null);
    onChange({
      ...value,
      province: matched.name,
      provinceCode: matched.code,
      municipality: "",
      cityCode: "",
      barangay: "",
      barangayCode: "",
      manualAddressFallback: false,
    });
  };

  const handleCityChange = (code: string) => {
    const matched = cities.find((c) => c.code === code);
    if (!matched) return;
    setBarangays([]);
    setBarangayError(null);
    onChange({
      ...value,
      municipality: matched.name,
      cityCode: matched.code,
      barangay: "",
      barangayCode: "",
      manualAddressFallback: false,
    });
  };

  const handleBarangayChange = (code: string) => {
    const matched = barangays.find((b) => b.code === code);
    if (!matched) return;
    onChange({
      ...value,
      barangay: matched.name,
      barangayCode: matched.code,
      manualAddressFallback: false,
    });
  };

  const enableManualFallback = () => {
    setManualFallback(true);
    onChange({
      ...value,
      provinceCode: "",
      cityCode: "",
      barangayCode: "",
      manualAddressFallback: true,
    });
  };

  const disableManualFallback = () => {
    setManualFallback(false);
    setProvinceError(null);
    setCityError(null);
    setBarangayError(null);
    onChange({
      ...value,
      manualAddressFallback: false,
    });
  };

  const labelClass = compact
    ? "text-xs font-semibold text-gray-600"
    : "text-sm font-medium text-[#172E23]";

  return (
    <div className="space-y-4">
      {(hasApiError || manualFallback) && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {manualFallback
                ? "Manual address entry is active. You can switch back to PSGC location lookup anytime."
                : provinceError || cityError || barangayError}
            </span>
            <div className="flex items-center gap-2">
              {!manualFallback && (
                <button
                  type="button"
                  onClick={() => setReloadTick((n) => n + 1)}
                  className="rounded-full border border-amber-300 bg-white px-3 py-1 font-semibold text-amber-900 transition hover:bg-amber-100"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={manualFallback ? disableManualFallback : enableManualFallback}
                className="rounded-full border border-amber-300 bg-white px-3 py-1 font-semibold text-amber-900 transition hover:bg-amber-100"
              >
                {manualFallback ? "Use PSGC Dropdowns" : "Enter Address Manually"}
              </button>
            </div>
          </div>
        </div>
      )}

      {manualFallback ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label htmlFor={`${idPrefix}-province-manual`} className={labelClass}>
              Province *
            </label>
            <input
              id={`${idPrefix}-province-manual`}
              type="text"
              required
              disabled={disabled}
              value={value.province}
              onChange={(e) =>
                onChange({ ...value, province: e.target.value, manualAddressFallback: true })
              }
              placeholder="e.g. Oriental Mindoro"
              className={UI.input}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`${idPrefix}-city-manual`} className={labelClass}>
              City / Municipality *
            </label>
            <input
              id={`${idPrefix}-city-manual`}
              type="text"
              required
              disabled={disabled}
              value={value.municipality}
              onChange={(e) =>
                onChange({ ...value, municipality: e.target.value, manualAddressFallback: true })
              }
              placeholder="e.g. City of Calapan"
              className={UI.input}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`${idPrefix}-barangay-manual`} className={labelClass}>
              Barangay *
            </label>
            <input
              id={`${idPrefix}-barangay-manual`}
              type="text"
              required
              disabled={disabled}
              value={value.barangay}
              onChange={(e) =>
                onChange({ ...value, barangay: e.target.value, manualAddressFallback: true })
              }
              placeholder="e.g. Ibaba East"
              className={UI.input}
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label htmlFor={`${idPrefix}-province`} className={labelClass}>
              Province *
            </label>
            <CustomSelect
              id={`${idPrefix}-province`}
              aria-label="Province"
              searchable
              searchPlaceholder="Search province..."
              required
              disabled={disabled || loadingProvinces}
              value={value.provinceCode || ""}
              onValueChange={handleProvinceChange}
              placeholder={
                loadingProvinces
                  ? "Loading provinces..."
                  : value.province || "Select province"
              }
              options={provinceOptions}
              size={compact ? "sm" : "md"}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`${idPrefix}-city`} className={labelClass}>
              City / Municipality *
            </label>
            <CustomSelect
              id={`${idPrefix}-city`}
              aria-label="City or Municipality"
              searchable
              searchPlaceholder="Search city or municipality..."
              required
              disabled={disabled || !value.provinceCode || loadingCities}
              value={value.cityCode || ""}
              onValueChange={handleCityChange}
              placeholder={
                !value.provinceCode
                  ? "Select province first"
                  : loadingCities
                    ? "Loading cities/municipalities..."
                    : cityOptions.length === 0
                      ? "No cities found"
                      : value.municipality || "Select city / municipality"
              }
              options={cityOptions}
              size={compact ? "sm" : "md"}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`${idPrefix}-barangay`} className={labelClass}>
              Barangay *
            </label>
            <CustomSelect
              id={`${idPrefix}-barangay`}
              aria-label="Barangay"
              searchable
              searchPlaceholder="Search barangay..."
              required
              disabled={disabled || !value.cityCode || loadingBarangays}
              value={value.barangayCode || ""}
              onValueChange={handleBarangayChange}
              placeholder={
                !value.cityCode
                  ? "Select city/municipality first"
                  : loadingBarangays
                    ? "Loading barangays..."
                    : barangayOptions.length === 0
                      ? "No barangays found"
                      : value.barangay || "Select barangay"
              }
              options={barangayOptions}
              size={compact ? "sm" : "md"}
            />
          </div>
        </div>
      )}

      {includeAddressDetails && (
        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-details`} className={labelClass}>
            House No. / Street / Purok / Sitio (Optional)
          </label>
          <input
            id={`${idPrefix}-details`}
            type="text"
            disabled={disabled}
            value={value.addressDetails || ""}
            onChange={(e) => onChange({ ...value, addressDetails: e.target.value })}
            placeholder="e.g. Purok 3, Maharlika St."
            className={UI.input}
            maxLength={80}
          />
        </div>
      )}
    </div>
  );
}
