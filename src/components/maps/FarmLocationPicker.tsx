"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Layers, Loader2, MapPin, RotateCcw, Search, Trash2, X } from "lucide-react";
import {
  getSatelliteTileConfig,
  STREET_TILE_CONFIG,
  type MapLayerMode,
} from "@/lib/farm-map-layers";

export interface FarmLocationValue {
  lat: number | null;
  lng: number | null;
  label?: string | null;
}

export interface FarmLocationPickerProps {
  value: FarmLocationValue;
  onChange: (next: FarmLocationValue) => void;
  initialCenter?: [number, number];
  initialZoom?: number;
  disabled?: boolean;
  allowSatellite?: boolean;
  className?: string;
}

interface GeocoderSuggestion {
  id: string;
  label: string;
  sublabel: string;
  lat: number;
  lng: number;
}

const DEFAULT_CENTER: [number, number] = [13.4117, 121.1803]; // Calapan City, Oriental Mindoro
const DEFAULT_ZOOM = 12;
const GEOCODER_URL =
  process.env.NEXT_PUBLIC_GEOCODER_URL || "https://photon.komoot.io/api/";

function createPinIcon(): L.DivIcon {
  return L.divIcon({
    className: "fourh-map-pin",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;transform:translate(-50%,-100%);">
      <svg width="28" height="34" viewBox="0 0 28 34" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M14 0C6.268 0 0 6.268 0 14C0 24.5 14 34 14 34C14 34 28 24.5 28 14C28 6.268 21.732 0 14 0Z" fill="#172E23"/>
        <circle cx="14" cy="13.5" r="5.5" fill="#DCEB97"/>
      </svg>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function formatPhotonFeature(props: Record<string, unknown>): {
  label: string;
  sublabel: string;
} {
  const parts = [
    props.name,
    props.street,
    props.district || props.locality,
    props.city || props.county,
    props.state,
    props.country,
  ]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .filter((v, idx, arr) => arr.indexOf(v) === idx);

  const label = parts.slice(0, 3).join(", ") || "Selected Place";
  const sublabel = parts.slice(1).join(", ");
  return { label, sublabel };
}

export function FarmLocationPicker({
  value,
  onChange,
  initialCenter = DEFAULT_CENTER,
  initialZoom = DEFAULT_ZOOM,
  disabled = false,
  allowSatellite = false,
  className = "",
}: FarmLocationPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const valueRef = useRef(value);
  const disabledRef = useRef(disabled);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [suggestions, setSuggestions] = useState<GeocoderSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const [layerMode, setLayerMode] = useState<MapLayerMode>("street");
  const [satelliteUnavailable, setSatelliteUnavailable] = useState(false);
  const satelliteConfig = getSatelliteTileConfig();

  const hasCoords =
    typeof value.lat === "number" &&
    Number.isFinite(value.lat) &&
    typeof value.lng === "number" &&
    Number.isFinite(value.lng);

  // Initialize Leaflet map once
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const startLat =
      typeof valueRef.current.lat === "number" ? valueRef.current.lat : initialCenter[0];
    const startLng =
      typeof valueRef.current.lng === "number" ? valueRef.current.lng : initialCenter[1];
    const startZoom =
      typeof valueRef.current.lat === "number" ? Math.max(initialZoom, 15) : initialZoom;

    const map = L.map(container, {
      center: [startLat, startLng],
      zoom: startZoom,
      zoomControl: true,
    });

    tileLayerRef.current = L.tileLayer(STREET_TILE_CONFIG.url, {
      attribution: STREET_TILE_CONFIG.attribution,
      maxZoom: STREET_TILE_CONFIG.maxZoom,
    }).addTo(map);

    map.on("click", (e: L.LeafletMouseEvent) => {
      if (disabledRef.current) return;
      const lat = Number(e.latlng.lat.toFixed(6));
      const lng = Number(e.latlng.lng.toFixed(6));
      onChangeRef.current({
        lat,
        lng,
        label: valueRef.current.label ?? null,
      });
    });

    mapRef.current = map;

    // Recalculate size after modal transition settles and on container resize
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            map.invalidateSize();
          })
        : null;
    resizeObserver?.observe(container);

    return () => {
      window.clearTimeout(timer);
      resizeObserver?.disconnect();
      tileLayerRef.current?.remove();
      tileLayerRef.current = null;
      markerRef.current?.remove();
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Initialize once per mount
  }, []);

  // Switch between Street View (OpenStreetMap) and Satellite View
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    tileLayerRef.current?.remove();
    const useSatellite =
      allowSatellite && layerMode === "satellite" && satelliteConfig !== null;
    const cfg = useSatellite ? satelliteConfig : STREET_TILE_CONFIG;

    const nextLayer = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
    });

    if (useSatellite) {
      let errorCount = 0;
      nextLayer.on("tileerror", () => {
        errorCount += 1;
        if (errorCount >= 3) {
          setSatelliteUnavailable(true);
        }
      });
      nextLayer.on("tileload", () => {
        setSatelliteUnavailable(false);
      });
    }

    nextLayer.addTo(map);
    tileLayerRef.current = nextLayer;
  }, [allowSatellite, layerMode, satelliteConfig]);

  // Sync single draggable marker with value
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (
      typeof value.lat === "number" &&
      Number.isFinite(value.lat) &&
      typeof value.lng === "number" &&
      Number.isFinite(value.lng)
    ) {
      const latLng: L.LatLngExpression = [value.lat, value.lng];
      if (!markerRef.current) {
        const marker = L.marker(latLng, {
          draggable: !disabled,
          icon: createPinIcon(),
        }).addTo(map);

        marker.on("dragend", () => {
          if (disabledRef.current) return;
          const pos = marker.getLatLng();
          onChangeRef.current({
            lat: Number(pos.lat.toFixed(6)),
            lng: Number(pos.lng.toFixed(6)),
            label: valueRef.current.label ?? null,
          });
        });

        markerRef.current = marker;
      } else {
        markerRef.current.setLatLng(latLng);
        if (markerRef.current.dragging) {
          if (disabled) markerRef.current.dragging.disable();
          else markerRef.current.dragging.enable();
        }
      }
    } else if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }
  }, [value.lat, value.lng, disabled]);

  const runSearch = useCallback(async (query: string) => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setSearchError("");
      return;
    }

    setSearching(true);
    setSearchError("");
    try {
      const url = new URL(GEOCODER_URL);
      url.searchParams.set("q", trimmed);
      url.searchParams.set("lat", String(DEFAULT_CENTER[0]));
      url.searchParams.set("lon", String(DEFAULT_CENTER[1]));
      url.searchParams.set("limit", "6");

      const res = await fetch(url.toString(), {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: Record<string, unknown>;
        }>;
      };

      const rawFeatures = data.features || [];
      // Prioritize Philippine results while preserving provider order within matches
      const mapped: GeocoderSuggestion[] = rawFeatures
        .map((f, idx) => {
          const coords = f.geometry?.coordinates;
          if (!coords || coords.length < 2) return null;
          const [lng, lat] = coords;
          const props = f.properties || {};
          const { label, sublabel } = formatPhotonFeature(props);
          const isPh =
            String(props.countrycode || "").toUpperCase() === "PH" ||
            String(props.country || "").toLowerCase().includes("philippines");
          return {
            id: `${lat}-${lng}-${idx}`,
            label,
            sublabel,
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6)),
            isPh,
          };
        })
        .filter((x): x is GeocoderSuggestion & { isPh: boolean } => x !== null)
        .sort((a, b) => Number(b.isPh) - Number(a.isPh))
        .map(({ id, label, sublabel, lat, lng }) => ({
          id,
          label,
          sublabel,
          lat,
          lng,
        }));

      setSuggestions(mapped);
      setActiveSuggestionIdx(mapped.length > 0 ? 0 : -1);
      setShowSuggestions(true);
    } catch {
      setSuggestions([]);
      setSearchError(
        "Location search is currently unavailable. Click directly on the map to place a pin."
      );
      setShowSuggestions(true);
    } finally {
      setSearching(false);
    }
  }, []);

  // Debounced autocomplete search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      return;
    }
    const handle = window.setTimeout(() => {
      void runSearch(trimmed);
    }, 350);
    return () => window.clearTimeout(handle);
  }, [searchQuery, runSearch]);

  function handleSelectSuggestion(item: GeocoderSuggestion) {
    setShowSuggestions(false);
    setSearchQuery(item.label);
    onChange({
      lat: item.lat,
      lng: item.lng,
      label: item.label,
    });
    mapRef.current?.setView([item.lat, item.lng], 15, { animate: true });
  }

  function handleResetView() {
    if (hasCoords && value.lat !== null && value.lng !== null) {
      mapRef.current?.setView([value.lat, value.lng], 15, { animate: true });
    } else {
      mapRef.current?.setView(initialCenter, initialZoom, { animate: true });
    }
  }

  function handleClearPin() {
    onChange({ lat: null, lng: null, label: null });
  }

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      {/* Search Bar */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#828D6C]"
          aria-hidden="true"
        />
        <input
          type="text"
          disabled={disabled}
          value={searchQuery}
          onChange={(e) => {
            const val = e.target.value;
            setSearchQuery(val);
            if (val.trim().length < 2) {
              setSuggestions([]);
              setShowSuggestions(false);
              setSearchError("");
            }
          }}
          onFocus={() => {
            if (suggestions.length > 0 || searchError) setShowSuggestions(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && suggestions.length > 0) {
              e.preventDefault();
              setShowSuggestions(true);
              setActiveSuggestionIdx((i) => Math.min(suggestions.length - 1, i + 1));
            } else if (e.key === "ArrowUp" && suggestions.length > 0) {
              e.preventDefault();
              setActiveSuggestionIdx((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter") {
              if (showSuggestions && activeSuggestionIdx >= 0 && suggestions[activeSuggestionIdx]) {
                e.preventDefault();
                handleSelectSuggestion(suggestions[activeSuggestionIdx]);
              } else {
                e.preventDefault();
                void runSearch(searchQuery);
              }
            } else if (e.key === "Escape") {
              setShowSuggestions(false);
            }
          }}
          placeholder="Search barangay, municipality, or place..."
          aria-label="Search farm location"
          className="h-11 w-full rounded-full border border-[#172E23]/20 bg-white pr-10 pl-10 text-sm text-[#202520] placeholder:text-[#202520]/45 focus:border-[#172E23] focus:outline-none focus:ring-2 focus:ring-[#172E23]/20 disabled:opacity-60"
        />
        {searching ? (
          <Loader2
            className="absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 animate-spin text-[#828D6C]"
            aria-hidden="true"
          />
        ) : (
          searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSuggestions([]);
                setShowSuggestions(false);
                setSearchError("");
              }}
              aria-label="Clear location search"
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-[#828D6C] hover:bg-[#F5F4EE] hover:text-[#172E23]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )
        )}

        {showSuggestions && (
          <div className="absolute right-0 left-0 z-[1000] mt-1.5 max-h-60 overflow-y-auto rounded-2xl border border-[#172E23]/12 bg-white p-1.5 shadow-lg">
            {searchError ? (
              <p className="px-3 py-2 text-xs text-amber-800">{searchError}</p>
            ) : suggestions.length === 0 ? (
              <p className="px-3 py-2 text-xs text-[#828D6C]">
                No matching places found. Try clicking directly on the map.
              </p>
            ) : (
              <ul role="listbox" aria-label="Location suggestions">
                {suggestions.map((item, idx) => (
                  <li key={item.id} role="option" aria-selected={idx === activeSuggestionIdx}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveSuggestionIdx(idx)}
                      onClick={() => handleSelectSuggestion(item)}
                      className={`flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                        idx === activeSuggestionIdx
                          ? "bg-[#172E23] text-white"
                          : "text-[#172E23] hover:bg-[#F5F4EE]"
                      }`}
                    >
                      <MapPin
                        className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                          idx === activeSuggestionIdx ? "text-[#DCEB97]" : "text-[#828D6C]"
                        }`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{item.label}</span>
                        {item.sublabel && (
                          <span
                            className={`block truncate text-[11px] ${
                              idx === activeSuggestionIdx ? "text-white/75" : "text-[#828D6C]"
                            }`}
                          >
                            {item.sublabel}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Interactive Leaflet Map */}
      <div className="relative overflow-hidden rounded-2xl border border-[#172E23]/15 bg-[#E9E9E1]">
        {allowSatellite && (
          <div
            className="absolute top-2.5 right-2.5 z-[1000] flex items-center gap-1 rounded-full border border-[#172E23]/15 bg-white/95 p-1 shadow-sm backdrop-blur-sm"
            role="group"
            aria-label="Map layer mode"
          >
            <Layers className="ml-1.5 h-3.5 w-3.5 text-[#828D6C]" aria-hidden="true" />
            <button
              type="button"
              onClick={() => {
                setLayerMode("street");
                setSatelliteUnavailable(false);
              }}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                layerMode === "street"
                  ? "bg-[#172E23] text-white"
                  : "text-[#172E23] hover:bg-[#F5F4EE]"
              }`}
            >
              Street
            </button>
            <button
              type="button"
              disabled={!satelliteConfig}
              onClick={() => setLayerMode("satellite")}
              title={
                satelliteConfig
                  ? "Switch to Satellite imagery"
                  : "Satellite imagery is not configured"
              }
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
                layerMode === "satellite" && satelliteConfig
                  ? "bg-[#172E23] text-white"
                  : "text-[#172E23] hover:bg-[#F5F4EE]"
              }`}
            >
              Satellite
            </button>
          </div>
        )}

        {allowSatellite &&
          layerMode === "satellite" &&
          (!satelliteConfig || satelliteUnavailable) && (
            <div className="absolute right-2.5 bottom-7 left-2.5 z-[1000] flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50/95 px-3 py-2 text-[11px] text-amber-950 shadow-sm">
            <span>
              Satellite imagery is temporarily unavailable. You can switch back to Street
              View anytime.
            </span>
            <button
              type="button"
              onClick={() => setLayerMode("street")}
              className="shrink-0 rounded-full border border-amber-300 bg-white px-2.5 py-0.5 font-semibold text-amber-950 hover:bg-amber-100"
            >
              Street View
            </button>
          </div>
        )}

        <div
          ref={mapContainerRef}
          className="h-[300px] w-full sm:h-[360px] lg:h-[400px]"
          aria-label="Interactive farm location map"
        />
      </div>

      {/* Selected Location Summary */}
      <div className="rounded-2xl border border-[#172E23]/12 bg-[#F5F4EE]/70 p-3.5 text-xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-semibold uppercase tracking-[0.1em] text-[#828D6C]">
              Selected Location
            </p>
            <p className="mt-0.5 font-medium text-[#172E23]">
              {hasCoords
                ? value.label || "Custom map pin"
                : "No pin placed yet — search above or click on the map"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleResetView}
              className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/20 bg-white px-3 py-1 text-[11px] font-medium text-[#172E23] hover:bg-[#F5F4EE]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset View
            </button>
            {hasCoords && !disabled && (
              <button
                type="button"
                onClick={handleClearPin}
                className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-white px-3 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                Clear Pin
              </button>
            )}
          </div>
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-[#172E23]/10 bg-white px-3 py-1.5">
            <span className="text-[10px] uppercase tracking-wider text-[#828D6C]">
              Latitude
            </span>
            <p className="font-mono font-semibold text-[#172E23]">
              {hasCoords && value.lat !== null ? value.lat.toFixed(6) : "—"}
            </p>
          </div>
          <div className="rounded-xl border border-[#172E23]/10 bg-white px-3 py-1.5">
            <span className="text-[10px] uppercase tracking-wider text-[#828D6C]">
              Longitude
            </span>
            <p className="font-mono font-semibold text-[#172E23]">
              {hasCoords && value.lng !== null ? value.lng.toFixed(6) : "—"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
