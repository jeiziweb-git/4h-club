export type EventTimeframe = "upcoming" | "past" | "all";

export interface SortableEvent {
  id: number;
  eventDate: Date | string;
  endDate?: Date | string | null;
}

const MANILA_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Returns the YYYY-MM-DD calendar date in Asia/Manila timezone.
 */
export function toManilaDateString(dateInput: Date | string): string {
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
  return MANILA_DATE_FORMATTER.format(dt);
}

/**
 * Determines whether an event is upcoming (including ongoing multi-day events
 * whose endDate in Asia/Manila is today or later).
 */
export function isEventUpcoming(
  event: Pick<SortableEvent, "eventDate" | "endDate">,
  now: Date = new Date(),
): boolean {
  const todayManila = toManilaDateString(now);
  const effectiveEnd = event.endDate ?? event.eventDate;
  return toManilaDateString(effectiveEnd) >= todayManila;
}

/**
 * Sorts events according to timeframe:
 * - all / past: newest eventDate first (descending), tie-broken by id desc
 * - upcoming: nearest upcoming eventDate first (ascending), tie-broken by id asc
 */
export function sortEventsForTimeframe<T extends SortableEvent>(
  events: readonly T[],
  timeframe: EventTimeframe,
): T[] {
  const copy = [...events];
  copy.sort((a, b) => {
    const aMs = new Date(a.eventDate).getTime();
    const bMs = new Date(b.eventDate).getTime();
    if (aMs !== bMs) {
      return timeframe === "upcoming" ? aMs - bMs : bMs - aMs;
    }
    return timeframe === "upcoming" ? a.id - b.id : b.id - a.id;
  });
  return copy;
}
