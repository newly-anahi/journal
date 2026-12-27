import { DateTime } from "luxon";

import type { CalendarEvent, DeviceCalendar } from "./shell";

// Which of the phone's events a day holds. Dates are `YYYY-MM-DD`, and a `zone`
// is the phone's unless named.

const GOOGLE_ACCOUNT_TYPE = "com.google";

/** Both days included. */
export type DayRange = { first: string; last: string };

/** The range in epoch ms, a day wider each end: all-day ones sit in UTC. */
export const toPaddedMillis = (
  range: DayRange,
  zone = "system",
): { from: number; to: number } => {
  const first = DateTime.fromISO(range.first, { zone });
  const last = DateTime.fromISO(range.last, { zone });
  const from = first.minus({ days: 1 }).startOf("day");
  const to = last.plus({ days: 2 }).startOf("day");

  return { from: from.toMillis(), to: to.toMillis() };
};

const startMillis = (event: CalendarEvent): number => {
  if (!event.allDay) return event.start;

  return DateTime.fromISO(event.start, { zone: "utc" }).toMillis();
};

// All-day first, then by start, then by title.
const compareInDay = (a: CalendarEvent, b: CalendarEvent): number => {
  return (
    Number(b.allDay) - Number(a.allDay) ||
    startMillis(a) - startMillis(b) ||
    (a.title ?? "").localeCompare(b.title ?? "")
  );
};

// A day and its two midnights in epoch ms.
type Day = { date: string; start: number; end: number };

const isOnDay = (event: CalendarEvent, day: Day): boolean => {
  if (event.allDay) {
    const isFirst = day.date === event.start;
    return isFirst || (day.date > event.start && day.date < event.end);
  }

  // One ending at midnight isn't on the next day, unless it starts there.
  const reachesIn = event.end > day.start || event.start >= day.start;

  return event.start < day.end && reachesIn;
};

/** The day's events in the order shown, declined ones left out. */
export const eventsOn = (
  events: CalendarEvent[],
  date: string,
  zone = "system",
): CalendarEvent[] => {
  // Worked out once: there are years of events.
  const midnight = DateTime.fromISO(date, { zone }).startOf("day");
  const day = {
    date,
    start: midnight.toMillis(),
    end: midnight.plus({ days: 1 }).startOf("day").toMillis(),
  };

  const held = events.filter((e) => !e.declined && isOnDay(e, day));

  return held.sort(compareInDay);
};

/** What the event is called on screen. */
export const eventTitle = (event: CalendarEvent): string => {
  const title = event.title ?? "";

  return title.trim() === "" ? "(No title)" : title;
};

/** What keeps Google's events off the screen, a line each. */
export const missingCalendars = (calendars: DeviceCalendar[]): string[] => {
  const google = calendars.filter((c) => c.accountType === GOOGLE_ACCOUNT_TYPE);
  if (google.length === 0) return ["No Google calendar on this phone"];

  const shown = google.filter((c) => c.visible);
  if (shown.length === 0) {
    return ["Every Google calendar is hidden on this phone"];
  }

  return shown
    .filter((c) => !c.synced)
    .map((c) => `${c.name ?? "A Google calendar"} isn't synced to this phone`);
};
