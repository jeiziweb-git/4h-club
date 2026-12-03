import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getPublicMemberProfileBySlug } from "@/lib/public-member-directory";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const ip = getClientIp(request);
    const rate = await checkRateLimit(`public_member_profile:${ip}`, 40, 1000 * 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please wait a moment." },
        { status: 429 }
      );
    }

    const { slug } = await context.params;
    const profile = await getPublicMemberProfileBySlug(slug);
    if (!profile) {
      return NextResponse.json(
        { error: "No publicly listed member profile found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ profile });
  } catch (err) {
    console.error("Public member profile GET error:", err);
    return NextResponse.json(
      { error: "Unable to load public member profile." },
      { status: 500 }
    );
  }
}
