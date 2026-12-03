export type MapLayerMode = "street" | "satellite";

export interface TileLayerConfig {
  url: string;
  attribution: string;
  maxZoom: number;
  label: string;
}

export const STREET_TILE_CONFIG: TileLayerConfig = {
  url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: "&copy; OpenStreetMap contributors",
  maxZoom: 19,
  label: "Street View",
};

const DEFAULT_SATELLITE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const DEFAULT_SATELLITE_ATTRIBUTION =
  "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community";

export function getSatelliteTileConfig(): TileLayerConfig | null {
  if (process.env.NEXT_PUBLIC_SATELLITE_DISABLED === "true") {
    return null;
  }
  const url = process.env.NEXT_PUBLIC_SATELLITE_TILE_URL?.trim() || DEFAULT_SATELLITE_URL;
  if (!url) return null;

  return {
    url,
    attribution:
      process.env.NEXT_PUBLIC_SATELLITE_TILE_ATTRIBUTION?.trim() ||
      DEFAULT_SATELLITE_ATTRIBUTION,
    maxZoom: 19,
    label: "Satellite View",
  };
}
