import { NextResponse } from "next/server";
import {
  PsgcUnavailableError,
  getPsgcBarangaysByCity,
  getPsgcCitiesByProvince,
  getPsgcProvinces,
} from "@/lib/psgc";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");

    if (type === "provinces") {
      const items = await getPsgcProvinces();
      return NextResponse.json(
        { items },
        { headers: { "Cache-Control": "public, max-age=3600" } }
      );
    }

    if (type === "cities") {
      const provinceCode = (searchParams.get("provinceCode") || "").trim();
      if (!provinceCode) {
        return NextResponse.json(
          { error: "provinceCode is required." },
          { status: 400 }
        );
      }
      const items = await getPsgcCitiesByProvince(provinceCode);
      return NextResponse.json(
        { items },
        { headers: { "Cache-Control": "public, max-age=3600" } }
      );
    }

    if (type === "barangays") {
      const cityCode = (searchParams.get("cityCode") || "").trim();
      if (!cityCode) {
        return NextResponse.json(
          { error: "cityCode is required." },
          { status: 400 }
        );
      }
      const items = await getPsgcBarangaysByCity(cityCode);
      return NextResponse.json(
        { items },
        { headers: { "Cache-Control": "public, max-age=3600" } }
      );
    }

    return NextResponse.json({ error: "Invalid PSGC query type." }, { status: 400 });
  } catch (err) {
    if (err instanceof PsgcUnavailableError) {
      return NextResponse.json(
        { error: err.message },
        { status: 503 }
      );
    }
    console.error("PSGC proxy error:", err);
    return NextResponse.json(
      { error: "Failed to load Philippine location data." },
      { status: 500 }
    );
  }
}
