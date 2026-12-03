import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import { getSatelliteTileConfig } from "@/lib/farm-map-layers";

/**
 * Super-Admin-only gate for the Farm Boundary Tracing prototype.
 * Does not read or write farm boundary records in Supabase during testing phase.
 */
export async function GET() {
  try {
    await requireAdminSession(["super_admin"]);
    const satellite = getSatelliteTileConfig();
    return NextResponse.json({
      authorized: true,
      mode: "testing_local_draft",
      satelliteAvailable: Boolean(satellite),
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json(
        { error: "Only Super Admin can access farm boundary tracing." },
        { status: 403 }
      );
    }
    return NextResponse.json(
      { error: "Unable to verify boundary tracing access." },
      { status: 500 }
    );
  }
}
