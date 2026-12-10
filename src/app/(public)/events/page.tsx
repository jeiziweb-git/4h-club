import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { EventsExplorer } from "./EventsExplorer";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = buildPageMetadata({
  title: "Events Calendar",
  description:
    "Explore upcoming and past 4-H trainings, provincial assemblies, and agricultural field days in Calapan City.",
  path: "/events",
});

export default async function EventsPage() {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.events)
    .where(eq(schema.events.isPublished, true))
    .orderBy(desc(schema.events.eventDate), desc(schema.events.id));

  const serialized = rows.map((e) => ({
    ...e,
    eventDate: e.eventDate.toISOString(),
    endDate: e.endDate ? e.endDate.toISOString() : null,
  }));

  return (
    <div className="bg-[#F6F5F0] text-[#17231D]">
      <div className="mx-auto max-w-[1440px] px-4 pt-10 pb-16 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-6 border-b border-[#17231D]/15 pb-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#163B2B]">
              Chronological Schedule
            </p>
            <h1 className="display-lg mt-2 font-semibold text-[#17231D]">
              Events &amp; Field Days
            </h1>
          </div>
          <div className="flex flex-col gap-2 lg:col-span-5 lg:items-end lg:text-right">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#BB9462]">
              {serialized.length} Published {serialized.length === 1 ? "Event" : "Events"}
            </span>
            <p className="max-w-md text-sm text-[#17231D]/75">
              Switch between chronological list and monthly calendar views to inspect
              upcoming trainings and past assemblies.
            </p>
          </div>
        </div>

        <div className="mt-8">
          <EventsExplorer events={serialized} />
        </div>
      </div>
    </div>
  );
}
