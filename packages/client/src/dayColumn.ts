import { DateTime } from "luxon";

import type { JournalEvent } from "./api";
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

/** One of the journal's own events with a time of day. */
export type TimedEvent = JournalEvent & { time: string; minutes: number };

type Source =
  | { kind: "event"; event: CalendarEvent }
  | { kind: "notification"; notification: JournalNotification }
  | { kind: "journal"; journalEvent: TimedEvent };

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

// The parts on `date` of time blocked from that day or the one before.
const blockedParts = (
  date: string,
  time: string,
  minutes: number,
  startsOn: (day: string) => boolean,
): { start: number; end: number }[] => {
  const [hour, minute] = time.split(":").map(Number);
  const startOfDay = hour! * 60 + minute!;

  return [-1, 0].flatMap((offset) => {
    if (!startsOn(shiftDay(date, offset))) return [];

    const from = startOfDay + offset * DAY_MINUTES;
    const start = Math.max(0, from);
    const end = Math.min(DAY_MINUTES, from + minutes);
    return end <= start ? [] : [{ start, end }];
  });
};

// A notification's weekly blocked time on `date`.
const notificationSpans = (
  notification: JournalNotification,
  date: string,
): Span[] => {
  const { time, minutes, days } = notification;
  if (minutes === null) return [];

  const startsOn = (day: string) => {
    const { weekday } = DateTime.fromISO(day, { zone: "utc" });
    return days.includes(weekday);
  };
  const parts = blockedParts(date, time, minutes, startsOn);

  return parts.map((part) => ({
    kind: "notification",
    notification,
    ...part,
  }));
};

const isTimed = (journalEvent: JournalEvent): journalEvent is TimedEvent => {
  return journalEvent.time !== null && journalEvent.minutes !== null;
};

// An all-day one isn't drawn: nothing makes one yet.
const journalSpans = (journalEvent: JournalEvent, date: string): Span[] => {
  if (!isTimed(journalEvent)) return [];

  const startsOn = (day: string) => day === journalEvent.start_date;
  const { time, minutes } = journalEvent;
  const parts = blockedParts(date, time, minutes, startsOn);

  return parts.map((part) => ({ kind: "journal", journalEvent, ...part }));
};

// An event that sits in the all-day strip: all day, or a day long or more.
const lastsDay = (event: CalendarEvent): boolean => {
  return event.allDay || event.end - event.start >= DAY_MILLIS;
};

/** The events in the all-day strip of `date`. */
export const allDayOn = (
  date: string,
  events: CalendarEvent[],
  zone = "system",
): CalendarEvent[] => {
  return eventsOn(events, date, zone).filter(lastsDay);
};

// Those drawn over each other, in a chain, share one set of widths.
const layOut = (spans: Span[], shortest: number): TimedItem[] => {
  const drawn = spans.map((span) => {
    const top = Math.min(span.start, DAY_MINUTES - shortest);
    const bottom = Math.max(span.end, top + shortest);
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
 * The day's events and blocked time: each of the journal's own, and each notification with a
 * length on none of the days before `today`. A box is `shortest` minutes long
 * at least.
 */
export const dayItems = (
  date: string,
  events: CalendarEvent[],
  notifications: JournalNotification[],
  journalEvents: JournalEvent[],
  today: string,
  zone = "system",
  shortest = SHORTEST_MINUTES,
): DayItems => {
  const allDay: CalendarEvent[] = [];
  const spans: Span[] = [];

  for (const event of eventsOn(events, date, zone)) {
    if (event.allDay || lastsDay(event)) {
      allDay.push(event);
    } else {
      spans.push(eventSpan(event, date, zone));
    }
  }
  if (date >= today) {
    spans.push(...notifications.flatMap((n) => notificationSpans(n, date)));
  }
  spans.push(...journalEvents.flatMap((e) => journalSpans(e, date)));

  return { allDay, timed: layOut(spans, shortest) };
};

/** What a timed thing is called on screen. */
export const timedTitle = (item: Source): string => {
  switch (item.kind) {
    case "event":
      return eventTitle(item.event);
    case "notification":
      return item.notification.name;
    case "journal":
      // A habit's has no name of its own.
      return item.journalEvent.name ?? "";
  }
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
  journalEvents: JournalEvent[],
  zone = "system",
): { start: number; title: string } | undefined => {
  const { allDay, timed } = dayItems(
    today,
    events,
    notifications,
    journalEvents,
    today,
    zone,
  );
  // A timed event of a day or more sits with the all-day ones.
  const long = allDay.flatMap((event) =>
    event.allDay ? [] : [eventSpan(event, today, zone)],
  );
  const ahead = [...long, ...timed].filter((span) => span.start > nowMinutes);
  const next = ahead.sort((a, b) => a.start - b.start).at(0);
  if (next === undefined) return undefined;

  return { start: next.start, title: timedTitle(next) };
};

/** An event's color as a style may take it, undefined for any other text. */
export const eventColor = (color: string | null): string | undefined => {
  return color !== null && COLOR_PATTERN.test(color) ? color : undefined;
};

/** The hour, 0 to 23, at `offset` down a day's hours drawn `height` tall. */
export const hourAt = (offset: number, height: number): number => {
  const hour = Math.floor((offset / height) * 24);

  return Math.min(23, Math.max(0, hour));
};
