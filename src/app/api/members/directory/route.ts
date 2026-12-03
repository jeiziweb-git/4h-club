import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { searchPublicMemberDirectory } from "@/lib/public-member-directory";

export async function GET(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = await checkRateLimit(`public_member_dir:${ip}`, 30, 1000 * 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many directory searches. Please wait a moment and try again." },
        { status: 429 }
      );
    }

    const { searchParams } = new URL(request.url);
    const query = (searchParams.get("q") || "").trim().replace(/\s+/g, " ");
    const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);

    if (query.length < 2) {
      return NextResponse.json({
        items: [],
        total: 0,
        page: 1,
        pageSize: 12,
        queryRequired: true,
      });
    }

    const result = await searchPublicMemberDirectory({
      query,
      page,
      pageSize: 12,
    });

    return NextResponse.json({
      ...result,
      queryRequired: false,
    });
  } catch (err) {
    console.error("Public member directory GET error:", err);
    return NextResponse.json(
      { error: "Unable to search the Member Directory right now." },
      { status: 500 }
    );
  }
}
