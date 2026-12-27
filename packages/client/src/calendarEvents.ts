import { DateTime } from "luxon";

import type { CalendarEvent } from "./shell";

// Which of the phone's events a day holds. Dates are `YYYY-MM-DD`, and a `zone`
// is the phone's unless named.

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

/** The day it starts on. */
export const startDay = (event: CalendarEvent, zone = "system"): string => {
  if (event.allDay) return event.start;

  return DateTime.fromMillis(event.start, { zone }).toISODate()!;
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

const isOnDay = (event: CalendarEvent, date: string, zone: string): boolean => {
  if (event.allDay) {
    const isFirst = date === event.start;
    return isFirst || (date > event.start && date < event.end);
  }

  const day = DateTime.fromISO(date, { zone }).startOf("day");
  const dayStart = day.toMillis();
  const dayEnd = day.plus({ days: 1 }).startOf("day").toMillis();
  // One ending at midnight isn't on the next day, unless it starts there.
  const reachesIn = event.end > dayStart || event.start >= dayStart;

  return event.start < dayEnd && reachesIn;
};

/** The day's events in the order shown, declined ones left out. */
export const eventsOn = (
  events: CalendarEvent[],
  date: string,
  zone = "system",
): CalendarEvent[] => {
  const held = events.filter((e) => !e.declined && isOnDay(e, date, zone));

  return held.sort(compareInDay);
};

/** Those starting in the range, earliest first, declined ones left out. */
export const eventsStarting = (
  events: CalendarEvent[],
  range: DayRange,
  zone = "system",
): CalendarEvent[] => {
  const starting = events.filter((event) => {
    const day = startDay(event, zone);
    return !event.declined && day >= range.first && day <= range.last;
  });

  return starting.sort(
    (a, b) =>
      startDay(a, zone).localeCompare(startDay(b, zone)) || compareInDay(a, b),
  );
};
