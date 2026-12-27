import { DateTime } from "luxon";

import { eventsOn, eventTitle } from "./calendarEvents";
import type { JournalNotification } from "./notifications";
import type { CalendarEvent } from "./shell";

// What one day's column of the calendar holds, and where each thing goes.
// Dates are `YYYY-MM-DD`, and a `zone` is the phone's unless named.
// Times of day are minutes on the clock, so a 23 or 25 hour day lines up.

/** The phone's events were seen to reach a year each way. */
export const DAYS_EACH_WAY = 365;
export const DAY_MINUTES = 24 * 60;
/** A shorter one is drawn this long, to be read and tapped. */
export const SHORTEST_MINUTES = 45;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
const MINUTE_MILLIS = 60_000;
const DAY_MILLIS = DAY_MINUTES * MINUTE_MILLIS;

type Source =
  | { kind: "event"; event: CalendarEvent }
  | { kind: "block"; notification: JournalNotification };

type Span = Source & { start: number; end: number };

type Laned = Span & { top: number; bottom: number; lane: number };

/** Drawn from `top` to `bottom`, in the `lane`th of `lanes` equal widths. */
export type TimedItem = Laned & { lanes: number };

export type DayItems = { allDay: CalendarEvent[]; timed: TimedItem[] };

// ============= Days =============

const shiftDay = (date: string, days: number): string => {
  return DateTime.fromISO(date, { zone: "utc" }).plus({ days }).toISODate()!;
};

/** The first and last day of the calendar. */
export const calendarRange = (today: string) => {
  const first = shiftDay(today, -DAYS_EACH_WAY);
  const last = shiftDay(today, DAYS_EACH_WAY);

  return { first, last };
};

/** Every day of the calendar, today in the middle. */
export const calendarDates = (today: string): string[] => {
  const { first } = calendarRange(today);
  const length = 2 * DAYS_EACH_WAY + 1;

  return Array.from({ length }, (_, i) => shiftDay(first, i));
};

/** The day an address names, `today` when it's none of the calendar's. */
export const dayFromQuery = (param: unknown, today: string): string => {
  if (typeof param !== "string" || !DATE_PATTERN.test(param)) return today;

  const { first, last } = calendarRange(today);
  const isDate = DateTime.fromISO(param, { zone: "utc" }).isValid;

  return isDate && param >= first && param <= last ? param : today;
};

// ============= What a day holds =============

const clockMinutes = (millis: number, zone: string): number => {
  const { hour, minute } = DateTime.fromMillis(millis, { zone });

  return hour * 60 + minute;
};

// The part of a timed event on `date`.
const eventSpan = (
  event: CalendarEvent & { allDay: false },
  date: string,
  zone: string,
): Span => {
  const day = DateTime.fromISO(date, { zone }).startOf("day");
  const dayEnd = day.plus({ days: 1 }).startOf("day").toMillis();

  const startsBefore = event.start < day.toMillis();
  const start = startsBefore ? 0 : clockMinutes(event.start, zone);
  let end = DAY_MINUTES;
  if (event.end < dayEnd) end = clockMinutes(event.end, zone);
  // The clock went back under it.
  if (end < start) {
    const length = (event.end - event.start) / MINUTE_MILLIS;
    end = Math.min(DAY_MINUTES, start + length);
  }

  return { kind: "event", event, start, end };
};

// The parts of a weekly block on `date`, from that day or the one before.
const blockSpans = (
  notification: JournalNotification,
  date: string,
): Span[] => {
  const { time, minutes, days } = notification;
  if (minutes === null) return [];

  const [hour, minute] = time.split(":").map(Number);
  const startOfDay = hour! * 60 + minute!;

  return [-1, 0].flatMap((offset): Span[] => {
    const { weekday } = DateTime.fromISO(shiftDay(date, offset), {
      zone: "utc",
    });
    const from = startOfDay + offset * DAY_MINUTES;
    const start = Math.max(0, from);
    const end = Math.min(DAY_MINUTES, from + minutes);
    if (!days.includes(weekday) || end <= start) return [];

    return [{ kind: "block", notification, start, end }];
  });
};

// Those drawn over each other, in a chain, share one set of widths.
const layOut = (spans: Span[]): TimedItem[] => {
  const drawn = spans.map((span) => {
    const top = Math.min(span.start, DAY_MINUTES - SHORTEST_MINUTES);
    const bottom = Math.max(span.end, top + SHORTEST_MINUTES);
    return { ...span, top, bottom };
  });
  drawn.sort((a, b) => a.top - b.top || b.bottom - a.bottom);

  const placed: TimedItem[] = [];
  let chain: Laned[] = [];
  // Where the last one in each lane ends.
  let laneEnds: number[] = [];
  let chainEnd = 0;
  const closeChain = () => {
    const lanes = laneEnds.length;
    chain.forEach((item) => placed.push({ ...item, lanes }));
    chain = [];
    laneEnds = [];
  };

  for (const item of drawn) {
    if (item.top >= chainEnd) closeChain();

    let lane = laneEnds.findIndex((end) => end <= item.top);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = item.bottom;
    chainEnd = Math.max(chainEnd, item.bottom);
    chain.push({ ...item, lane });
  }
  closeChain();

  return placed;
};

/**
 * The day's events and blocked time. Blocked time is each notification with a
 * length, on none of the days before `today`.
 */
export const dayItems = (
  date: string,
  events: CalendarEvent[],
  notifications: JournalNotification[],
  today: string,
  zone = "system",
): DayItems => {
  const allDay: CalendarEvent[] = [];
  const spans: Span[] = [];

  for (const event of eventsOn(events, date, zone)) {
    if (event.allDay || event.end - event.start >= DAY_MILLIS) {
      allDay.push(event);
    } else {
      spans.push(eventSpan(event, date, zone));
    }
  }
  if (date >= today) {
    spans.push(...notifications.flatMap((n) => blockSpans(n, date)));
  }

  return { allDay, timed: layOut(spans) };
};

/**
 * The first thing of `today` that starts after `nowMinutes`, an event or blocked
 * time, `start` in minutes on the clock. All-day events have no time.
 */
export const nextTimed = (
  today: string,
  nowMinutes: number,
  events: CalendarEvent[],
  notifications: JournalNotification[],
  zone = "system",
): { start: number; title: string } | undefined => {
  const { allDay, timed } = dayItems(today, events, notifications, today, zone);
  // A timed event of a day or more sits with the all-day ones.
  const long = allDay.flatMap((event) =>
    event.allDay ? [] : [eventSpan(event, today, zone)],
  );
  const ahead = [...long, ...timed].filter((span) => span.start > nowMinutes);
  const next = ahead.sort((a, b) => a.start - b.start).at(0);
  if (next === undefined) return undefined;

  const title =
    next.kind === "event" ? eventTitle(next.event) : next.notification.name;

  return { start: next.start, title };
};

/** An event's color as a style may take it, undefined for any other text. */
export const eventColor = (color: string | null): string | undefined => {
  return color !== null && COLOR_PATTERN.test(color) ? color : undefined;
};
