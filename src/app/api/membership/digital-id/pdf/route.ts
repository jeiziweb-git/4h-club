import { NextResponse } from "next/server";
import { loadAuthorizedDigitalId } from "@/lib/digital-id-server";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
};

/**
 * Member-scoped endpoint for Printable Digital ID data.
 * Strictly authorizes using the OTP-verified HTTP-only member session cookie
 * and never accepts an arbitrary member ID from the client.
 */
export async function GET() {
  const result = await loadAuthorizedDigitalId();
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(result.payload, { headers: NO_STORE_HEADERS });
}
