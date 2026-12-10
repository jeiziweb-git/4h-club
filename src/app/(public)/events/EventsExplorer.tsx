"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, List, MapPin } from "lucide-react";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { isEventUpcoming, sortEventsForTimeframe } from "@/lib/event-sorting";
import { UI } from "@/lib/ui";

interface PublicEvent {
  id: number;
  slug: string;
  title: string;
  summary: string;
  eventDate: string;
  endDate?: string | null;
  location: string;
  province: string;
  category: string;
  imageUrl?: string | null;
}

export function EventsExplorer({ events }: { events: PublicEvent[] }) {
  const [view, setView] = useState<"list" | "calendar">("list");
  const [timeframe, setTimeframe] = useState<"upcoming" | "past" | "all">("upcoming");
  const [category, setCategory] = useState<string>("all");
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const [nowMs] = useState(() => Date.now());

  const filtered = useMemo(() => {
    const now = new Date(nowMs);
    const matching = events.filter((ev) => {
      const upcoming = isEventUpcoming(ev, now);
      if (timeframe === "upcoming" && !upcoming) return false;
      if (timeframe === "past" && upcoming) return false;
      if (category !== "all" && ev.category !== category) return false;
      return true;
    });
    return sortEventsForTimeframe(matching, timeframe);
  }, [events, timeframe, category, nowMs]);

  const calendarDays = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ day: number | null; events: PublicEvent[] }> = [];

    for (let i = 0; i < firstDay; i++) {
      cells.push({ day: null, events: [] });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dayEvents = events.filter((ev) => {
        const dt = new Date(ev.eventDate);
        return dt.getFullYear() === year && dt.getMonth() === month && dt.getDate() === d;
      });
      cells.push({ day: d, events: dayEvents });
    }
    return cells;
  }, [events, monthCursor]);

  function handleTimeframeChange(t: "upcoming" | "past" | "all") {
    setTimeframe(t);
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }

  function handleViewChange(v: "list" | "calendar") {
    setView(v);
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }

  return (
    <div className="space-y-8">
      {/* Controls */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#172E23]/15 pb-5 md:flex-row md:items-center">
        <div className="flex flex-wrap items-center gap-2">
          {(["upcoming", "past", "all"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => handleTimeframeChange(t)}
              className={`capitalize ${timeframe === t ? UI.chipActive : UI.chipInactive}`}
            >
              {t}
            </button>
          ))}

          <CustomSelect
            aria-label="Filter by event category"
            value={category}
            onValueChange={setCategory}
            options={[
              { value: "all", label: "All Categories" },
              { value: "training", label: "Training" },
              { value: "assembly", label: "Assembly" },
              { value: "field_day", label: "Field Day" },
              { value: "community", label: "Community" },
            ]}
            className="min-w-[11rem]"
          />
        </div>

        <div className="inline-flex rounded-full border border-[#172E23]/20 bg-white p-1">
          <button
            type="button"
            onClick={() => handleViewChange("list")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
              view === "list" ? "bg-[#172E23] text-white" : "text-[#172E23]"
            }`}
          >
            <List className="h-4 w-4" aria-hidden="true" />
            List
          </button>
          <button
            type="button"
            onClick={() => handleViewChange("calendar")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
              view === "calendar" ? "bg-[#172E23] text-white" : "text-[#172E23]"
            }`}
          >
            <CalendarIcon className="h-4 w-4" aria-hidden="true" />
            Calendar
          </button>
        </div>
      </div>

      {view === "list" ? (
        filtered.length > 0 ? (
          <div className="divide-y divide-[#18382B]/15 border-t border-b border-[#18382B]/15 bg-white px-6">
            {filtered.map((ev) => {
              const dt = new Date(ev.eventDate);
              return (
                <article
                  key={ev.id}
                  className="grid grid-cols-1 gap-4 py-6 sm:grid-cols-12 sm:items-center"
                >
                  <div className="sm:col-span-2">
                    <p className="text-xs font-semibold uppercase tracking-widest text-[#738269]">
                      {dt.toLocaleDateString("en-US", { month: "short", year: "numeric" })}
                    </p>
                    <p className="font-serif text-3xl font-medium text-[#18382B]">
                      {dt.toLocaleDateString("en-US", { day: "2-digit" })}
                    </p>
                  </div>
                  <div className="sm:col-span-7 flex items-start gap-4">
                    {ev.imageUrl && (
                      <img
                        src={ev.imageUrl}
                        alt={ev.title}
                        loading="lazy"
                        className="hidden h-16 w-24 shrink-0 rounded-lg border border-[#18382B]/15 object-cover sm:block"
                      />
                    )}
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#BD9455]">
                        {ev.category.replace("_", " ")}
                      </span>
                      <h2 className="mt-1 text-lg font-semibold text-[#18382B]">
                        <Link href={`/events/${ev.slug}`} className="hover:underline">
                          {ev.title}
                        </Link>
                      </h2>
                      <p className="mt-1 text-sm text-[#202923]/75">{ev.summary}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-4 sm:col-span-3 sm:justify-end">
                    <span className="inline-flex items-center gap-1.5 text-xs text-[#738269]">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {ev.location}, {ev.province}
                    </span>
                    <Link
                      href={`/events/${ev.slug}`}
                      className="text-sm font-medium text-[#18382B] underline underline-offset-4"
                    >
                      View
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-sm border border-[#18382B]/15 bg-white p-10 text-center">
            <p className="text-base font-medium text-[#18382B]">
              No {timeframe !== "all" ? timeframe : ""} events match your selection.
            </p>
            <p className="mt-1 text-sm text-[#738269]">
              Published events created by administrators will appear here.
            </p>
          </div>
        )
      ) : (
        <div className="rounded-2xl border border-[#172E23]/15 bg-white p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[#18382B]">
              {monthCursor.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() =>
                  setMonthCursor(
                    (d) => new Date(d.getFullYear(), d.getMonth() - 1, 1)
                  )
                }
                className="rounded-full border border-[#172E23]/20 p-2 text-[#172E23] hover:bg-[#F5F4EE]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() =>
                  setMonthCursor(
                    (d) => new Date(d.getFullYear(), d.getMonth() + 1, 1)
                  )
                }
                className="rounded-full border border-[#172E23]/20 p-2 text-[#172E23] hover:bg-[#F5F4EE]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-t border-l border-[#18382B]/15 text-xs">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div
                key={d}
                className="border-r border-b border-[#18382B]/15 bg-[#F7F6F0] px-2 py-2 font-semibold uppercase tracking-wider text-[#738269]"
              >
                {d}
              </div>
            ))}
            {calendarDays.map((cell, idx) => (
              <div
                key={idx}
                className="min-h-[88px] border-r border-b border-[#18382B]/15 p-1.5 sm:p-2"
              >
                {cell.day && (
                  <>
                    <span className="font-medium text-[#202923]/75">{cell.day}</span>
                    <div className="mt-1 space-y-1">
                      {cell.events.map((ev) => (
                        <Link
                          key={ev.id}
                          href={`/events/${ev.slug}`}
                          className="block truncate rounded-sm bg-[#18382B] px-1.5 py-0.5 text-[11px] text-[#F7F6F0] hover:bg-[#202923]"
                        >
                          {ev.title}
                        </Link>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
