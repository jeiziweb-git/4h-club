import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth";
import { MemberProfileClient } from "./MemberProfileClient";

export const dynamic = "force-dynamic";

export default async function MemberProfilePage({
  params,
}: {
  params: Promise<{ memberId: string }>;
}) {
  const session = await getAdminSession();
  if (!session) {
    redirect("/admin");
  }

  const { memberId } = await params;
  const parsedId = Number(memberId);

  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-[#172E23]/12 bg-white p-12 text-center text-sm text-[#828D6C]">
          Loading member profile...
        </div>
      }
    >
      <MemberProfileClient
        memberId={Number.isInteger(parsedId) ? parsedId : 0}
        adminName={session.name}
        adminRole={session.role}
      />
    </Suspense>
  );
}
