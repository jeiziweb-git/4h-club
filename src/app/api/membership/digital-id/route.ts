import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { clearMemberIdSessionCookie } from "@/lib/auth";
import { loadAuthorizedDigitalId } from "@/lib/digital-id-server";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const verifyNumber = searchParams.get("verify");

  // Public non-PII QR verification endpoint
  if (verifyNumber) {
    const db = await getDb();
    const member = await db.query.members.findFirst({
      where: (m) => eq(m.membershipNumber, verifyNumber.toUpperCase()),
    });
    if (!member) {
      return NextResponse.json({ valid: false }, { status: 404 });
    }
    if (member.isRevoked) {
      return NextResponse.json({
        valid: false,
        status: "revoked",
        membershipNumber: member.membershipNumber,
        approvalStatus: "revoked",
        verificationStatus: member.verificationStatus,
      });
    }
    if (member.isArchived) {
      return NextResponse.json({
        valid: false,
        status: "archived",
        membershipNumber: member.membershipNumber,
        approvalStatus: "archived",
        verificationStatus: member.verificationStatus,
      });
    }
    return NextResponse.json({
      valid: member.approvalStatus === "approved",
      status: member.approvalStatus,
      membershipNumber: member.membershipNumber,
      approvalStatus: member.approvalStatus,
      verificationStatus: member.verificationStatus,
      issuedAt: member.createdAt,
    });
  }

  // Authenticated Digital ID retrieval
  const result = await loadAuthorizedDigitalId();
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(result.payload, { headers: NO_STORE_HEADERS });
}

export async function DELETE() {
  await clearMemberIdSessionCookie();
  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}
